// Runs in the preview after the bundled annotations. VS Code keeps the source
// of each diagram it has drawn in data-vscode-context.
(()=>{
'use strict';
const {OrbfinMermaid,annotated,problemList,icons}=OrbfinEmbed;
const done=new WeakMap();
function sourceOf(holder) {
  try{return JSON.parse(holder.dataset.vscodeContext).mermaidSource}catch{return null}
}
function assets() {
  try{return JSON.parse(document.getElementById('orbfin-assets').dataset.assets)}catch{return {}}
}
function annotate() {
  let images;
  for(const holder of document.querySelectorAll('.mermaid')){
    const svg=holder.querySelector('svg'),source=sourceOf(holder);
    if(!svg||typeof source!=='string'||!annotated(source)||done.has(svg))continue;
    done.set(svg,true);
    let problems;
    try{problems=OrbfinMermaid.apply(svg,source,{assets:images??=assets(),icons}).problems}
    catch(e){problems=[{message:e.message}]}
    const outer=holder.closest('.mermaid-wrapper')??holder;
    // A change of theme draws the same block again.
    if(outer.nextElementSibling?.classList.contains('orbfin-problems'))outer.nextElementSibling.remove();
    if(problems.length)outer.after(problemList(document,problems));
    // Annotations may enlarge the drawing. VS Code fits its frame to the
    // drawing whenever the height of the frame changes.
    const frame=holder.closest('.mermaid-wrapper');
    if(frame)frame.style.height=frame.getBoundingClientRect().height+1+'px';
  }
}
let waiting=false;
new MutationObserver(()=>{
  if(waiting)return;
  waiting=true;
  // Wait until VS Code has given the diagram its size.
  requestAnimationFrame(()=>requestAnimationFrame(()=>{waiting=false;annotate()}));
}).observe(document.body,{childList:true,subtree:true});
annotate();
})();
