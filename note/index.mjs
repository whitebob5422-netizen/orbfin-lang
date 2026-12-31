// An editor for a whole Markdown note: text, tables and figures are written in
// the place where they are read. To only show a note, use orbfin/embed.
//   const note=createNoteEditor(parent,{markdown,mermaid,imageURL,resolve,saveImage,onChange})
import * as state from '@codemirror/state';
import * as view from '@codemirror/view';
import * as commands from '@codemirror/commands';
import {syntaxHighlighting,HighlightStyle,StreamLanguage,syntaxTree} from '@codemirror/language';
import {autocompletion,completionKeymap,startCompletion} from '@codemirror/autocomplete';
import {highlightSelectionMatches,search,searchKeymap} from '@codemirror/search';
import {markdown,markdownKeymap,markdownLanguage} from '@codemirror/lang-markdown';
import {javascript} from '@codemirror/lang-javascript';
import {json} from '@codemirror/lang-json';
import {python} from '@codemirror/lang-python';
import {yaml,yamlFrontmatter} from '@codemirror/lang-yaml';
import {shell} from '@codemirror/legacy-modes/mode/shell';
import {tags} from '@lezer/highlight';
import {live,nameOf} from './live.mjs';
import {belowTable,emptyTable,enterTable,tableBefore,tableEditing} from './table.mjs';
import {pasteVideo,videoAt,videoItems} from './video.mjs';
import {phrases,setWords,w} from './words.mjs';
import {codeMirror,insertItems,openMenu,openInsertMenu,insertInto,insertChange,figureFromImage,pictureFigure,samples,figuresIn} from '../dist/orbfin-editor.mjs';

const {EditorView,keymap}=view;
const settings=state.Facet.define({combine:all=>all[0]});

// ---- Pictures and links ----
const outside=name=>/^[a-z][a-z\d+.-]*:/i.test(name)||name.startsWith('//');
const canAnnotate=(options,name)=>!!options.resolve&&!outside(name)&&/\.(png|jpe?g|webp)$/i.test(name);
async function annotate(v,at) {
  const options=v.state.facet(settings),found=pictureAt(v.state,at);
  if(!found)return;
  const before=v.state.doc,asset=await options.resolve(found.name);
  if(v.state.doc!==before)return;
  if(!asset)return options.onMessage?.(w('This picture could not be read.'));
  const line=v.state.doc.lineAt(found.from),alone=!v.state.sliceDoc(line.from,found.from).trim()&&!v.state.sliceDoc(found.to,line.to).trim(),figure={language:'orbfin',source:pictureFigure(found.name,asset,found.alt||undefined)};
  // The figure takes the place of a picture that has the line to itself.
  const text=v.state.doc.toString(),{start,...change}=insertChange(alone?text.slice(0,line.from)+text.slice(line.to):text,alone?line.from:line.to,figure);
  // The figure is empty until it is drawn. Without this, a note near its end
  // becomes too short for the place it is scrolled to, and the page slides.
  const {style}=v.contentDOM;style.minHeight=v.contentDOM.offsetHeight+'px';
  v.dispatch(...(alone?[{changes:{from:line.from,to:line.to}}]:[]),{changes:change,sequential:true,annotations:commands.isolateHistory.of('full'),userEvent:'input.figure'});
  v.dispatch({selection:{anchor:Math.min(v.state.doc.length,start+change.insert.trim().length+1)}});
  select(v,start,()=>{style.minHeight=''});
}
function select(v,start,done,left=20) {
  const editor=figuresIn(v).find(f=>f.start===start)?.editor;
  if(editor)editor.ready.then(()=>editor.focus()).finally(()=>done?.());else if(left)setTimeout(select,50,v,start,done,left-1);else done?.();
}
/** The picture at an offset, or the first one of its line. */
function pictureAt(s,at) {
  const line=s.doc.lineAt(at),all=[];
  syntaxTree(s).iterate({from:line.from,to:line.to,enter(n){
    if(n.name!=='Image')return;
    const url=n.node.getChildren('URL').at(-1),marks=n.node.getChildren('LinkMark');
    if(url)all.push({from:n.from,to:n.to,name:nameOf(s.sliceDoc(url.from,url.to)),alt:s.sliceDoc(marks[0].to,marks[1].from)});
  }});
  return all.find(p=>at>=p.from&&at<=p.to)??all[0];
}
const slug=s=>s.trim().toLowerCase().replace(/[^\p{L}\p{M}\p{N}\p{Pc}\- ]/gu,'').replace(/ /g,'-');
function follow(cm,href) {
  const options=cm.state.facet(settings);
  if(href[0]!=='#')return options.onOpenLink?.(href);
  let fence=null;const seen=new Map(),want=slug(href.slice(1));
  for(let i=1;i<=cm.state.doc.lines;i++){
    const l=cm.state.doc.line(i),f=l.text.match(/^\s*(`{3,}|~{3,})/)?.[1];
    if(f){if(!fence)fence=f;else if(f[0]===fence[0]&&f.length>=fence.length)fence=null;continue}
    const h=!fence&&l.text.match(/^#{1,6}\s+(.*?)\s*#*$/)?.[1];
    if(!h)continue;
    const s=slug(h.replace(/\[([^\]]*)\]\([^)]*\)/g,'$1')),n=seen.get(s)??0;seen.set(s,n+1);
    if((n?s+'-'+n:s)===want)return cm.dispatch({selection:{anchor:l.from},effects:EditorView.scrollIntoView(l.from,{y:'start',yMargin:20})});
  }
  options.onMessage?.(w('No heading for this link.'));
}

// ---- Editing the text ----
const wrap=(mark,after=mark)=>v=>{
  v.dispatch(v.state.changeByRange(r=>{
    const s=v.state,n=mark.length,on=s.sliceDoc(r.from-n,r.from)===mark&&s.sliceDoc(r.to,r.to+after.length)===after;
    return on?{changes:[{from:r.from-n,to:r.from},{from:r.to,to:r.to+after.length}],range:state.EditorSelection.range(r.anchor-n,r.head-n)}
      :{changes:[{from:r.from,insert:mark},{from:r.to,insert:after}],range:state.EditorSelection.range(r.anchor+n,r.head+n)};
  }),{userEvent:'input'});
  v.focus();return true;
};
const link=v=>{
  const r=v.state.selection.main,s=v.state.sliceDoc(r.from,r.to),at=r.from+(s?s.length+3:1);
  v.dispatch({changes:{from:r.from,to:r.to,insert:'['+s+']()'},selection:{anchor:at},userEvent:'input'});v.focus();return true;
};
const start=mark=>v=>{
  const r=v.state.selection.main,changes=[];let i=0;
  for(let n=v.state.doc.lineAt(r.from).number,end=v.state.doc.lineAt(r.to).number;n<=end;n++){
    const l=v.state.doc.line(n),[,indent,old]=l.text.match(/^(\s*)(#{1,6}\s+|[-*+] \[[ xX]\] |[-*+]\s|\d+[.)]\s|>\s?)?/),from=l.from+indent.length;
    changes.push({from,to:from+(old??'').length,insert:mark==='1. '?++i+'. ':mark});
  }
  const set=v.state.changes(changes);
  v.dispatch({changes:set,selection:v.state.selection.map(set,1),userEvent:'input'});v.focus();return true;
};
function insertTable(v) {
  const text=v.state.doc.toString(),l=v.state.doc.lineAt(v.state.selection.main.head),blank=!l.text.trim(),table=emptyTable(),n=l.number;
  const above=blank?n>1&&v.state.doc.line(n-1).text.trim():true,below=n<v.state.doc.lines&&v.state.doc.line(n+1).text.trim();
  const lead=blank?(above?'\n':''):'\n\n',from=blank?l.from:l.to;
  v.dispatch({changes:{from,to:l.to,insert:lead+table+(l.to===text.length||below?'\n':'')},selection:{anchor:from+lead.length+table.length+(l.to===text.length||below||n<v.state.doc.lines?1:0)},annotations:commands.isolateHistory.of('full'),userEvent:'input.table'});
  enterTable(v,from+lead.length);return true;
}
// The host may lend its clipboard, since a page may not always read it.
const clipboard=v=>v.state.facet(settings).clipboard??navigator.clipboard;
const copy=cut=>v=>{
  const {from,to}=v.state.selection.main;
  clipboard(v).writeText(v.state.sliceDoc(from,to));
  if(cut)v.dispatch({changes:{from,to},userEvent:'delete.cut'});
  v.focus();
};
// Desktop apps let a page paste as Ctrl+V does, with pictures and files. A
// browser does not, and there the page asks for the clipboard itself.
const paste=async v=>{
  const doc=v.dom.ownerDocument,options=v.state.facet(settings);let found=false;
  const look=e=>{const d=e.clipboardData;found=!!d&&(d.files.length>0||d.getData('text/plain')!=='')};
  v.focus();doc.addEventListener('paste',look,true);
  let done=false;try{done=doc.execCommand('paste')}catch{}
  doc.removeEventListener('paste',look,true);
  if(done&&found)return;
  try{
    for(const item of await navigator.clipboard.read()){
      const type=item.types.find(t=>t.startsWith('image/'));
      if(type)return pastePicture(v,await item.getType(type));
    }
  }catch{}
  let text='';try{text=(await clipboard(v).readText()).replace(/\r\n?/g,'\n')}catch{}
  v.focus();
  if(text&&pasteVideo(v,text))return;
  if(text)v.dispatch(v.state.replaceSelection(text),{userEvent:'input.paste',scrollIntoView:true});
  else options.onMessage?.(w('There is no text or picture to paste.'),true);
};
async function pastePicture(v,file) {
  const {mermaid,resolve,saveImage,onMessage,locale}=v.state.facet(settings),f=await figureFromImage(file,{mermaid,resolve,saveImage,onMessage,locale});
  if(f)select(v,insertInto(v,f));
}
function menuItems(v) {
  const item=(label,run,more)=>({label:w(label),run:()=>run(v),...more}),r=v.state.selection.main,video=videoAt(v.state,r.head),picture=!video&&pictureAt(v.state,r.head),options=v.state.facet(settings);
  return [
    ...(picture&&canAnnotate(options,picture.name)?[item('Annotate this picture',()=>annotate(v,picture.from),{icon:'photo'})]:[]),
    ...(video?[{label:w('Look of the video'),art:'<path d="M3 5h18v14H3zM10 9v6l5-3z"/>',items:videoItems(v,video)}]:[]),
    item('Insert table',insertTable,{art:'<path d="M3 5h18v14H3zM3 10h18M9 5v14M15 5v14"/>'}),item('Link',link,{art:'<path d="M10 14a4 4 0 0 0 6 0l3-3a4 4 0 0 0-6-6l-1 1M14 10a4 4 0 0 0-6 0l-3 3a4 4 0 0 0 6 6l1-1"/>'}),{divider:true},
    {label:w('Format'),items:[item('Bold',wrap('**')),item('Italic',wrap('*')),item('Strike through',wrap('~~')),item('Code',wrap('`'))]},
    {label:w('Paragraph'),items:[item('Heading 1',start('# ')),item('Heading 2',start('## ')),item('Heading 3',start('### ')),item('Bullet list',start('- ')),item('Numbered list',start('1. ')),item('Task list',start('- [ ] ')),item('Quote',start('> ')),item('Plain text',start(''))]},{divider:true},
    item('Cut',copy(true),{disabled:r.empty}),item('Copy',copy(false),{disabled:r.empty}),item('Paste',paste),item('Select all',v=>{commands.selectAll(v);v.focus()}),
    ...(options.menuItems?.(v)??[])
  ];
}
// "/" at the start of a word lists what can be inserted.
const drawable=(mermaid,source)=>{try{return !!mermaid&&(!mermaid.detectType||!!mermaid.detectType(source))}catch{return false}};
function slash(context) {
  const options=context.state.facet(settings),{locale}=options;
  const m=context.matchBefore(/(?:^|[\s　])[/／][^\s/／]*/);
  if(!m||/^(FencedCode|CodeText|InlineCode)/.test(syntaxTree(context.state).resolveInner(context.pos,-1).name))return null;
  const at=m.from+m.text.search(/[/／]/),clear=(v,to)=>v.dispatch({changes:{from:at,to}});
  const option=(label,run,detail,also='')=>({label:label+(also?' '+also:''),displayLabel:label,detail,apply:(v,_,from,to)=>{clear(v,to);run(v)}});
  return {from:at+1,options:[
    option(w('Insert table'),insertTable,w('Table'),'table'),
    ...[['Heading 1','# '],['Heading 2','## '],['Heading 3','### '],['Bullet list','- '],['Numbered list','1. '],['Task list','- [ ] '],['Quote','> ']].map(([name,mark])=>option(w(name),start(mark),w('Text'),locale==='en'?'':name)),
    ...samples.filter(s=>s.language==='orbfin'||drawable(options.mermaid,s.source)).map(s=>option(s.title[locale],v=>select(v,insertInto(v,{language:s.language,source:locale==='ja'?s.source:s.en??s.source})),s.language==='mermaid'?'Mermaid':'Orbfin',s.id+(locale==='en'?'':' '+s.title.en)))
  ].map((o,i)=>({...o,boost:-i}))};
}
// Enter after ```name also writes the end of the block.
const closeFence=v=>{
  const r=v.state.selection.main,l=v.state.doc.lineAt(r.head),m=l.text.match(/^(\s*)(`{3,}|~{3,})\s*[\w+#.-]+\s*$/);
  if(!r.empty||!m||r.head!==l.to)return false;
  // Not at the end of a block, and not when the block is already closed.
  const node=syntaxTree(v.state).resolveInner(l.from+m[1].length,1);let block=node;
  while(block&&block.name!=='FencedCode')block=block.parent;
  if(!block||v.state.doc.lineAt(block.from).from!==l.from||block.getChildren('CodeMark').length>1)return false;
  v.dispatch({changes:{from:r.head,insert:'\n'+m[1]+'\n'+m[1]+m[2]},selection:{anchor:r.head+1+m[1].length},userEvent:'input'});return true;
};
const intoTable=v=>{
  const r=v.state.selection.main,at=r.empty&&v.state.doc.lineAt(r.head).from===r.head?tableBefore(v.state,r.head):null;
  if(at===null)return false;
  enterTable(v,at,true);return true;
};

// ---- The page ----
const colors=HighlightStyle.define([
  {tag:tags.keyword,class:'tok-keyword'},{tag:[tags.string,tags.special(tags.string)],class:'tok-string'},{tag:[tags.number,tags.bool,tags.null],class:'tok-number'},{tag:tags.comment,class:'tok-comment'},
  {tag:[tags.function(tags.variableName),tags.function(tags.propertyName)],class:'tok-function'},{tag:[tags.typeName,tags.className,tags.tagName],class:'tok-type'},{tag:[tags.propertyName,tags.attributeName],class:'tok-property'}
]);
const plain=StreamLanguage.define(shell);
// The source of a figure, while it is open. Both languages are close enough.
const figureText=StreamLanguage.define({
  startState:()=>({}),
  token(s) {
    if(s.sol()&&s.match(/^\s*%% orbfin\b/))return 'keyword';
    if(s.sol()&&s.match(/^\s*(%%|#|\/\/).*/))return 'comment';
    if(s.match(/^"(?:[^"\\]|\\.)*"/))return 'string';
    if(s.match(/^[\w$-]+(?==(?!=))/))return 'propertyName';
    if(s.match(/^-?\d+(?:\.\d+)?%?(?![\w])/))return 'number';
    if(s.match(/^(?:<?[-=.]{2,}[->ox]*|->)/))return 'operator';
    if(s.match(/^[\p{L}\p{N}_$]+/u))return words.has(s.current())?'keyword':s.match(/^\s*:(?!:)/,false)?'typeName':null;
    s.next();return null;
  }
});
const words=new Set('figure slide page image box circle ellipse diamond note connect labels at size offset move flowchart graph subgraph end sequenceDiagram participant actor classDiagram class stateDiagram state erDiagram gantt section pie mindmap timeline journey gitGraph title style classDef direction LR RL TB TD BT'.split(' '));
function codeLanguage(info) {
  const name=info.toLowerCase().match(/^[\w+#-]*/)[0];
  if(/^(jsx?|javascript|mjs|cjs)$/.test(name))return javascript({jsx:true}).language;
  if(/^(tsx?|typescript)$/.test(name))return javascript({jsx:name==='tsx',typescript:true}).language;
  if(/^jsonc?$/.test(name))return json().language;
  if(/^(py|python)$/.test(name))return python().language;
  if(/^ya?ml$/.test(name))return yaml().language;
  if(/^(sh|bash|zsh|shell)$/.test(name))return plain;
  if(/^(orbfin|mermaid)$/.test(name))return figureText;
  return null;
}
/** options: see types/note.d.ts. */
export function createNoteEditor(parent,options={}) {
  const doc=parent.ownerDocument,locale=/^ja\b/i.test(options.locale??doc.documentElement.lang)?'ja':'en';
  setWords(locale);
  const own={...options,locale},{mermaid,resolve,saveImage,saveFigure,onMessage,theme}=options,shared={mermaid,resolve,saveImage,saveFigure,onMessage,theme,locale};
  const host={copy:text=>(options.clipboard??navigator.clipboard).writeText(text),url:name=>options.imageURL?.(name)??name,canAnnotate:name=>canAnnotate(options,name),annotate,
    videoMenu:(v,video,x,y)=>openMenu(videoItems(v,video),{x,y,locale,theme,document:doc,onClose:()=>v.focus()})};
  const cm=new EditorView({parent,state:state.EditorState.create({doc:options.markdown??'',selection:options.selection,extensions:[
    settings.of(own),
    state.Prec.high(keymap.of([
      {key:'Mod-b',run:wrap('**')},{key:'Mod-i',run:wrap('*')},{key:'Mod-k',run:link},{key:'Enter',run:closeFence},{key:'Backspace',run:intoTable},
      {key:'Mod-Shift-z',run:commands.redo,preventDefault:true},{key:'Mod-y',run:commands.redo,preventDefault:true}
    ])),
    commands.history(),view.drawSelection(),view.dropCursor(),EditorView.lineWrapping,state.EditorState.tabSize.of(4),
    state.EditorState.phrases.of(phrases()),
    yamlFrontmatter({content:markdown({base:markdownLanguage,codeLanguages:codeLanguage,addKeymap:false,completeHTMLTags:false})}),
    syntaxHighlighting(colors),
    codeMirror({state,view,commands},{...shared,menuItems}),
    EditorView.domEventHandlers({paste(e,v){if(e.clipboardData?.files.length||!pasteVideo(v,e.clipboardData?.getData('text/plain')??''))return false;e.preventDefault();return true}}),
    tableEditing((items,x,y,back)=>openMenu(items,{x,y,locale,theme,document:doc,onClose:back})),belowTable,live(host),
    search({top:true}),highlightSelectionMatches(),autocompletion({override:[slash],icons:false,maxRenderedOptions:60}),
    view.placeholder(w('Write here, or right-click to insert a figure or a table')),
    keymap.of([...markdownKeymap,...completionKeymap,...searchKeymap,...commands.historyKeymap,commands.indentWithTab,...commands.defaultKeymap]),
    EditorView.editorAttributes.of({class:'orbfin-note'}),EditorView.contentAttributes.of({spellcheck:'false','aria-label':w('Text')}),
    EditorView.updateListener.of(u=>{if(u.docChanged)options.onChange?.(u.state.doc.toString())}),
    options.extensions??[]
  ]})});
  // A link opens with a click. The arrow keys reach its text.
  cm.dom.addEventListener('mousedown',e=>{
    const a=e.button===0&&e.target.closest?.('.note-link');
    if(!a)return;
    e.preventDefault();e.stopPropagation();follow(cm,a.dataset.href);
  },true);
  return {
    view:cm,
    get markdown(){return cm.state.doc.toString()},
    /** Another text from the host. The part that is the same stays in place. */
    setMarkdown(text) {
      const old=cm.state.doc.toString(),now=text.replace(/\r\n?/g,'\n'),n=Math.min(old.length,now.length);let a=0,b=0;
      while(a<n&&old[a]===now[a])a++;
      while(b<n-a&&old[old.length-1-b]===now[now.length-1-b])b++;
      if(old!==now)cm.dispatch({changes:{from:a,to:old.length-b,insert:now.slice(a,now.length-b)}});
    },
    /** The clipboard at the cursor, or at another place. */
    paste(at){if(at!==undefined)cm.dispatch({selection:{anchor:Math.min(at,cm.state.doc.length)},scrollIntoView:true});return paste(cm)},
    /** The menu of figures at the cursor, for a button of the host. */
    openInsertMenu() {
      const at=cm.coordsAtPos(cm.state.selection.main.head)??cm.dom.getBoundingClientRect();
      openInsertMenu({...shared,document:doc,x:at.left,y:at.bottom??at.top,onClose:()=>cm.focus(),onInsert:f=>select(cm,insertInto(cm,f))});
    },
    /** Draw the figures again, after Mermaid got another theme. */
    refresh(){for(const f of figuresIn(cm))f.editor?.refresh()},
    focus(){cm.focus()},
    destroy(){cm.destroy()}
  };
}
