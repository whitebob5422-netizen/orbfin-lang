// Five things: an editor for a whole note, with its figures in place, figures in
// the Markdown preview and in VS Code's own Markdown Editor, an editor for one
// figure beside the text, and commands that put new figures into a note.
'use strict';
const path=require('node:path');
const vscode=require('vscode');
const {markdownIt,assetNames,annotated}=require('./lib/dist/orbfin-embed.cjs');
const {samples,pictureFigure,codeName}=require('./lib/dist/orbfin-editor.cjs');
const {loadAssets}=require('./lib/node/assets.cjs');
const {FigurePanel}=require('./src/panel.cjs');
const {NoteViews}=require('./src/view.cjs');
const {BlockEditors,builtIn}=require('./src/block.cjs');
const {isNote,figures,folderOf,readPicture,storePicture,replace,insertAt}=require('./src/note.cjs');
const {t,japanese}=require('./src/words.cjs');

// ---- The Markdown preview ----
function load(source,env,language) {
  const at=env?.currentDocument&&folderOf(env.currentDocument);
  if(!at)return {};
  try{return loadAssets(source,{...at,language}).assets}catch{return {}}
}
// A Mermaid diagram with annotations is drawn by the preview script of this
// extension. Other Mermaid extensions and VS Code draw in their own ways and
// would drop the annotations, so the block is taken before they see it. Where
// nothing else draws Mermaid, every block is taken.
const alone=()=>!builtIn()&&!vscode.extensions.all.some(e=>/mermaid/i.test(e.id));
function annotatedMermaid(md) {
  md.core.ruler.push('orbfin_mermaid',state=>{
    for(const t of state.tokens)if(t.type==='fence'&&/^mermaid\b/i.test(t.info.trim())&&(annotated(t.content)||alone()))t.type='orbfin_mermaid';
  });
  md.renderer.rules.orbfin_mermaid=(tokens,i,options,env)=>{
    const source=tokens[i].content,e=md.utils.escapeHtml,names=assetNames(source,'mermaid');
    tokens[i].attrJoin('class','orbfin-mermaid');
    return '<div'+md.renderer.renderAttrs(tokens[i])+' data-vscode-context="'+e(JSON.stringify({webviewSection:'orbfin',orbfinSource:source}))+'"'+
      (names.length?' data-assets="'+e(JSON.stringify(load(source,env,'mermaid')))+'"':'')+'><pre><code>'+e(source)+'</code></pre></div>\n';
  };
}
// The menu of the preview passes this on to the command. VS Code does the same
// for Mermaid, under the name mermaidSource.
function menuContext(md) {
  const next=md.renderer.rules.fence;
  md.renderer.rules.fence=(tokens,i,...rest)=>{
    const html=next(tokens,i,...rest);
    if(!/^orbfin(?:\s|$)/i.test(tokens[i].info.trim()))return html;
    return '<div data-vscode-context="'+md.utils.escapeHtml(JSON.stringify({webviewSection:'orbfin',orbfinSource:tokens[i].content}))+'">'+html+'</div>\n';
  };
}
// The preview script adds the name of the language and a button to every block
// of code. Its words come from here.
function codeBlocks(md) {
  for(const type of ['fence','code_block']){
    const next=md.renderer.rules[type];
    if(next)md.renderer.rules[type]=(tokens,i,...rest)=>{
      const info=type==='fence'?tokens[i].info:'';
      if(!/^\s*(orbfin|mermaid)\b/i.test(info)){
        tokens[i].attrSet('data-orbfin-code',codeName(info));
        tokens[i].attrSet('data-orbfin-words',JSON.stringify([t('Copy'),t('Copied'),t('Copy code')]));
      }
      return next(tokens,i,...rest);
    };
  }
}

// ---- Commands ----
const say=text=>void vscode.window.showInformationMessage(text);
const activeNote=()=>[vscode.window.activeTextEditor,...vscode.window.visibleTextEditors].find(e=>e&&isNote(e.document));

// VS Code's own Markdown Editor does not tell extensions where its cursor is.
async function chooseFigure(panel,uri) {
  const document=await vscode.workspace.openTextDocument(uri),all=figures(document);
  if(!all.length)return say(t('This note has no figure yet.'));
  const picked=all.length>1?await vscode.window.showQuickPick(all.map(f=>({label:f.source.split('\n').find(l=>l.trim())?.trim()||t('Empty figure'),description:f.language==='mermaid'?'Mermaid':'Orbfin',detail:t('Line {0}',document.positionAt(f.start).line+1),figure:f})),{title:t('Edit a figure')}):{figure:all[0]};
  if(picked)await panel.open(document,picked.figure.start);
}
// From a CodeLens, the menu of the text, the menu of the preview or the palette.
async function editFigure(panel,uri,start) {
  if(uri instanceof vscode.Uri&&typeof start==='number')return panel.open(await vscode.workspace.openTextDocument(uri),start);
  const drawn=uri?.orbfinSource??uri?.mermaidSource;
  if(typeof drawn==='string'){
    const same=s=>s.replace(/\r\n/g,'\n').trim(),active=activeNote()?.document;
    for(const doc of [active,...vscode.workspace.textDocuments])if(doc&&isNote(doc)){
      const f=figures(doc).find(f=>same(f.source)===same(drawn));
      if(f)return panel.open(doc,f.start);
    }
    return say(t('The text of this figure has changed. Open the note and try again.'));
  }
  const tab=vscode.window.tabGroups.activeTabGroup.activeTab?.input;
  if(tab?.viewType===BlockEditors.host)return chooseFigure(panel,tab.uri);
  const editor=activeNote();
  if(!editor)return say(t('Open a Markdown file first.'));
  const all=figures(editor.document),at=editor.document.offsetAt(editor.selection.active);
  // The figure at the cursor, or the next one, or the last one.
  const f=all.find(f=>at<=f.end)??all.at(-1);
  if(!f)return insertFigure(panel);
  return panel.open(editor.document,f.start);
}
async function put(panel,editor,figure) {
  const {document}=editor,start=await insertAt(document,document.offsetAt(editor.selection.active),figure);
  if(start!==null)await panel.open(document,start);
}
async function noteForInsert() {
  const editor=activeNote();
  if(editor?.document.languageId==='markdown')return editor;
  return vscode.window.showTextDocument(await vscode.workspace.openTextDocument({language:'markdown',content:''}),vscode.ViewColumn.One);
}
const groups=()=>({connections:t('Connections'),design:t('Design'),plan:t('Planning'),think:t('Thinking'),data:t('Numbers'),shapes:t('Shapes and sketches')});
const figureOf=s=>({language:s.language,source:japanese()?s.source:s.en??s.source});
async function insertFigure(panel) {
  const editor=await noteForInsert(),items=[{label:'$(file-media) '+t('Annotate a picture…'),picture:true}];
  for(const [group,label] of Object.entries(groups())){
    items.push({label,kind:vscode.QuickPickItemKind.Separator});
    // ZenUML needs an add-on that neither VS Code nor this extension holds.
    for(const s of samples)if(s.group===group&&s.id!=='zenuml')items.push({label:japanese()?s.title.ja:s.title.en,description:s.language==='mermaid'?'Mermaid':'Orbfin',sample:s});
  }
  const picked=await vscode.window.showQuickPick(items,{title:t('Insert a figure'),placeHolder:t('Choose a kind of figure. You can edit it with the mouse next.'),matchOnDescription:true});
  if(picked?.picture)return annotatePicture(panel);
  if(picked)await put(panel,editor,figureOf(picked.sample));
}
// ![text](picture.png) on a line, when the file can be read.
const pictureLine=/!\[([^\]]*)\]\(\s*(?:<([^>]+)>|([^\s)]+))(?:\s+["'(][^)]*)?\)/;
function pictureIn(document,line) {
  const text=document.lineAt(line).text,m=text.match(pictureLine),at=folderOf(document.uri);
  if(!m||!at||/^[a-z][a-z\d+.-]+:/i.test(m[2]??m[3]))return null;
  let name=m[2]??m[3];
  if(!m[2])try{name=decodeURIComponent(name)}catch{}
  if(!/\.(png|jpe?g|webp)$/i.test(name))return null;
  return {name,alt:m[1],range:new vscode.Range(line,m.index,line,m.index+m[0].length),alone:text.trim()===m[0]};
}
async function annotatePicture(panel,uri,line) {
  const editor=uri instanceof vscode.Uri&&typeof line==='number'?{document:await vscode.workspace.openTextDocument(uri)}:await noteForInsert(),{document}=editor;
  if(!folderOf(document.uri))return askToSave(document);
  const found=pictureIn(document,line??editor.selection.active.line);
  if(found){
    const asset=readPicture(document.uri,found.name);
    if(!asset)return say(t('{0} could not be read. Use a PNG, JPEG or WebP file in this folder.',found.name));
    const figure={language:'orbfin',source:pictureFigure(found.name,asset,found.alt||t('Picture'))};
    if(found.alone){
      const from=document.offsetAt(found.range.start),to=document.offsetAt(found.range.end),eol=document.eol===vscode.EndOfLine.CRLF?'\r\n':'\n',indent=document.lineAt(found.range.start.line).text.match(/^\s*/)[0];
      const block=['```orbfin',...figure.source.split('\n'),'```'].join(eol+indent);
      if(await replace(document,{from,to,insert:block}))await panel.open(document,from-indent.length);
      return;
    }
    return put(panel,{document,selection:{active:found.range.end}},figure);
  }
  const picture=await choosePicture(document);
  if(picture)await put(panel,editor,picture);
}
// A figure with a picture that the person chooses, or null.
async function choosePicture(document) {
  const [file]=await vscode.window.showOpenDialog({title:t('Choose a picture to annotate'),openLabel:t('Annotate'),filters:{[t('Pictures')]:['png','jpg','jpeg','webp']},defaultUri:vscode.Uri.file(folderOf(document.uri).dir)})??[];
  if(!file)return null;
  try{
    const name=await storePicture(document.uri,file),asset=readPicture(document.uri,name);
    if(!asset)throw new Error(name);
    return {language:'orbfin',source:pictureFigure(name,asset,path.parse(file.path).name)};
  }catch(e){say(t('{0} could not be read. Use a PNG, JPEG or WebP file in this folder.',path.posix.basename(file.path)));return null}
}
// ---- Pictures from the preview ----
// The notes that a preview has drawn, the newest last.
const previewed=new Map();
function remember(md) {
  const next=md.renderer.render;
  md.renderer.render=function(tokens,options,env){
    const uri=env?.currentDocument;
    if(uri){previewed.delete(uri.toString());previewed.set(uri.toString(),uri)}
    return next.call(this,tokens,options,env);
  };
}
// A shortcut does not say which preview it came from. The tab names its note.
function previewedNote() {
  const tab=vscode.window.tabGroups.activeTabGroup.activeTab;
  return tab?.input?.uri??[...previewed.values()].reverse().find(u=>tab?.label.endsWith(path.posix.basename(u.path)));
}
// The end of the last line with text before the line of the next block.
function placeBefore(document,line) {
  let i=line<0||line>document.lineCount?document.lineCount-1:line-1;
  while(i>0&&!document.lineAt(i).text.trim())i--;
  return new vscode.Position(Math.max(0,i),document.lineAt(Math.max(0,i)).text.length);
}
const offsetIn=(document,position)=>document.getText(new vscode.Range(new vscode.Position(0,0),position)).replace(/\r\n?/g,'\n').length;
async function previewPaste(notes,at) {
  const uri=at?.orbfinNote?vscode.Uri.parse(at.orbfinNote):previewedNote();
  if(!uri)return say(t('Open a Markdown file first.'));
  const document=await vscode.workspace.openTextDocument(uri);
  if(!folderOf(uri))return askToSave(document);
  let place;
  if(at?.orbfinNote)place=placeBefore(document,at.orbfinBefore);
  // Without a pointer, the cursor of the note says where, or else its end.
  else if(!notes.shows(uri))place=vscode.window.visibleTextEditors.find(e=>e.document===document)?.selection.active??placeBefore(document,-1);
  await notes.paste(uri,place&&offsetIn(document,place));
}
async function previewPicture(at) {
  const uri=at?.orbfinNote?vscode.Uri.parse(at.orbfinNote):previewedNote();
  if(!uri)return say(t('Open a Markdown file first.'));
  const document=await vscode.workspace.openTextDocument(uri);
  if(!folderOf(uri))return askToSave(document);
  const picture=await choosePicture(document);
  if(picture&&await insertAt(document,document.offsetAt(placeBefore(document,at?.orbfinBefore??-1)),picture)===null)void vscode.window.showWarningMessage(t('The note could not be changed.'));
}
async function askToSave(document) {
  const save=t('Save');
  if(await vscode.window.showInformationMessage(t('Save the note first. Pictures are kept beside it.'),save)===save)await document.save();
}
// A real folder, so that pictures can be added and changes can be kept.
async function openSample(context,panel) {
  const dir=vscode.Uri.joinPath(context.globalStorageUri,'sample'),note=vscode.Uri.joinPath(dir,japanese()?'orbfin.ja.md':'orbfin.md'),fs=vscode.workspace.fs;
  const from=name=>vscode.Uri.joinPath(context.extensionUri,'sample',name),fresh=await fs.readFile(from(path.posix.basename(note.path)));
  let old=null;
  try{old=await fs.readFile(note)}catch{}
  const again=t('Start over');
  if(!old||Buffer.compare(Buffer.from(old),Buffer.from(fresh))&&await vscode.window.showInformationMessage(t('You have changed the sample.'),{modal:true},t('Continue'),again)===again){
    await fs.copy(from('camera.jpg'),vscode.Uri.joinPath(dir,'camera.jpg'),{overwrite:true});
    const open=vscode.workspace.textDocuments.find(d=>d.uri.toString()===note.toString());
    if(open){await replace(open,{from:0,to:open.getText().length,insert:Buffer.from(fresh).toString('utf8')});await open.save()}
    else await fs.writeFile(note,fresh);
  }
  const document=await vscode.workspace.openTextDocument(note);
  await vscode.window.showTextDocument(document,vscode.ViewColumn.One);
  await panel.open(document,figures(document)[0].start);
}

// ---- Links above each figure and picture ----
class Links {
  constructor(){this.changed=new vscode.EventEmitter();this.onDidChangeCodeLenses=this.changed.event}
  provideCodeLenses(document) {
    if(!vscode.workspace.getConfiguration('orbfin',document).get('codeLens'))return [];
    const all=figures(document),at=line=>new vscode.Range(line,0,line,0);
    const out=all.map(f=>new vscode.CodeLens(at(document.positionAt(f.start).line),{title:'$(edit) '+t('Edit with the mouse'),command:'orbfin.editFigure',arguments:[document.uri,f.start]}));
    if(document.languageId!=='markdown')return out;
    // Not inside a code block of any kind.
    let fence=null;
    for(let i=0;i<document.lineCount;i++){
      const mark=document.lineAt(i).text.match(/^\s*(`{3,}|~{3,})/)?.[1];
      if(mark&&!fence)fence=mark;else if(mark&&mark[0]===fence[0]&&mark.length>=fence.length)fence=null;
      else if(!fence&&pictureIn(document,i))out.push(new vscode.CodeLens(at(i),{title:'$(comment) '+t('Annotate this picture'),command:'orbfin.annotatePicture',arguments:[document.uri,i]}));
    }
    return out;
  }
}

exports.activate=context=>{
  const panel=new FigurePanel(context.extensionUri),links=new Links(),blocks=new BlockEditors(context.extensionUri,panel),notes=new NoteViews(context.extensionUri),add=(...all)=>context.subscriptions.push(...all);
  const command=(name,run)=>add(vscode.commands.registerCommand('orbfin.'+name,run));
  command('editFigure',(uri,start)=>editFigure(panel,uri,start));
  command('insertFigure',()=>notes.active?notes.active.post({type:'insert'}):insertFigure(panel));
  // The tree in the menu of the text. A menu of VS Code needs a command for each kind.
  for(const s of samples)if(s.id!=='zenuml')command('insert.'+s.id,async()=>put(panel,await noteForInsert(),figureOf(s)));
  command('annotatePicture',(uri,line)=>annotatePicture(panel,uri,line));
  command('openSample',()=>openSample(context,panel));
  command('openNote',uri=>notes.open(uri instanceof vscode.Uri?uri:undefined));
  command('newNote',uri=>notes.create(uri instanceof vscode.Uri?uri:undefined));
  command('useForMarkdown',()=>notes.useAlways());
  command('openText',()=>notes.text());
  command('previewNote',()=>notes.preview());
  command('previewPaste',at=>previewPaste(notes,at));
  command('previewPicture',at=>previewPicture(at));
  command('previewCopy',()=>vscode.commands.executeCommand('editor.action.clipboardCopyAction'));
  // Figures in the chat. The tool runs in the Node.js of VS Code, so nothing else has to be installed.
  const {version}=context.extension.packageJSON,tool=vscode.Uri.joinPath(context.extensionUri,'lib/mcp/server.mjs').fsPath;
  add(vscode.lm.registerMcpServerDefinitionProvider('orbfin',{provideMcpServerDefinitions:()=>[new vscode.McpStdioServerDefinition('Orbfin',process.execPath,[tool],{ELECTRON_RUN_AS_NODE:'1'},version)]}));
  add(panel,blocks,notes.register(),links.changed,vscode.languages.registerCodeLensProvider([{language:'markdown'},{language:'orbfin'}],links),
    vscode.workspace.onDidChangeConfiguration(e=>{
      if(e.affectsConfiguration('orbfin'))links.changed.fire();
      if(e.affectsConfiguration('orbfin.language')){notes.relabel();panel.relabel();blocks.relabel();void vscode.commands.executeCommand('markdown.preview.refresh')}
    }));
  return {markdownCodeBlockEditors:blocks.api,extendMarkdownIt:md=>md.use(markdownIt,{assets:(source,env)=>load(source,env,'orbfin')}).use(menuContext).use(annotatedMermaid).use(codeBlocks).use(remember)};
};
