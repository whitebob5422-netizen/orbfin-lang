// Runs in the panel beside the text.
(()=>{
'use strict';
const vscode=acquireVsCodeApi(),host=document.querySelector('main'),hint=document.querySelector('#hint'),asked=new Map();
let editor=null,key='',shown='',whole=false,past=[],future=[],serial=0,dark;
const ask=message=>new Promise(done=>{asked.set(++serial,done);vscode.postMessage({...message,id:serial})});
// Mermaid takes its colors when it draws.
const themed={
  render(id,source) {
    const now=/\bvscode-(dark|high-contrast(?!-light))\b/.test(document.body.className);
    if(now!==dark)mermaid.initialize({startOnLoad:false,theme:(dark=now)?'dark':'default'});
    return mermaid.render(id,source);
  },
  // ZenUML needs an add-on that this extension does not hold.
  detectType:source=>/^\s*zenuml\b/.test(source)?null:mermaid.detectType(source)
};
function change(source,language=editor.language){vscode.postMessage({type:'change',base:shown,language,source});shown=source.replace(/\n$/,'')}
// Undo covers the edits made here. An edit of the text starts a new history.
async function step(from,to) {
  if(!from.length)return;
  const {language,source}=from.pop();to.push({language:editor.language,source:shown});
  if(language!==editor.language)return turn(language,source);
  await editor.setSource(source);change(source);
}
const options={
  mermaid:themed,
  resolve:name=>ask({type:'picture',name}),
  saveImage:async(file,asset)=>{const name=await ask({type:'save',name:file.name,url:asset.url});return name&&{name,asset}},
  onChange:source=>{past.push({language:editor.language,source:shown});future=[];change(source)},
  saveFigure:({name,alt,url})=>vscode.postMessage({type:'export',name,alt,url}),
  onUndo:()=>step(past,future),
  onRedo:()=>step(future,past),
  onToggleSource:()=>vscode.postMessage({type:'reveal'}),
  sourceShown:()=>false,
  onMessage:(text,problem=false)=>{hint.textContent=text;vscode.postMessage({type:'say',text,problem})}
};
function create(language,source) {
  editor?.destroy();host.replaceChildren();
  editor=OrbfinEditor.createEditor(host,{...options,
    // An .orbfin file is the figure itself.
    ...(whole?{}:{
      onRemove:()=>vscode.postMessage({type:'remove'}),
      onReplace:f=>{past.push({language,source:shown});future=[];turn(f.language,f.source)},
      onInsert:f=>vscode.postMessage({type:'insert',...f})
    }),
    language,source,locale:document.documentElement.lang});
}
// A figure of the other language needs an editor of its own.
function turn(language,source) {
  change(source,language);create(language,source);
  const now=editor;return now.ready.then(()=>{if(editor===now)now.focus()});
}
window.addEventListener('message',({data:m})=>{
  if(m.type==='reply'){asked.get(m.id)?.(m.value);asked.delete(m.id)}
  if(m.type==='gone'){editor?.destroy();editor=null;host.replaceChildren();key=shown='';hint.textContent=m.text}
  if(m.type!=='show')return;
  if(editor&&editor.language===m.language&&(!m.fresh||m.key===key)){
    key=m.key;
    if(m.source===shown)return;
    shown=m.source;past=[];future=[];editor.setSource(m.source);
    return;
  }
  key=m.key;whole=m.whole;shown=m.source;past=[];future=[];hint.textContent=m.hint;
  create(m.language,m.source);
});
vscode.postMessage({type:'ready'});
})();
