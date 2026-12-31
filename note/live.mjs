// The looks of the note. Marks such as ** and # show only where the cursor is.
import {Decoration,EditorView,ViewPlugin,WidgetType} from '@codemirror/view';
import {syntaxTree} from '@codemirror/language';
import {w} from './words.mjs';
import {inline} from './inline.mjs';
import {defaultWidth,resizeVideo,videoAt,videoOf} from './video.mjs';
import {codeName} from '../dist/orbfin-editor.mjs';

class Dot extends WidgetType {
  constructor(){super()}
  eq(){return true}
  toDOM(){const s=document.createElement('span');s.className='note-dot';s.textContent='•';return s}
}
class Check extends WidgetType {
  constructor(on){super();this.on=on}
  eq(o){return o.on===this.on}
  toDOM(view) {
    const b=document.createElement('input');b.type='checkbox';b.checked=this.on;b.className='note-check';b.setAttribute('aria-label',w('Done'));
    b.onmousedown=e=>e.preventDefault();
    b.onclick=()=>{
      const at=view.posAtDOM(b),line=view.state.doc.lineAt(at),i=line.text.indexOf('[',at-line.from);
      if(i>=0)view.dispatch({changes:{from:line.from+i+1,to:line.from+i+2,insert:b.checked?'x':' '},userEvent:'input'});
    };
    return b;
  }
  ignoreEvent(){return true}
}
class Rule extends WidgetType {
  eq(){return true}
  toDOM(){const s=document.createElement('span');s.className='note-rule';return s}
  ignoreEvent(){return false}
}
class Picture extends WidgetType {
  constructor(name,alt,host){super();Object.assign(this,{name,alt,host})}
  eq(o){return o.name===this.name&&o.alt===this.alt}
  toDOM(view) {
    const box=document.createElement('span'),img=document.createElement('img');box.className='note-picture';
    img.alt=this.alt;img.src=this.host.url(this.name);img.draggable=false;
    img.onload=()=>view.requestMeasure();
    img.onerror=()=>{box.classList.add('note-missing');box.textContent=w('Picture not found: ')+this.name;view.requestMeasure()};
    box.append(img);
    if(this.host.canAnnotate(this.name)){
      const b=document.createElement('button');b.type='button';b.className='note-annotate';b.textContent=w('Annotate this picture');
      b.onmousedown=e=>{e.preventDefault();e.stopPropagation()};b.onclick=e=>{e.stopPropagation();this.host.annotate(view,view.posAtDOM(box))};
      box.append(b);
    }
    return box;
  }
  get estimatedHeight(){return 240}
  ignoreEvent(e){return !!e.target.closest?.('.note-annotate')}
}
// A video opens like a link. The button changes how it looks.
class Video extends WidgetType {
  constructor(video,host){super();Object.assign(this,video);this.host=host}
  eq(o){return o.mode===this.mode&&o.url===this.url&&o.words===this.words&&o.picture===this.picture&&o.width===this.width}
  toDOM(view) {
    const make=(tag,name)=>{const e=document.createElement(tag);e.className=name;return e};
    const box=make('span','note-video'),face=make('span','note-link note-video-face'),img=document.createElement('img'),words=()=>{const s=make('span','note-link note-video-words');s.dataset.href=this.url;s.title=this.url;s.append(this.words===null?this.url:inline(this.words));return s};
    face.dataset.href=this.url;face.title=this.url;face.style.width=(this.width??defaultWidth)+'px';
    img.alt=this.words??this.url;img.draggable=false;
    img.onload=()=>view.requestMeasure();
    // Without the picture, such as offline, the link is still there.
    img.onerror=()=>{frame.remove();if(this.mode==='thumbnail')box.prepend(words());view.requestMeasure()};
    img.src=this.picture;
    face.append(img,make('span','note-play'));const frame=make('span','note-video-frame');frame.append(face);box.append(frame);
    for(const [corner,side] of [['nw',-1],['ne',1],['sw',-1],['se',1]]){const grip=make('span','note-grip note-grip-'+corner);grip.title=w('Pull to change the size');resizeVideo(view,box,face,grip,side);frame.append(grip)}
    if(this.mode==='both')box.append(words());
    const b=make('button','note-annotate');b.type='button';b.textContent=w('Change look');b.setAttribute('aria-haspopup','menu');
    b.onmousedown=e=>{e.preventDefault();e.stopPropagation()};
    b.onclick=e=>{e.stopPropagation();const video=videoAt(view.state,view.posAtDOM(box)),r=b.getBoundingClientRect();if(video)this.host.videoMenu(view,video,r.left,r.bottom+4)};
    box.append(b);
    return box;
  }
  get estimatedHeight(){return 200}
  ignoreEvent(e){return !!e.target.closest?.('.note-annotate,.note-grip')}
}

class CodeName extends WidgetType {
  constructor(name){super();this.name=name}
  eq(o){return o.name===this.name}
  toDOM(){const s=document.createElement('span');s.className='note-code-name';s.textContent=this.name||'\u200b';return s}
  ignoreEvent(){return false}
}
// Copies the lines between the fences, without the marks of a quote or a list.
class CopyCode extends WidgetType {
  constructor(host){super();this.host=host}
  eq(){return true}
  toDOM(view) {
    const b=document.createElement('button');let later;
    b.type='button';b.className='note-copy';b.contentEditable='false';b.textContent=w('Copy');b.title=w('Copy code');b.setAttribute('aria-label',w('Copy code'));
    b.onmousedown=e=>{e.preventDefault();e.stopPropagation()};
    b.onclick=async e=>{
      e.stopPropagation();await this.host.copy(codeOf(view.state,view.posAtDOM(b)));
      b.textContent=w('Copied');clearTimeout(later);later=setTimeout(()=>{b.textContent=w('Copy')},2000);
    };
    return b;
  }
  ignoreEvent(){return true}
}
function codeOf(state,at) {
  const line=state.doc.lineAt(at);let text='',block=null;
  syntaxTree(state).iterate({from:line.from,to:line.to,enter(n){if(!block&&n.name==='FencedCode'&&n.from>=line.from)block=n.node}});
  // 4 is IterMode.IgnoreMounts: the tree of Markdown, not that of the code.
  block?.toTree().iterate({mode:4,enter(n){if(n.name==='CodeText')text+=state.sliceDoc(block.from+n.from,block.from+n.to)}});
  return text;
}

const hidden=Decoration.replace({}),dot=Decoration.replace({widget:new Dot()}),rule=Decoration.replace({widget:new Rule()});
const mark=name=>Decoration.mark({class:name}),line=(name,style)=>Decoration.line({class:name,...(style&&{attributes:{style}})});
const inlines={Emphasis:'note-em',StrongEmphasis:'note-strong',Strikethrough:'note-strike',InlineCode:'note-code'};
export const nameOf=raw=>{const s=raw.replace(/^<|>$/g,'');try{return decodeURIComponent(s)}catch{return s}};
/** Where [text][name] goes. */
function definitions(state) {
  const all=new Map();
  for(const m of state.doc.toString().matchAll(/^ {0,3}\[([^\]^][^\]]*)\]:\s*(\S+)/gm))all.set(m[1].toLowerCase(),m[2]);
  return all;
}

function draw(view,host,definitions) {
  const {state}=view,{doc}=state,out=[],atoms=[];
  const ranges=view.hasFocus?state.selection.ranges:[],touched=(from,to)=>ranges.some(r=>r.from<=to&&r.to>=from);
  const add=(d,from,to)=>{if(to>from)out.push(d.range(from,to))},hide=(from,to)=>add(hidden,from,to);
  const solid=(d,from,to)=>{if(to>from){const r=d.range(from,to);out.push(r);atoms.push(r)}};
  const eachLine=(from,to,f)=>{for(let l=doc.lineAt(from);;l=doc.line(l.number+1)){f(l);if(l.to>=to||l.number===doc.lines)break}};
  const active=n=>{const a=doc.lineAt(n.from),b=doc.lineAt(n.to);return touched(a.from,b.to)};
  const looks=new Map(),look=(l,name)=>{if(!looks.has(l.from))looks.set(l.from,new Set());looks.get(l.from).add(name)};
  const lists=new Map(),blocks=new Set(),copy=Decoration.widget({widget:new CopyCode(host),side:1});
  for(const {from,to} of view.visibleRanges)syntaxTree(state).iterate({from,to,enter(n){
    const {name}=n;let m;
    if(m=name.match(/^(?:ATX|Setext)Heading(\d)$/)){eachLine(n.from,n.to,l=>look(l,'note-h note-h'+m[1]));return}
    if(name==='HeaderMark'){
      const l=doc.lineAt(n.from);
      if(n.node.parent.name.startsWith('Setext')){add(mark('note-mark'),n.from,n.to);return}
      if(touched(l.from,l.to))add(mark('note-mark'),n.from,n.to);
      else if(n.from===n.node.parent.from)hide(n.from,Math.min(l.to,n.to+(doc.sliceString(n.to,l.to).match(/^\s*/)[0].length)));
      else hide(n.from-(doc.sliceString(l.from,n.from).match(/\s*$/)[0].length),n.to);
      return;
    }
    if(inlines[name]){
      const {node}=n,on=touched(n.from,n.to),marks=[...node.getChildren('EmphasisMark'),...node.getChildren('StrikethroughMark'),...node.getChildren('CodeMark')];
      if(marks.length>1){add(mark(inlines[name]),marks[0].to,marks.at(-1).from);for(const k of [marks[0],marks.at(-1)])on?add(mark('note-mark'),k.from,k.to):hide(k.from,k.to)}
      return name==='InlineCode'?false:undefined;
    }
    if(name==='Link'||name==='Image'){
      const {node}=n,video=videoOf(state,node);
      if(video&&video.mode!=='link'){solid(Decoration.replace({widget:new Video(video,host)}),n.from,n.to);return false}
      // Words that are an address themselves come first.
      const url=node.getChildren('URL').at(-1),marks=node.getChildren('LinkMark'),label=node.getChild('LinkLabel');
      if(marks.length<2)return;
      const words=doc.sliceString(marks[0].to,marks[1].from),known=label&&doc.sliceString(label.from+1,label.to-1)||words,to=url?doc.sliceString(url.from,url.to):definitions.get(known.toLowerCase());
      if(!to)return;
      const on=touched(n.from,n.to);
      if(name==='Image'){
        const widget=new Picture(nameOf(to),words,host);
        if(on){add(mark('note-mark'),n.from,n.to);out.push(Decoration.widget({widget,side:1}).range(n.to))}
        else add(Decoration.replace({widget}),n.from,n.to);
        return false;
      }
      if(on){add(mark('note-link-raw'),n.from,n.to);return}
      hide(n.from,marks[0].to);
      add(Decoration.mark({class:'note-link',attributes:{'data-href':nameOf(to),title:nameOf(to)}}),marks[0].to,marks[1].from);
      hide(marks[1].from,n.to);
      return;
    }
    // An address on its own.
    if(name==='URL'&&!/^(Link|Image|LinkReference)$/.test(n.node.parent?.name)){
      const s=doc.sliceString(n.from,n.to),href=/^www\./i.test(s)?'https://'+s:/^[^:/]+@/.test(s)?'mailto:'+s:s;
      add(touched(n.from,n.to)?mark('note-link-raw'):Decoration.mark({class:'note-link',attributes:{'data-href':href}}),n.from,n.to);return;
    }
    if(name==='Autolink'){if(!touched(n.from,n.to)){hide(n.from,n.from+1);hide(n.to-1,n.to)}return}
    if(name==='Escape'){if(!touched(n.from,n.to))hide(n.from,n.from+1);return}
    if(name==='Blockquote'){eachLine(n.from,n.to,l=>look(l,'note-quote'));return}
    if(name==='QuoteMark'){
      const l=doc.lineAt(n.from),end=n.to+(doc.sliceString(n.to,n.to+1)===' '?1:0);
      touched(l.from,l.to)?add(mark('note-mark'),n.from,n.to):hide(n.from,end);return;
    }
    if(name==='ListItem'){
      let depth=0;for(let p=n.node.parent;p;p=p.parent)if(p.name==='ListItem')depth++;
      eachLine(n.from,n.to,l=>lists.set(l.from,{depth,first:l.from===doc.lineAt(n.from).from}));return;
    }
    if(name==='ListMark'){
      const l=doc.lineAt(n.from),space=doc.sliceString(n.to,n.to+1)===' ',task=n.node.nextSibling?.name==='Task'&&n.node.nextSibling.getChild('TaskMarker');
      // Only an indent, not the mark of a quote around the list.
      if(!doc.sliceString(l.from,n.from).trim())solid(hidden,l.from,n.from);
      if(!space)return;
      if(task){
        const on=/x/i.test(doc.sliceString(task.from,task.to)),end=task.to+(doc.sliceString(task.to,task.to+1)===' '?1:0);
        solid(Decoration.replace({widget:new Check(on)}),n.from,end);if(on)add(mark('note-done'),end,l.to);
      }else if(n.node.parent.parent.name==='BulletList')solid(dot,n.from,n.to+1);
      else add(mark('note-number'),n.from,n.to+1);
      return;
    }
    if(name==='HorizontalRule'){active(n)?add(mark('note-mark'),n.from,n.to):add(rule,n.from,n.to);return}
    if(name==='FencedCode'||name==='CodeBlock'){
      const a=doc.lineAt(n.from),b=doc.lineAt(n.to);
      eachLine(n.from,n.to,l=>{look(l,'note-block'+(l.from===a.from?' note-first':'')+(l.to===b.to?' note-last':''));lists.delete(l.from)});
      // A block that reaches over two visible ranges comes twice.
      if(name==='CodeBlock'||blocks.has(n.from))return;
      blocks.add(n.from);
      const info=n.node.getChild('CodeInfo'),end=n.node.lastChild;
      if(!touched(n.from,n.to)){
        add(Decoration.replace({widget:new CodeName(codeName(info?doc.sliceString(info.from,info.to):''))}),n.from,a.to);
        if(end.name==='CodeMark'&&end.from>a.to)hide(end.from,end.to);
      }
      out.push(copy.range(a.to));return;
    }
    if(name==='CodeMark'||name==='CodeInfo'){add(mark('note-mark'),n.from,n.to);return}
    if(/^(HTMLBlock|CommentBlock|ProcessingInstructionBlock|HTMLTag|Comment|LinkReference)$/.test(name)){add(mark('note-html'),n.from,n.to);return name==='HTMLBlock'?undefined:false}
    if(/^Frontmatter/i.test(name)){eachLine(n.from,Math.max(n.from,n.to-1),l=>look(l,'note-front'));return}
  }});
  for(const [at,{depth,first}] of lists)out.push(line('note-item'+(first?'':' note-more'),'--depth:'+depth).range(at));
  for(const [at,names] of looks)out.push(line([...names].join(' ')).range(at));
  return {deco:Decoration.set(out,true),atoms:Decoration.set(atoms,true)};
}

/** host: {url(name), canAnnotate(name), annotate(view, at), videoMenu(view, video, x, y), copy(text)} */
export const live=host=>ViewPlugin.fromClass(class {
  constructor(view){this.known=definitions(view.state);Object.assign(this,draw(view,host,this.known))}
  update(u) {
    if(u.docChanged)this.known=definitions(u.state);
    if(u.docChanged||u.selectionSet||u.viewportChanged||u.focusChanged||syntaxTree(u.state)!==syntaxTree(u.startState))Object.assign(this,draw(u.view,host,this.known));
  }
},{decorations:p=>p.deco,provide:p=>EditorView.atomicRanges.of(v=>v.plugin(p)?.atoms??Decoration.none)});
