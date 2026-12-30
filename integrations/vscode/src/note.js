// The page of the Orbfin editor: the note editor of the package, and its ties
// to the text document of VS Code.
import {EditorView} from '@codemirror/view';
import {createNoteEditor} from '../../../note/index.mjs';
import {Sync} from './sync.js';

const vscode=acquireVsCodeApi(),send=m=>vscode.postMessage(m),asked=new Map();
let note=null,sync=null,serial=0,dark;
const ask=message=>new Promise(done=>{asked.set(++serial,done);send({...message,id:serial})});
const say=(text,problem=false)=>send({type:'say',text,problem});

// Mermaid takes its colors when it draws.
const isDark=()=>/\bvscode-(dark|high-contrast(?!-light))\b/.test(document.body.className);
const themed={
  render(id,source) {
    const now=isDark();
    if(now!==dark)mermaid.initialize({startOnLoad:false,suppressErrorRendering:true,theme:(dark=now)?'dark':'default'});
    return mermaid.render(id,source);
  },
  // ZenUML needs an add-on that this extension does not hold.
  detectType:source=>/^\s*zenuml\b/.test(source)?null:mermaid.detectType(source)
};
new MutationObserver(()=>{if(dark!==undefined&&dark!==isDark())note?.refresh()}).observe(document.body,{attributes:true,attributeFilter:['class']});

function open(m) {
  const old=vscode.getState(),at=Math.min(m.text.length,m.at??old?.at??0);
  const url=name=>/^(https:|data:image\/)/i.test(name)?name:/^([a-z][a-z\d+.-]*:|\/\/)/i.test(name)?'':(name[0]==='/'?m.root:m.base)+'/'+name.replace(/^\//,'').split('/').map(encodeURIComponent).join('/');
  note?.destroy();sync=new Sync(m.version,m.text.length,send);
  note=createNoteEditor(document.querySelector('main'),{
    markdown:m.text,selection:{anchor:at},mermaid:themed,imageURL:url,onMessage:say,
    resolve:name=>ask({type:'picture',name}),
    saveImage:async(file,asset)=>{const name=await ask({type:'save',name:file.name,url:asset.url});return name&&{name,asset}},
    saveFigure:({name,alt,url})=>send({type:'export',name,alt,url}),
    onOpenLink:href=>send({type:'link',href}),
    clipboard:{writeText:text=>send({type:'copy',text}),readText:()=>ask({type:'paste'})},
    extensions:EditorView.updateListener.of(u=>{
      if(u.docChanged)sync.take(u);
      if(u.selectionSet||u.docChanged)send({type:'at',at:u.state.selection.main.head});
    })
  });
  const {view}=note,{scrollDOM}=view;let later;
  if(m.at)view.dispatch({effects:EditorView.scrollIntoView(at,{y:'center'})});
  else if(old?.scroll)view.requestMeasure({read(){},write(){scrollDOM.scrollTop=old.scroll}});
  scrollDOM.addEventListener('scroll',()=>{clearTimeout(later);later=setTimeout(()=>vscode.setState({scroll:scrollDOM.scrollTop,at:view.state.selection.main.head}),300)});
  // A page that only changed its language leaves the keys where they are.
  if(!m.quiet)note.focus();
}
addEventListener('message',({data:m})=>{
  if(m.type==='reply'){asked.get(m.id)?.(m.value);asked.delete(m.id)}
  if(m.type==='open')return open(m);
  if(!note)return;
  const {view}=note;
  if(m.type==='accepted')sync.accepted(m.version);
  if(m.type==='change')sync.receive(view,m);
  if(m.type==='refused')sync.refused(view,m);
  if(m.type==='settle')sync.settled().then(()=>send({type:'settled',id:m.id}));
  if(m.type==='go'){const at=Math.min(m.at,view.state.doc.length);view.dispatch({selection:{anchor:at},effects:EditorView.scrollIntoView(at,{y:'center'})})}
  if(m.type==='insert')note.openInsertMenu();
  if(m.type==='paste')note.paste(m.at);
});
// VS Code passes keys on to its own shortcuts. Keep those that the note used.
document.addEventListener('keydown',e=>{if(e.defaultPrevented)e.stopPropagation()});
send({type:'ready'});
