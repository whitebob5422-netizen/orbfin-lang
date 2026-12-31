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
  const {name,from,to}=node,text=state.sliceDoc(from,to),found=(mode,url,words,picture,width=null)=>{
    url=full(plain(url));
    return videoId(url)?{from,to,mode,url,words:!words||words===url||words===escape(url)?null:words,picture:picture??thumbnail(url),width}:null;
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
  // Markdown has no size for a picture, so one that was resized is an <img>.
  const sized=inside.match(/^<img\s([^>]*)>(?:<br\s*\/?>(.*))?$/i);
  if(sized){
    const {src,alt='',width,...more}=Object.fromEntries([...sized[1].matchAll(/([\w-]+)="([^"]*)"/g)].map(m=>[m[1].toLowerCase(),unquote(m[2])]));
    if(!isThumbnail(src??'')||!/^[1-9]\d{1,3}$/.test(width??'')||Object.keys(more).length)return null;
    return found(sized[2]?'both':'thumbnail',address,sized[2]||alt,src,+width);
  }
  const image=node.getChild('Image');
  if(/^<img\b/i.test(inside))return null;
  if(!image)return found('link',address,inside);
  // A picture of the writer's own stays as it is.
  const m=inside.match(/^!\[(.*)\]\((\S+)\)(?:<br\s*\/?>(.*))?$/i);
  return m&&isThumbnail(m[2])?found(m[3]?'both':'thumbnail',address,m[3]||m[1],m[2]):null;
}
const quote=s=>s.replace(/[&"<>]/g,c=>({'&':'&amp;','"':'&quot;','<':'&lt;','>':'&gt;'})[c]);
const unquote=s=>s.replace(/&(amp|quot|lt|gt);/g,(_,n)=>({amp:'&',quot:'"',lt:'<',gt:'>'})[n]);
export const defaultWidth=320;
const smallest=120;
function write({url,words,picture,width},mode) {
  const label=words??escape(url),to=url.replace(/[()]/g,c=>c==='('?'%28':'%29');
  if(mode==='link')return words===null?to:'['+label+']('+to+')';
  return '['+(width?'<img src="'+quote(picture)+'" alt="'+quote(words??url)+'" width="'+width+'">':'!['+label+']('+picture+')')+(mode==='both'?'<br>'+label:'')+']('+to+')';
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
// A large picture exists only for some videos. For the others YouTube answers
// with a small gray one.
const larger=(url,done)=>{
  const src='https://i.ytimg.com/vi/'+videoId(url)+'/maxresdefault.jpg',img=new Image();
  img.onload=()=>done(img.naturalWidth>defaultWidth?src:null);img.onerror=()=>done(null);img.src=src;
};
/** Pull a corner of the thumbnail. side is 1 at the right and -1 at the left. */
export function resizeVideo(view,box,face,grip,side) {
  grip.onmousedown=e=>{e.preventDefault();e.stopPropagation()};
  grip.onclick=e=>e.stopPropagation();
  grip.onpointerdown=e=>{
    if(e.button!==0)return;
    e.preventDefault();e.stopPropagation();
    const video=videoAt(view.state,view.posAtDOM(box)),x=e.clientX,was=face.offsetWidth,style=face.style.width,most=Math.max(smallest,Math.floor(view.contentDOM.querySelector('.cm-line')?.clientWidth??was)),doc=box.ownerDocument;
    if(!video)return;
    let width=was,big=null;larger(video.url,src=>{big=src});
    grip.setPointerCapture(e.pointerId);box.classList.add('note-resizing');
    const end=keep=>{
      grip.onpointermove=grip.onpointerup=grip.onpointercancel=grip.onlostpointercapture=null;doc.removeEventListener('keydown',key,true);box.classList.remove('note-resizing');
      const now=keep&&width!==was&&box.isConnected&&videoAt(view.state,view.posAtDOM(box));
      if(!now||now.url!==video.url||now.mode==='link'){face.style.width=style;view.requestMeasure();return}
      const insert=write({...now,width,picture:width>defaultWidth&&/\/mqdefault\./.test(now.picture)?big??now.picture:now.picture},now.mode);
      view.dispatch({changes:{from:now.from,to:now.to,insert},annotations:isolateHistory.of('full'),userEvent:'input'});
    };
    const key=k=>{if(k.key==='Escape'){k.preventDefault();k.stopPropagation();end(false)}};
    doc.addEventListener('keydown',key,true);
    grip.onpointermove=m=>{width=Math.round(Math.max(smallest,Math.min(most,was+(m.clientX-x)*side)));face.style.width=width+'px';view.requestMeasure()};
    grip.onpointerup=()=>end(true);grip.onpointercancel=grip.onlostpointercapture=()=>end(false);
  };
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
