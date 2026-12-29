// The tree of figures to insert, and the tools that put one into a note.
const samples=/*@SAMPLES@*/[];
const groupNames={connections:'Connections',design:'Design',plan:'Planning',think:'Thinking',data:'Numbers',shapes:'Shapes and sketches'};
const titleIn=s=>s.title[currentLanguage]??s.title.en;
// Samples without words have a single source for every language.
const sourceIn=s=>currentLanguage==='ja'?s.source:s.en??s.source;
const titleOf=kind=>{const s=samples.find(s=>s.id===kind);return s?titleIn(s):T('Mermaid diagram')};
// A new figure around a picture, ready for annotations.
function pictureFigure(name,asset,alt=T('Picture')) {
  const w=Math.min(900,Math.round(900*asset.w/asset.h)),h=Math.round(w*asset.h/asset.w);
  return 'figure annotation '+JSON.stringify(alt)+'\nslide size='+list([w,h])+'\nphoto: image src='+JSON.stringify(name)+' at='+list([w/2,h/2].map(v=>Math.round(v*2)/2))+' size='+list([w,h])+' alt='+JSON.stringify(alt);
}
const previews=new Map();
async function preview(card,s,options) {
  const source=sourceIn(s),key=s.id+'-'+currentLanguage+(isDark(card.ownerDocument.body)?'-dark':'');
  if(!previews.has(key))previews.set(key,(async()=>s.language==='orbfin'?(options.engine??Orbfin).render(source,options.assets??{}):(await inTurn(()=>options.mermaid.render('orbfin-preview-'+(++serialNumber),source))).svg)());
  let svg;
  try{svg=await previews.get(key)}catch(e){previews.delete(key);throw e}
  if(!card.isConnected)return;
  const box=card.ownerDocument.createElement('div'),name=card.ownerDocument.createElement('p');
  box.innerHTML=svg;name.textContent=titleIn(s);card.replaceChildren(box,name);
  const el=box.querySelector('svg');el.style.maxWidth='100%';el.style.width='100%';el.style.height='170px';el.removeAttribute('height');
}
/** Items for a host's own menu, or for openInsertMenu. */
function insertItems(options) {
  setLanguage(options.locale);
  const insert=(language,source)=>options.onInsert({language,source});
  // Offer only what the host's version of Mermaid can draw.
  const drawn=s=>{try{return !options.mermaid.detectType||!!options.mermaid.detectType(s.source)}catch{return false}};
  const of=group=>samples.filter(s=>s.group===group&&(!options.only||s.language===options.only)&&(s.language==='orbfin'||options.mermaid&&drawn(s))).map(s=>({label:titleIn(s),icon:s.id==='sketch'?'shapes':s.id,run:()=>insert(s.language,sourceIn(s)),...(options.previews===false?{}:{preview:card=>preview(card,s,options)})}));
  const groups=Object.keys(groupNames).map(group=>({label:T(groupNames[group]),icon:group,items:of(group)})).filter(g=>g.items.length);
  if(options.only==='mermaid')return groups;
  return [...groups.slice(0,-1),...(groups.length>1?[{divider:true}]:[]),groups.at(-1),{label:T('Annotated picture…'),icon:'photo',run:async()=>{
    const helper=pictureHelper(options),file=await helper.pickImage(),got=file&&await helper.importImage(file);
    if(got)insert('orbfin',pictureFigure(...got));
  }}];
}
// importImage and pickImage of the editor, without a figure on the page.
function pictureHelper(options) {
  const h=Object.create(FigureEditor.prototype);
  return Object.assign(h,{options,doc:options.document??document,language:'orbfin',assets:{},pictures:new Map(),stops:[]});
}
/** Read a pasted or dropped picture and return the source of a new figure. */
async function figureFromImage(file,options={}) {
  setLanguage(options.locale);
  const got=await pictureHelper(options).importImage(file);
  return got&&{language:'orbfin',source:pictureFigure(...got)};
}
function openInsertMenu(options) {
  const doc=options.document??document;
  menu.open(doc,[...insertItems(options),...(options.items??[])],options.x,options.y,{back:options.onClose,dark:options.theme==='dark'||options.theme!=='light'&&isDark(doc.elementFromPoint(options.x,options.y)??doc.body)});
}
/** The same menu for the host's own things, such as a table. */
function openMenu(items,options) {
  setLanguage(options.locale);
  const doc=options.document??document;
  menu.open(doc,items,options.x,options.y,{back:options.onClose,dark:options.theme==='dark'||options.theme!=='light'&&isDark(doc.elementFromPoint(options.x,options.y)??doc.body)});
}

// ---- Figures in a Markdown text ----
/** Every mermaid and orbfin code block with its offsets in the text. */
function findFigures(markdown) {
  const out=[];let open=null,offset=0;
  for(const line of markdown.split('\n')){
    const end=offset+line.length,text=line.replace(/\r$/,'');
    if(open){
      if(new RegExp('^\\s{0,3}'+open.mark[0]+'{'+open.mark.length+',}\\s*$').test(text.slice(text.startsWith(open.indent)?open.indent.length:0))){
        if(open.language){
          open.to=Math.max(open.from,offset-1);open.end=end;
          const raw=markdown.slice(open.from,open.to);
          open.source=(raw.endsWith('\r')?raw.slice(0,-1):raw).split(/\r?\n/).map(l=>l.startsWith(open.indent)?l.slice(open.indent.length):l.trimStart()).join('\n');
          open.empty=offset===open.from;out.push(open);
        }
        open=null;
      }
    }else{
      const m=text.match(/^(\s*)(`{3,}|~{3,})\s*([^\s`{]*)/);
      if(m)open={language:/^(mermaid|orbfin)$/i.test(m[3])?m[3].toLowerCase():null,start:offset,from:end+1,indent:m[1],mark:m[2]};
    }
    offset=end+1;
  }
  return out;
}
const blankFigure=f=>!(f.language==='mermaid'?OrbfinMermaid.strip(f.source):f.source).trim();
/** The edit that puts a new source into a code block: {from, to, insert}. */
function figureChange(markdown,f,source,language=f.language) {
  const eol=/\r\n/.test(markdown)?'\r\n':'\n',text=source.replace(/\n$/,'').split('\n').map(l=>l?f.indent+l:l).join(eol);
  const head=language===f.language?'':markdown.slice(f.start,f.from).replace(/mermaid|orbfin/i,language);
  return {from:head?f.start:f.from,to:f.empty?f.from:f.to,insert:head+text+(f.empty?eol:markdown[f.to-1]==='\r'&&f.to>f.from?'\r':'')};
}
/** The edit that inserts a new code block at an offset, on lines of its own. */
function insertChange(markdown,offset,{language,source}) {
  const inside=findFigures(markdown).find(f=>offset>=f.start&&offset<=f.end),eol=/\r\n/.test(markdown)?'\r\n':'\n';
  // An empty block is a place for the figure, not a neighbor.
  if(inside&&blankFigure(inside))return {...figureChange(markdown,inside,source,language),start:inside.start};
  let from=inside?inside.end:offset,to=from;
  const start=from?markdown.lastIndexOf('\n',from-1)+1:0,stop=markdown.indexOf('\n',from)<0?markdown.length:markdown.indexOf('\n',from);
  const blank=!inside&&!markdown.slice(start,stop).trim();
  if(blank){from=start;to=stop}else from=to=stop;
  const before=markdown.slice(0,from),after=markdown.slice(to);
  const lead=!before?'':blank?(/\n\s*\n$/.test(before)?'':eol):eol+eol,tail=!after?eol:!after.trim()?'':/^\r?\n\s*\n/.test(after)?'':/^\r?\n/.test(after)?eol:eol+eol;
  const block='```'+language+eol+source.split('\n').join(eol)+eol+'```';
  return {from,to,insert:lead+block+tail,start:from+lead.length};
}

// ---- A rendered note ----
/** Replace the code blocks under root by editors. Changes come back as Markdown. */
async function editNote(root,options) {
  let text=options.markdown;const all=[];
  const free=findFigures(text).map((f,i)=>({...f,i}));
  for(const el of root.querySelectorAll('pre.mermaid,pre.orbfin,pre>code.language-mermaid,pre>code.language-orbfin')){
    const pre=el.tagName==='PRE'?el:el.parentElement,language=/mermaid/.test(el.className)?'mermaid':'orbfin',source=pre.textContent.replace(/\n$/,'');
    const k=free.findIndex(f=>f.language===language&&f.source.trim()===source.trim());
    if(k<0||language==='mermaid'&&!options.mermaid)continue;
    const [{i}]=free.splice(k,1),host=pre.ownerDocument.createElement('div');
    pre.replaceWith(host);
    const slot={i,host};
    const put=change=>{text=text.slice(0,change.from)+change.insert+text.slice(change.to);options.onChange?.(text)};
    const open=(language,source)=>createEditor(host,{...options,language,source,
      onReplace:f=>{
        put(figureChange(text,findFigures(text)[slot.i],f.source,f.language));
        slot.editor.destroy();slot.editor=open(f.language,f.source);
      },
      onChange:s=>put(figureChange(text,findFigures(text)[slot.i],s)),
      onRemove:()=>{
        const f=findFigures(text)[slot.i],rest=text.slice(f.end).match(/^\r?\n(\r?\n)?/)?.[0].length??0;
        slot.editor.destroy();host.remove();all.splice(all.indexOf(slot),1);
        for(const s of all)if(s.i>slot.i)s.i--;
        put({from:f.start,to:f.end+rest,insert:''});
      }});
    slot.editor=open(language,source);
    all.push(slot);
  }
  await Promise.all(all.map(s=>s.editor.ready));
  return {get markdown(){return text},get editors(){return all.map(s=>s.editor)},destroy(){for(const s of all)s.editor.destroy()}};
}
function createEditor(parent,options={}) {
  setLanguage(options.locale);
  return new FigureEditor(parent,options);
}
