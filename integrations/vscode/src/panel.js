// Runs in the panel beside the text.
(()=>{
'use strict';
const vscode=acquireVsCodeApi(),host=document.querySelector('main'),hint=document.querySelector('#hint'),asked=new Map();
let editor=null,key='',shown='',past=[],future=[],serial=0,dark;
const ask=message=>new Promise(done=>{asked.set(++serial,done);vscode.postMessage({...message,id:serial})});
// Mermaid takes its colors when it draws.
const themed={
  render(id,source) {
    const now=/\bvscode-(dark|high-contrast(?!-light))\b/.test(document.body.className);
    if(now!==dark)mermaid.initialize({startOnLoad:false,theme:(dark=now)?'dark':'default'});
    return mermaid.render(id,source);
  },
  detectType:source=>mermaid.detectType(source)
};
function change(source){vscode.postMessage({type:'change',base:shown,source});shown=source.replace(/\n$/,'')}
// Undo covers the edits made here. An edit of the text starts a new history.
async function step(from,to) {
  if(!from.length)return;
  const source=from.pop();to.push(shown);
  await editor.setSource(source);change(source);
}
const options={
  mermaid:themed,
  resolve:name=>ask({type:'picture',name}),
  saveImage:async(file,asset)=>{const name=await ask({type:'save',name:file.name,url:asset.url});return name&&{name,asset}},
  onChange:source=>{past.push(shown);future=[];change(source)},
  onUndo:()=>step(past,future),
  onRedo:()=>step(future,past),
  onToggleSource:()=>vscode.postMessage({type:'reveal'}),
  sourceShown:()=>false,
  onMessage:text=>{hint.textContent=text;vscode.postMessage({type:'say',text})}
};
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
  editor?.destroy();host.replaceChildren();
  key=m.key;shown=m.source;past=[];future=[];hint.textContent=m.hint;
  editor=OrbfinEditor.createEditor(host,{...options,
    // An .orbfin file is the figure itself.
    ...(m.whole?{}:{onRemove:()=>vscode.postMessage({type:'remove'})}),
    language:m.language,source:m.source,locale:document.documentElement.lang});
});
vscode.postMessage({type:'ready'});
})();
