// Links to videos: as a link, as a thumbnail, or both. All three are plain
// Markdown, so other viewers show the same.
import {isolateHistory} from '@codemirror/commands';
import {syntaxTree} from '@codemirror/language';
import {w} from './words.mjs';

export const modes=[['both','Link and thumbnail'],['thumbnail','Thumbnail only'],['link','Link only']];
const plain=raw=>raw.replace(/^<|>$/g,'');
const full=url=>/^www\./i.test(url)?'https://'+url:url;
/** The id of a YouTube video, or null for any other address. */
export function videoId(url) {
  let u;try{u=new URL(full(url))}catch{return null}
  if(!/^https?:$/.test(u.protocol))return null;
  const host=u.hostname.replace(/^(www|m|music)\./,'');let id;
  if(host==='youtu.be')id=u.pathname.slice(1);
  else if(host==='youtube.com'||host==='youtube-nocookie.com')id=u.pathname==='/watch'?u.searchParams.get('v'):u.pathname.match(/^\/(?:shorts|live|embed)\/([^/]+)/)?.[1];
  return /^[\w-]{11}$/.test(id??'')?id:null;
}
// This size has no black bars and exists for every video.
const thumbnail=url=>'https://i.ytimg.com/vi/'+videoId(url)+'/mqdefault.jpg';
const isThumbnail=url=>/^https:\/\/(i\.ytimg|img\.youtube)\.com\/vi(_webp)?\/[\w-]{11}\//.test(url);
// Marks inside an address used as words, such as _ in an id.
const escape=url=>url.replace(/[\\_*~`[\]<>]/g,'\\$&');

/** The video of a Link, Image, Autolink or URL node. words is null for a bare address. */
export function videoOf(state,node) {
  const {name,from,to}=node,text=state.sliceDoc(from,to),found=(mode,url,words,picture)=>{
    url=full(plain(url));
    return videoId(url)?{from,to,mode,url,words:!words||words===url||words===escape(url)?null:words,picture:picture??thumbnail(url)}:null;
  };
  // [a [b]](address) is not a link for the parser. Leave its address alone.
  if(name==='URL'&&state.sliceDoc(Math.max(0,from-2),from)==='](')return null;
  if(name==='URL')return /^(Link|Image|LinkReference|Autolink)$/.test(node.parent?.name)?null:found('link',text);
  if(name==='Autolink')return found('link',text);
  if(name!=='Link'&&name!=='Image'||node.getChild('LinkTitle')||node.getChild('LinkLabel'))return null;
  const marks=node.getChildren('LinkMark'),url=node.getChildren('URL').at(-1);
  if(marks.length<2||!url||url.from<marks[1].to)return null;
  const inside=state.sliceDoc(marks[0].to,marks[1].from),address=state.sliceDoc(url.from,url.to);
  // ![words](video) is how some note apps show a video.
  if(name==='Image')return node.parent?.name==='Link'?null:found('thumbnail',address,inside);
  const image=node.getChild('Image');
  if(!image)return found('link',address,inside);
  // A picture of the writer's own stays as it is.
  const m=inside.match(/^!\[(.*)\]\((\S+)\)(?:<br\s*\/?>(.*))?$/i);
  return m&&isThumbnail(m[2])?found(m[3]?'both':'thumbnail',address,m[3]||m[1],m[2]):null;
}
function write({url,words,picture},mode) {
  const label=words??escape(url),to=url.replace(/[()]/g,c=>c==='('?'%28':'%29');
  if(mode==='link')return words===null?to:'['+label+']('+to+')';
  return '[!['+label+']('+picture+')'+(mode==='both'?'<br>'+label:'')+']('+to+')';
}
/** The video at an offset, or the only one of its line. */
export function videoAt(state,at) {
  const line=state.doc.lineAt(at),all=[];
  syntaxTree(state).iterate({from:line.from,to:line.to,enter(n){
    if(!/^(Link|Image|Autolink|URL)$/.test(n.name))return;
    const video=videoOf(state,n.node);
    if(video)all.push(video);
    return false;
  }});
  return all.find(v=>at>=v.from&&at<=v.to)??(all.length===1?all[0]:null);
}
/** The three looks, for a menu. */
export const videoItems=(view,video)=>modes.map(([mode,label])=>({label:w(label),on:mode===video.mode,run(){
  // The text may have changed while the menu was open.
  const now=videoAt(view.state,Math.min(video.from,view.state.doc.length));
  if(!now||now.url!==video.url||now.mode===mode)return;
  const insert=write(now,mode);
  view.dispatch({changes:{from:now.from,to:now.to,insert},selection:{anchor:now.from+insert.length},annotations:isolateHistory.of('full'),userEvent:'input'});
  view.focus();
}}));
/** An address pasted on a line of its own gets its thumbnail. Undo brings back the address. */
export function pasteVideo(view,text) {
  const url=text.trim(),{state}=view,r=state.selection.main,line=state.doc.lineAt(r.head);
  if(/\s/.test(url)||!videoId(url)||!r.empty||state.selection.ranges.length>1||state.readOnly)return false;
  if(state.sliceDoc(r.head,line.to).trim()||!/^\s*(?:>\s?|(?:[-*+]|\d+[.)])\s+(?:\[[ xX]\]\s)?)*$/.test(state.sliceDoc(line.from,r.head)))return false;
  for(let n=syntaxTree(state).resolveInner(r.head,-1);n;n=n.parent)if(/^(FencedCode|CodeBlock|HTMLBlock|CommentBlock|Frontmatter)/i.test(n.name))return false;
  const step=(to,insert)=>view.dispatch({changes:{from:r.head,to,insert},selection:{anchor:r.head+insert.length},annotations:isolateHistory.of('full'),userEvent:'input.paste',scrollIntoView:true});
  step(r.head,url);
  step(r.head+url.length,write({url:full(url),words:null,picture:thumbnail(url)},'both'));
  return true;
}
