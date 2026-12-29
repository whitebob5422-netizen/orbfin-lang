// Tables of a note, edited in their cells. The text of the table stays the only
// copy: each input rewrites the line of its row.
import {StateField} from '@codemirror/state';
import {Decoration,EditorView,WidgetType} from '@codemirror/view';
import {ensureSyntaxTree,syntaxTree} from '@codemirror/language';
import {isolateHistory,redo,undo} from '@codemirror/commands';
import {inline} from './inline.mjs';
import {w} from './words.mjs';

// ---- The text ----
export function cellsOf(line) {
  let s=line.trim();
  if(s[0]==='|')s=s.slice(1);
  const out=[];let from=0;
  for(let i=0;i<=s.length;i++)if(i===s.length||s[i]==='|'){
    if(i===s.length&&!s.slice(from).trim()&&out.length)break;
    out.push(s.slice(from,i).trim());from=i+1;
  }else if(s[i]==='\\')i++;
  return out;
}
const rowText=cells=>'| '+cells.join(' | ')+' |';
const ruleText=aligns=>rowText(aligns.map(a=>({left:':---',center:':---:',right:'---:'})[a]??'---'));
export const emptyTable=(columns=3,rows=2)=>[rowText(Array.from({length:columns},(_,i)=>w('Column')+' '+(i+1))),ruleText(Array(columns).fill('')),...Array(rows).fill(rowText(Array(columns).fill('')))].join('\n');
function parse(text) {
  const lines=text.split('\n'),aligns=cellsOf(lines[1]).map(c=>c.startsWith(':')&&c.endsWith(':')?'center':c.endsWith(':')?'right':c.startsWith(':')?'left':'');
  const fit=line=>Array.from({length:aligns.length},(_,i)=>cellsOf(line)[i]??'');
  return {aligns,rows:[fit(lines[0]),...lines.slice(2).map(fit)]};
}
const write=t=>[rowText(t.rows[0]),ruleText(t.aligns),...t.rows.slice(1).map(rowText)].join('\n');
// A bare | would end the cell.
const safe=s=>{let out='';for(let i=0;i<s.length;i++){if(s[i]==='\\'&&i+1<s.length)out+=s[i]+s[++i];else out+=s[i]==='|'?'\\|':s[i]}return out.replace(/\\$/,'\\\\').replace(/\s*\n\s*/g,'<br>').trim()};

// ---- The view ----
class TableView extends WidgetType {
  constructor(text,menu){super();Object.assign(this,{text,menu})}
  eq(o){return o.text===this.text}
  get estimatedHeight(){return this.text.split('\n').length*36}
  ignoreEvent(){return true}
  toDOM(view) {
    const box=document.createElement('div');box.className='note-table';box.contentEditable='false';
    this.build(box,view);return box;
  }
  updateDOM(box,view,from) {
    const a=parse(this.text),b=box.table;
    if(!b||a.rows.length!==b.rows.length||a.aligns.join()!==b.aligns.join()){this.build(box,view);return true}
    box.table=a;
    for(const cell of box.querySelectorAll('[data-r]')){
      const s=a.rows[+cell.dataset.r][+cell.dataset.c];
      if(cell===document.activeElement){if(safe(cell.textContent)!==s)cell.textContent=s;cell.source=s}
      else if(cell.source!==s)fill(cell,s);
    }
    return true;
  }
  build(box,view) {
    const t=box.table=parse(this.text),grid=document.createElement('table'),{menu}=this;
    t.rows.forEach((row,r)=>{
      const tr=grid.insertRow();
      row.forEach((s,c)=>{
        const cell=document.createElement(r?'td':'th');cell.dataset.r=r;cell.dataset.c=c;cell.style.textAlign=t.aligns[c];
        cell.contentEditable='plaintext-only';
        fill(cell,s);tr.append(cell);
      });
    });
    box.replaceChildren(grid);
    for(const [name,label,act] of [['row',w('Add row'),t=>t.rows.push(t.aligns.map(()=>''))],['column',w('Add column'),t=>addColumn(t,t.aligns.length)]]){
      const b=document.createElement('button');b.type='button';b.className='note-add-'+name;b.title=label;b.setAttribute('aria-label',label);b.textContent='+';
      b.onclick=()=>change(view,box,act,name==='row'?[box.table.rows.length,0]:[0,box.table.aligns.length]);
      box.append(b);
    }
    // One set of listeners for all cells. A rebuilt table replaces them.
    const at=e=>e.target.closest?.('[data-r]'),place=cell=>[+cell.dataset.r,+cell.dataset.c];
    // The marks show while the cell is edited.
    grid.addEventListener('focusin',e=>{
      const cell=at(e);
      if(!cell||cell.textContent===cell.source&&!cell.firstElementChild)return;
      cell.textContent=cell.source;getSelection().selectAllChildren(cell);getSelection().collapseToEnd();
    });
    grid.addEventListener('focusout',e=>{const cell=at(e);if(cell)fill(cell,cell.source)});
    grid.addEventListener('input',e=>{const cell=at(e);if(cell&&!e.isComposing)put(view,box,cell)});
    grid.addEventListener('compositionend',e=>{const cell=at(e);if(cell)put(view,box,cell)});
    grid.addEventListener('keydown',e=>{
      const cell=at(e);if(!cell||e.isComposing)return;
      const [r,c]=place(cell),{rows,aligns}=box.table,mod=e.ctrlKey||e.metaKey,key=e.key.toLowerCase();
      if(e.key==='Tab'){
        const i=r*aligns.length+c+(e.shiftKey?-1:1);
        if(i<0)leave(view,box,true);
        else if(i>=rows.length*aligns.length)change(view,box,t=>t.rows.push(t.aligns.map(()=>'')),[r+1,0]);
        else focus(box,Math.floor(i/aligns.length),i%aligns.length);
      }else if(e.key==='Enter'||e.key==='ArrowDown'){r+1<rows.length?focus(box,r+1,c):leave(view,box)}
      else if(e.key==='ArrowUp'){r?focus(box,r-1,c):leave(view,box,true)}
      else if(e.key==='Escape')leave(view,box);
      // The browser would take the whole note.
      else if(mod&&key==='a')getSelection().selectAllChildren(cell);
      else if(mod&&key==='z')(e.shiftKey?redo:undo)(view);
      else if(mod&&key==='y')redo(view);
      else return;
      e.preventDefault();e.stopPropagation();
    });
    grid.addEventListener('contextmenu',e=>{
      const cell=at(e);if(!cell)return;
      e.preventDefault();e.stopPropagation();
      const [r,c]=place(cell),{rows,aligns}=box.table,run=(act,to)=>()=>change(view,box,act,to);
      menu([
        ...(r?[{label:w('Add row above'),icon:'up',run:run(t=>t.rows.splice(r,0,t.aligns.map(()=>'')),[r,c])}]:[]),
        {label:w('Add row below'),icon:'down',run:run(t=>t.rows.splice(r+1,0,t.aligns.map(()=>'')),[r+1,c])},
        {label:w('Add column before'),icon:'left',run:run(t=>addColumn(t,c),[r,c])},{label:w('Add column after'),icon:'right',run:run(t=>addColumn(t,c+1),[r,c+1])},
        {label:w('Align column'),items:[['left','Left'],['center','Center'],['right','Right']].map(([v,l])=>({label:w(l),on:aligns[c]===v,run:run(t=>{t.aligns[c]=v},[r,c])}))},{divider:true},
        {label:w('Delete row'),disabled:!r,remove:true,run:run(t=>t.rows.splice(r,1),[Math.min(r,rows.length-2),c])},
        {label:w('Delete column'),disabled:aligns.length<2,remove:true,run:run(t=>{t.aligns.splice(c,1);t.rows.forEach(x=>x.splice(c,1))},[r,Math.max(0,c-1)])},
        {label:w('Delete table'),remove:true,run:()=>{const [from,to]=range(view,box);view.dispatch({changes:{from,to:Math.min(view.state.doc.length,to+1)},selection:{anchor:from},annotations:isolateHistory.of('full'),userEvent:'delete.table'});view.focus()}}
      ],e.clientX,e.clientY,()=>focus(box,r,c));
    });
  }
}
const addColumn=(t,i)=>{t.aligns.splice(i,0,'');t.rows.forEach(x=>x.splice(i,0,''))};
function fill(cell,s){cell.source=s;cell.replaceChildren(inline(s))}
function focus(box,r,c) {
  const cell=box.querySelector('[data-r="'+r+'"][data-c="'+c+'"]');
  if(!cell)return;
  cell.focus();const s=getSelection();s.selectAllChildren(cell);s.collapseToEnd();cell.scrollIntoView({block:'nearest',inline:'nearest'});
}
function range(view,box) {
  const at=view.posAtDOM(box);let found=[at,at];
  view.state.field(tables).between(at,at,(from,to)=>{found=[from,to]});
  return found;
}
function put(view,box,cell) {
  const r=+cell.dataset.r,c=+cell.dataset.c,s=safe(cell.textContent);
  if(!box.isConnected||!box.table.rows[r]||s===box.table.rows[r][c])return;
  const row=[...box.table.rows[r]];row[c]=s;cell.source=s;
  const line=view.state.doc.line(view.state.doc.lineAt(range(view,box)[0]).number+(r?r+1:0));
  view.dispatch({changes:{from:line.from,to:line.to,insert:rowText(row)},userEvent:'input.type.table'});
}
function change(view,box,act,to) {
  const [from,end]=range(view,box),t=parse(view.state.sliceDoc(from,end));act(t);
  view.dispatch({changes:{from,to:end,insert:write(t)},annotations:isolateHistory.of('full'),userEvent:'input.table'});
  enterCell(view,from,()=>to);
}
function leave(view,box,up=false) {
  const [from,to]=range(view,box),n=view.state.doc.length;
  document.activeElement?.blur();
  // Always a line to go to.
  if(up?!from:to>=n)view.dispatch({changes:{from:up?0:n,insert:'\n'}});
  view.focus();view.dispatch({selection:{anchor:up?Math.max(0,from-1):to+1},scrollIntoView:true});
}
/** Put the cursor into a table that starts at an offset, or into its last cell. */
export function enterTable(view,from,last=false) {
  enterCell(view,from,t=>last?[t.rows.length-1,t.aligns.length-1]:[0,0]);
}
// At once when the table is on the page, so that no key is lost.
function enterCell(view,from,place,again=true) {
  const box=[...view.contentDOM.querySelectorAll('.note-table')].find(b=>view.posAtDOM(b)===from);
  if(box)focus(box,...place(box.table));
  else if(again)requestAnimationFrame(()=>enterCell(view,from,place,false));
}

// ---- Where the tables are ----
let make;
function find(state) {
  const tree=ensureSyntaxTree(state,state.doc.length,80)??syntaxTree(state),all=[];
  // Tables inside quotes and lists stay text, so only the top level counts.
  tree.iterate({enter(n){
    if(n.name!=='Table')return /^(Document|Body)$/.test(n.name)||n.type.isTop;
    const a=state.doc.lineAt(n.from),b=state.doc.lineAt(n.to);
    if(b.number>a.number&&a.from===n.from)all.push(Decoration.replace({widget:make(state.sliceDoc(a.from,b.to)),block:true}).range(a.from,b.to));
    return false;
  }});
  return Decoration.set(all);
}
const tables=StateField.define({
  create:find,
  update:(v,t)=>t.docChanged||syntaxTree(t.state)!==syntaxTree(t.startState)?find(t.state):v,
  provide:f=>[EditorView.decorations.from(f),EditorView.atomicRanges.of(v=>v.state.field(f))]
});
/** openMenu(items, x, y, back) */
export function tableEditing(openMenu) {
  make=text=>new TableView(text,openMenu);
  return tables;
}
/** Text right below a table would become a row of it. Put an empty line between,
 *  before the first key arrives, so that input methods are not disturbed. */
export const belowTable=[EditorView.inputHandler.of((view,from,to,text)=>{
  // Text that comes without a key, as from dictation.
  if(view.composing||from!==to||!apart(view))return false;
  view.dispatch(view.state.replaceSelection(text),{userEvent:'input.type'});return true;
}),EditorView.domEventHandlers({
  keydown(e,view){if((e.key.length===1&&!e.ctrlKey&&!e.metaKey&&!e.altKey)||e.keyCode===229)apart(view);return false},
  paste(e,view){apart(view);return false}
})];
function apart(view) {
  const r=view.state.selection.main,l=view.state.doc.lineAt(r.head);
  if(!r.empty||l.text.trim()||tableBefore(view.state,l.from)===null)return false;
  view.dispatch({changes:{from:l.from,insert:'\n'},selection:{anchor:r.head+1},userEvent:'input.type'});return true;
}
/** The start of a table that ends just before an offset. */
export function tableBefore(state,at) {
  let found=null;
  state.field(tables).between(Math.max(0,at-1),at,(from,to)=>{if(to===at-1)found=from});
  return found;
}
