// The pane beside the slide, and the large window with ?window=1.
import {W,setWords} from './words.js';
import {Deck} from './deck.js';
import {capture,fit} from './figure.js';
import {lookOf} from './theme.js';
import * as host from './host.js';

const {mermaid,OrbfinEditor}=globalThis,$=id=>document.getElementById(id);
const large=new URLSearchParams(location.search).has('window');
const state={editor:null,assets:{},figure:null,id:null,dirty:false,busy:false,mode:null,matched:false,look:null,office:false,newSlide:false};
let shown=null;
// Mermaid keeps one theme for the page. Set it right before each drawing.
const themed={
  render(id,source){
    const look=state.matched?state.look:null,key=look?JSON.stringify(look.mermaid):'';
    if(key!==shown){mermaid.initialize({startOnLoad:false,...(look?look.mermaid:{theme:'default'})});shown=key}
    return mermaid.render(id,source);
  },
  detectType:source=>mermaid.detectType(source)
};

// ---- Messages ----
let timer=0;
function say(text,choices=[],stay=false) {
  const n=$('notice');clearTimeout(timer);n.replaceChildren();n.hidden=!text;
  if(!text)return;
  const s=document.createElement('span');s.textContent=text;n.append(s);
  for(const [label,run] of choices)button(n,label,()=>{say('');run()}).disabled=false;
  if(!choices.length&&!stay)timer=setTimeout(()=>say(''),7000);
}
const ask=(text,yes,no)=>new Promise(done=>say(text,[[yes,()=>done(true)],[no,()=>done(false)]]));
function button(parent,label,run,cls='') {
  const b=document.createElement('button');b.type='button';b.textContent=label;b.className=cls;b.onclick=run;b.disabled=state.busy;parent.append(b);return b;
}
function check(parent,label,on,run) {
  const l=document.createElement('label'),i=document.createElement('input');i.type='checkbox';i.checked=on;i.disabled=state.busy;i.onchange=()=>run(i.checked);l.append(i,label);parent.append(l);
}
async function work(run) {
  if(state.busy)return;
  state.busy=true;say(W('Working…'),[],true);show();
  let text='';
  try{text=await run()??''}
  catch(e){console.error(e);text=e instanceof host.Refused?W(e.message):W('That did not work: ')+W(e.message??String(e))}
  state.busy=false;show();say(text);
}

// ---- The figure ----
const common=()=>({mermaid:themed,locale:document.documentElement.lang,imageLimit:1600,saveFigure:false,onMessage:t=>say(t)});
/** Show a figure: {language, source, assets}. figure is its place on a slide. */
async function open(data,figure=null) {
  state.editor?.destroy();$('stage').replaceChildren();$('stage').className='';
  Object.assign(state,{assets:{...data.assets},figure,id:figure?.data.id??data.id??Math.random().toString(36).slice(2,8),dirty:!figure&&!!data.dirty,matched:data.matched??state.matched});
  if(state.matched&&!state.look)await look();
  // The pane shows the figure on the same background as the slide.
  background();
  state.editor=OrbfinEditor.createEditor($('stage'),{...common(),language:data.language,source:data.source,assets:state.assets,
    onAsset:(name,asset)=>{state.assets[name]=asset},onChange:()=>{state.dirty=true;show()}});
  show();
  await state.editor.ready;
}
function background(){$('stage').style.setProperty('--stage',state.matched&&state.look?state.look.background:'#fff')}
async function look() {
  if(state.office)state.look=lookOf(await host.readTheme());
  if(!state.look){state.matched=false;return false}
  return true;
}
function current() {
  const {editor,assets,id,matched}=state,used=Object.keys(assets).filter(n=>editor.source.includes(JSON.stringify(n)));
  return {v:1,id,language:editor.language,source:editor.source,matched,assets:Object.fromEntries(used.filter(n=>assets[n]).map(n=>[n,assets[n]]))};
}
async function drawn() {
  const {editor}=state;editor.blur();await editor.idle();
  if(editor.failed||!editor.svg)throw new host.Refused('Fix the figure first. It cannot be drawn now.');
  const {scene,images}=await capture(editor),title=editor.title(),texts=scene.items.flatMap(t=>t.type==='text'?[t]:t.text?[t.text]:[]).map(t=>t.lines.map(l=>l.map(r=>r.text).join('')).join(' '));
  return {scene,images,data:current(),name:'orbfin '+title+' '+state.id,alt:(title+': '+texts.join(', ')).slice(0,400),theme:state.matched&&editor.language==='mermaid'?state.look?.map:null};
}
const put=mode=>work(async()=>{
  const parts=await drawn(),{figure}=state;
  const done=await (mode==='shapes'?host.insertShapes(parts,{figure,newSlide:!figure&&state.newSlide,
    confirm:async()=>{
      const yes=await ask(W('You edited this figure in PowerPoint. An update replaces those edits.'),W('Replace them'),W('Keep them'));
      if(yes)say(W('Working…'),[],true);
      return yes;
    }}):host.insertPicture(parts,{figure}));
  if(!done)return '';
  // Follow the figure to where it is now.
  state.dirty=false;state.figure=host.can.edit?(await host.selected()).figure:null;
  if(state.figure?.data.id!==state.id)state.figure=null;
  return W(figure?'Updated the figure on the slide.':'Inserted. Select the figure to edit it again.');
});
/** Without PowerPoint around it, the page makes a file instead. */
const save=()=>work(async()=>{
  const {scene,images,data,name,alt,theme}=await drawn(),deck=Deck.blank();
  deck.draw(scene,{at:fit(scene.box,deck.size),name,alt,images,theme,data:{...data,mode:'shapes',w:scene.box.w,h:scene.box.h}});
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([await deck.save()],{type:'application/vnd.openxmlformats-officedocument.presentationml.presentation'}));
  a.download='orbfin.pptx';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),10000);
  state.dirty=false;
});
const leave=async()=>!state.dirty||ask(W('This figure has changes that are not on the slide yet.'),W('Discard them'),W('Cancel'));

// ---- Ways to begin ----
function choose(x,y) {
  const assets={};
  OrbfinEditor.openInsertMenu({...common(),x,y,onAsset:(n,a)=>{assets[n]=a},onInsert:f=>open({...f,assets,dirty:true})});
}
async function fromImage(file) {
  const assets={},f=await OrbfinEditor.figureFromImage(file,{...common(),onAsset:(n,a)=>{assets[n]=a}});
  if(f)await open({...f,assets,dirty:true});
}
function pickImage() {
  const i=document.createElement('input');i.type='file';i.accept='image/png,image/jpeg,image/webp';i.onchange=()=>i.files[0]&&fromImage(i.files[0]);i.click();
}
const fromSlide=()=>work(async()=>{
  const file=await host.pictureOfSelection();
  if(!file)return W('Select one shape or picture on the slide first.');
  await fromImage(file);
});
document.addEventListener('paste',async e=>{
  if(e.target.closest?.('input,textarea')||state.busy)return;
  const file=[...e.clipboardData.files].find(f=>/^image\/(?:png|jpeg|webp)$/.test(f.type)),text=e.clipboardData.getData('text/plain').trim();
  if(!file&&!text)return;
  e.preventDefault();
  // Text beside a picture means that PowerPoint copied a shape with words.
  const block=text&&OrbfinEditor.findFigures(text)[0],plain=block?.source??text;let language=block?.language??null;
  if(!language&&plain){if(/^\s*(?:figure|slide)\b/.test(plain))language='orbfin';else try{if(mermaid.detectType(plain))language='mermaid'}catch{}}
  if(!language&&!file)return say(W('This text is not a figure that Mermaid or orbfin can draw.'));
  if(!await leave())return;
  if(language)await open({language,source:plain,dirty:true});else await fromImage(file);
});
document.addEventListener('contextmenu',e=>{
  if(e.target.closest('.orbfin-editor,input,textarea')||large)return;
  e.preventDefault();leave().then(ok=>ok&&choose(e.clientX,e.clientY));
});

// ---- The pane ----
function start() {
  const s=$('stage');s.className='start';s.replaceChildren();s.style.removeProperty('--stage');
  const h=document.createElement('h1');h.textContent=W('Start a figure');s.append(h);
  const b=button(s,W('Choose a figure…'),()=>{const r=b.getBoundingClientRect();choose(r.left,r.bottom+4)},'main');
  button(s,W('Annotate a picture…'),pickImage);
  if(state.office&&host.can.picture)button(s,W('Annotate the selected shape or picture'),fromSlide);
  const p=document.createElement('p');p.textContent=W('You can also paste Mermaid text or a picture here. To edit a figure on a slide, select it.');s.append(p);
}
function show() {
  const {editor,figure,office}=state,top=$('top'),foot=$('actions');
  top.replaceChildren();foot.replaceChildren();top.hidden=foot.hidden=!editor;
  if(!editor){start();return}
  if(large){
    const r=document.createElement('div');r.className='row';foot.append(r);
    button(r,W('Cancel'),()=>finish('cancel'));button(r,W('Done'),()=>finish('done'),'main');return;
  }
  button(top,W('New figure'),async()=>{if(await leave()){editor.destroy();Object.assign(state,{editor:null,figure:null,dirty:false});say('');show()}});
  if(office)button(top,W('Large window'),enlarge);
  const r=document.createElement('div');r.className='row';foot.append(r);
  if(!office)button(r,W('Save as a PowerPoint file'),save,'main');
  else if(figure){
    const mode=host.can.shapes?figure.data.mode??'shapes':'picture',other=mode==='shapes'?'picture':'shapes';
    button(r,W('Update'),()=>put(mode),'main');
    if(host.can.shapes)button(r,W(other==='picture'?'Update as a picture':'Update as shapes'),()=>put(other));
  }else{
    const shapes=host.can.newSlide;
    if(shapes)button(r,W('Insert as shapes'),()=>put('shapes'),'main');
    button(r,W('Insert as a picture'),()=>put('picture'),shapes?'':'main');
    if(host.can.shapes)check(foot,W('Put it on a new slide'),state.newSlide,v=>{state.newSlide=v});
  }
  if(office&&host.can.shapes&&editor.language==='mermaid')check(foot,W('Use the colors of the slide'),state.matched,on=>work(async()=>{
    state.matched=on;state.look=null;if(on)await look();
    background();state.dirty=true;await editor.refresh();
  }));
}
const enlarge=()=>work(async()=>{
  const {figure}=state,data=current(),url=new URL('?window=1',location.href);
  const next=await host.openWindow(url.href,{figure:data,look:state.look&&{...state.look,map:[...state.look.map]},language:document.documentElement.lang});
  if(!next)return;
  const look=state.look;await open({...next,dirty:true},figure);state.look=look;state.dirty=true;
});
let finish;
async function follow() {
  if(state.busy)return;
  let found;
  try{found=(await host.selected()).figure}catch{return}
  if(state.busy||!found||found.id===state.figure?.id&&found.slide===state.figure?.slide&&found.data.id===state.id)return;
  if(state.editor&&state.dirty)return say(W('Another figure is selected. This one has changes that are not on the slide yet.'),[[W('Open the selected one'),()=>{state.dirty=false;follow()}],[W('Cancel'),()=>{}]]);
  await open(found.data,found);
}

// ---- Start ----
const ready=globalThis.Office?Promise.race([Office.onReady(),new Promise(r=>setTimeout(r,8000))]):Promise.resolve();
await ready;
state.office=large?false:host.inPowerPoint();
OrbfinEditor.setLanguage(setWords(globalThis.Office?.context?.displayLanguage??navigator.language));
if(large){
  const send=m=>{for(const p of host.split(m))Office.context.ui.messageParent(p)};
  finish=async type=>{state.editor.blur();await state.editor.idle();send(type==='done'?{type,figure:current()}:{type})};
  Office.context.ui.addHandlerAsync(Office.EventType.DialogParentMessageReceived,e=>receive(e.message),()=>send({type:'ready'}));
  const receive=host.joiner(m=>{
    OrbfinEditor.setLanguage(setWords(m.language));
    state.look=m.look&&{...m.look,map:new Map(m.look.map)};open(m.figure);
  });
}else{
  show();
  if(state.office&&host.can.edit){host.onSelection(()=>{clearTimeout(follow.timer);follow.timer=setTimeout(follow,150)});follow()}
  else if(state.office&&!host.can.newSlide)say(W('This PowerPoint is too old for this add-in. Update it, or use PowerPoint on the web.'),[],true);
}
