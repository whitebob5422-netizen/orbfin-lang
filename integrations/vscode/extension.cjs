// Three things: figures in the Markdown preview, an editor for them beside the
// text, and commands that put new figures into a note. VS Code draws Mermaid in
// the preview by itself since 1.121.
'use strict';
const path=require('node:path');
const vscode=require('vscode');
const {markdownIt,assetNames,annotated}=require('./lib/dist/orbfin-embed.cjs');
const {samples,insertChange,pictureFigure}=require('./lib/dist/orbfin-editor.cjs');
const {loadAssets}=require('./lib/node/assets.cjs');
const {FigurePanel}=require('./src/panel.cjs');
const {isNote,figures,folderOf,readPicture,storePicture,replace}=require('./src/note.cjs');
const {t}=vscode.l10n,japanese=/^ja\b/i.test(vscode.env.language);

// ---- The Markdown preview ----
function load(source,env,language) {
  const at=env?.currentDocument&&folderOf(env.currentDocument);
  if(!at)return {};
  try{return loadAssets(source,{...at,language}).assets}catch{return {}}
}
// VS Code names the document only while rendering, not while parsing. Leave a
// token for the sources, and read their images when it is rendered.
function mermaidAssets(md) {
  md.core.ruler.push('orbfin_assets',state=>{
    const sources=state.tokens.filter(t=>t.type==='fence'&&/^mermaid\b/i.test(t.info.trim())&&annotated(t.content)&&assetNames(t.content,'mermaid').length).map(t=>t.content);
    if(!sources.length)return;
    const token=new state.Token('orbfin_assets','',0);
    token.meta={sources};
    state.tokens.push(token);
  });
  md.renderer.rules.orbfin_assets=(tokens,i,options,env)=>{
    const assets=Object.assign({},...tokens[i].meta.sources.map(s=>load(s,env,'mermaid')));
    return '<div id="orbfin-assets" hidden data-assets="'+md.utils.escapeHtml(JSON.stringify(assets))+'"></div>\n';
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

// ---- Commands ----
const say=text=>void vscode.window.showInformationMessage(text);
const activeNote=()=>[vscode.window.activeTextEditor,...vscode.window.visibleTextEditors].find(e=>e&&isNote(e.document));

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
  const editor=activeNote();
  if(!editor)return say(t('Open a Markdown file first.'));
  const all=figures(editor.document),at=editor.document.offsetAt(editor.selection.active);
  // The figure at the cursor, or the next one, or the last one.
  const f=all.find(f=>at<=f.end)??all.at(-1);
  if(!f)return insertFigure(panel);
  return panel.open(editor.document,f.start);
}
async function put(panel,editor,figure) {
  const {document}=editor,text=document.getText(),change=insertChange(text,document.offsetAt(editor.selection.active),figure);
  // VS Code has no position between the two characters of a Windows line end.
  const inside=at=>text[at-1]==='\r'&&text[at]==='\n';
  if(inside(change.to))change.to--;
  if(inside(change.from)){change.from--;change.start--}
  if(await replace(document,change))await panel.open(document,change.start);
}
async function noteForInsert() {
  const editor=activeNote();
  if(editor?.document.languageId==='markdown')return editor;
  return vscode.window.showTextDocument(await vscode.workspace.openTextDocument({language:'markdown',content:''}),vscode.ViewColumn.One);
}
const groups={connections:t('Connections'),design:t('Design'),plan:t('Planning'),think:t('Thinking'),data:t('Numbers'),shapes:t('Shapes and sketches')};
async function insertFigure(panel) {
  const editor=await noteForInsert(),items=[{label:'$(file-media) '+t('Annotate a picture…'),picture:true}];
  for(const [group,label] of Object.entries(groups)){
    items.push({label,kind:vscode.QuickPickItemKind.Separator});
    // ZenUML needs an add-on that neither VS Code nor this extension holds.
    for(const s of samples)if(s.group===group&&s.id!=='zenuml')items.push({label:japanese?s.title.ja:s.title.en,description:s.language==='mermaid'?'Mermaid':'Orbfin',sample:s});
  }
  const picked=await vscode.window.showQuickPick(items,{title:t('Insert a figure'),placeHolder:t('Choose a kind of figure. You can edit it with the mouse next.'),matchOnDescription:true});
  if(picked?.picture)return annotatePicture(panel);
  if(picked)await put(panel,editor,{language:picked.sample.language,source:japanese?picked.sample.source:picked.sample.en??picked.sample.source});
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
  const [file]=await vscode.window.showOpenDialog({title:t('Choose a picture to annotate'),openLabel:t('Annotate'),filters:{[t('Pictures')]:['png','jpg','jpeg','webp']},defaultUri:vscode.Uri.file(folderOf(document.uri).dir)})??[];
  if(!file)return;
  try{
    const name=await storePicture(document.uri,file),asset=readPicture(document.uri,name);
    if(!asset)throw new Error(name);
    await put(panel,editor,{language:'orbfin',source:pictureFigure(name,asset,path.parse(file.path).name)});
  }catch(e){say(t('{0} could not be read. Use a PNG, JPEG or WebP file in this folder.',path.posix.basename(file.path)))}
}
async function askToSave(document) {
  const save=t('Save');
  if(await vscode.window.showInformationMessage(t('Save the note first. Pictures are kept beside it.'),save)===save)await document.save();
}
// A real folder, so that pictures can be added and changes can be kept.
async function openSample(context,panel) {
  const dir=vscode.Uri.joinPath(context.globalStorageUri,'sample'),note=vscode.Uri.joinPath(dir,japanese?'orbfin.ja.md':'orbfin.md'),fs=vscode.workspace.fs;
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
  const panel=new FigurePanel(context.extensionUri),links=new Links(),add=(...all)=>context.subscriptions.push(...all);
  const command=(name,run)=>add(vscode.commands.registerCommand('orbfin.'+name,run));
  command('editFigure',(uri,start)=>editFigure(panel,uri,start));
  command('insertFigure',()=>insertFigure(panel));
  command('annotatePicture',(uri,line)=>annotatePicture(panel,uri,line));
  command('openSample',()=>openSample(context,panel));
  add(panel,links.changed,vscode.languages.registerCodeLensProvider([{language:'markdown'},{language:'orbfin'}],links),
    vscode.workspace.onDidChangeConfiguration(e=>{if(e.affectsConfiguration('orbfin'))links.changed.fire()}));
  return {extendMarkdownIt:md=>md.use(markdownIt,{assets:(source,env)=>load(source,env,'orbfin')}).use(menuContext).use(mermaidAssets)};
};
