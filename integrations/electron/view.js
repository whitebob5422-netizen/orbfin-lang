'use strict';
mermaid.initialize({startOnLoad:false});
const md=markdownit(),page=document.querySelector('#note');
let text='',view=null;
// Pictures stay files beside the note. The source only holds their names.
const options={mermaid,resolve:name=>notes.asset(name),saveImage:async file=>notes.saveImage(await file.arrayBuffer(),file.type)};
// Remember the lines of each block, to insert below the one under the pointer.
md.core.ruler.push('lines',s=>{for(const t of s.tokens)if(t.map&&t.nesting>=0&&!t.hidden)t.attrSet('data-end',String(t.map[1]))});

async function show() {
  view?.destroy();
  page.innerHTML=md.render(text);
  view=await OrbfinEditor.editNote(page,{...options,markdown:text,onChange:save});
}
function save(next){text=next;return notes.save(text)}

document.addEventListener('contextmenu',e=>{
  if(e.target.closest('.orbfin-ui'))return;
  e.preventDefault();
  // Edits of a figure can change its number of lines, so count from the text now.
  const block=e.target.closest('[data-end]');
  let offset=text.length;
  if(block){
    const own=md.parse(text,{}).filter(t=>t.map&&t.nesting>=0&&!t.hidden&&t.type!=='fence'),n=[...page.querySelectorAll('[data-end]:not(pre,code)')].indexOf(block);
    if(own[n])offset=text.split('\n').slice(0,own[n].map[1]).join('\n').length;
  }
  OrbfinEditor.openInsertMenu({...options,x:e.clientX,y:e.clientY,onInsert:async figure=>{
    const change=OrbfinEditor.insertChange(text,offset,figure);
    await save(text.slice(0,change.from)+change.insert+text.slice(change.to));
    await show();
  }});
});
(async()=>{text=await notes.read();await show();window.ready=true})();
