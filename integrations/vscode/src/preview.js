// Runs in the preview after the bundled annotations. Draws the Mermaid diagrams
// that have annotations, with a Mermaid of its own.
(()=>{
'use strict';
const {OrbfinMermaid,problemList,icons}=OrbfinEmbed,{nonce,src}=document.currentScript;
const drawn=new Map();
let library=null,serial=0,work=Promise.resolve();
const isDark=()=>/\bvscode-(dark|high-contrast(?!-light))\b/.test(document.body.className);
const read=holder=>{try{return JSON.parse(holder.dataset.vscodeContext).orbfinSource}catch{return null}};
// Mermaid is large, so it loads with the first such diagram. Another extension
// may have put its own under the same name. Leave that one in place.
const load=()=>library??=new Promise((done,fail)=>{
  const s=document.createElement('script'),old=Object.getOwnPropertyDescriptor(window,'mermaid');
  s.nonce=nonce;s.src=new URL('mermaid.min.js',src).href;
  s.onload=()=>{const ours=window.mermaid;if(old)Object.defineProperty(window,'mermaid',old);done(ours)};
  s.onerror=()=>{library=null;fail(Error('Mermaid could not be loaded.'))};
  document.head.append(s);
});
async function draw(holder,source,key,dark) {
  const mermaid=await load();
  if(!holder.isConnected||read(holder)!==source)return;
  mermaid.initialize({startOnLoad:false,suppressErrorRendering:true,theme:dark?'dark':'default'});
  let problems=[];
  try{
    const {svg}=await mermaid.render('orbfin-preview-'+(++serial),source);
    holder.innerHTML=svg;
    let assets={};try{assets=JSON.parse(holder.dataset.assets??'{}')}catch{}
    problems=OrbfinMermaid.apply(holder.querySelector('svg'),source,{assets,icons}).problems;
  }catch(e){problems=[{message:e.message}]}
  if(problems.length)holder.append(problemList(document,problems));
  holder.drawn=key;drawn.set(key,holder.innerHTML);
  if(drawn.size>60)drawn.delete(drawn.keys().next().value);
}
function update() {
  const dark=isDark();
  for(const holder of document.querySelectorAll('.orbfin-mermaid')){
    const source=read(holder),key=dark+(holder.dataset.assets??'')+source;
    if(typeof source!=='string'||holder.drawn===key&&holder.querySelector('svg,.orbfin-problems'))continue;
    // Every edit of the note brings the plain block back. Put a known drawing
    // there at once, before the page is painted.
    if(drawn.has(key)){holder.innerHTML=drawn.get(key);holder.drawn=key;continue}
    if(holder.waiting===key)continue;
    holder.waiting=key;
    work=work.then(()=>draw(holder,source,key,dark)).catch(e=>console.error(e)).then(()=>{if(holder.waiting===key)holder.waiting=null});
  }
}
new MutationObserver(update).observe(document.documentElement,{childList:true,subtree:true,attributes:true,attributeFilter:['class','data-vscode-context']});
update();
})();
