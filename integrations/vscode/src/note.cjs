// Figures and pictures of an open note.
'use strict';
const path=require('node:path');
const vscode=require('vscode');
const {findFigures,insertChange}=require('../lib/dist/orbfin-editor.cjs');
const {loadAssets}=require('../lib/node/assets.cjs');
const {t}=require('./words.cjs');

const isNote=document=>/^(markdown|orbfin)$/.test(document.languageId)&&/^(file|untitled)$/.test(document.uri.scheme);
// An .orbfin file is one figure without fences.
function figures(document) {
  const text=document.getText();
  if(document.languageId!=='orbfin')return findFigures(text);
  const to=text.replace(/(\r?\n)+$/,'').length;
  return [{language:'orbfin',source:text.slice(0,to).replace(/\r\n/g,'\n'),start:0,end:to,from:0,to,indent:'',mark:'',empty:false}];
}
// A note may use the pictures of its workspace, or of its own folder when it is
// opened on its own. A note without a file has none.
function folderOf(uri) {
  if(uri.scheme!=='file')return null;
  const folder=vscode.workspace.getWorkspaceFolder(uri),dir=path.dirname(uri.fsPath);
  return {dir,root:folder?.uri.scheme==='file'?folder.uri.fsPath:dir};
}
function readPicture(uri,name) {
  const at=folderOf(uri);
  if(!at)return null;
  try{return loadAssets('picture: image src='+JSON.stringify(name)+' alt="x"',at).assets[name]??null}catch{return null}
}
const relative=(dir,file)=>path.relative(dir,file).split(path.sep).join('/');
// A free name in the folder images beside the note.
async function freeName(dir,name) {
  const {name:stem,ext}=path.parse(name.replace(/[\\/:*?"<>|\s]+/g,'-')),there=async f=>{try{await vscode.workspace.fs.stat(vscode.Uri.file(f));return true}catch{return false}};
  for(let i=1;;i++){const file=path.join(dir,'images',(stem||'picture')+(i>1?'-'+i:'')+ext);if(!await there(file))return file}
}
// A picture inside the workspace stays where it is. Others are copied.
async function storePicture(uri,file) {
  const {dir,root}=folderOf(uri),inside=file.scheme==='file'&&!/^\.\.(?:[\\/]|$)/.test(path.relative(root,file.fsPath))&&!path.isAbsolute(path.relative(root,file.fsPath));
  if(inside)return relative(dir,file.fsPath);
  const to=await freeName(dir,path.posix.basename(file.path));
  await vscode.workspace.fs.copy(file,vscode.Uri.file(to));
  return relative(dir,to);
}
async function savePicture(uri,name,bytes) {
  const {dir}=folderOf(uri),to=await freeName(dir,name);
  await vscode.workspace.fs.writeFile(vscode.Uri.file(to),bytes);
  return relative(dir,to);
}
// A picture from one of our pages, {name, url}, becomes a file beside the note.
async function keepPicture(uri,m) {
  if(!folderOf(uri)){
    const save=t('Save'),document=await vscode.workspace.openTextDocument(uri);
    // Not awaited: the page goes on without the picture.
    vscode.window.showInformationMessage(t('Save the note first. Pictures are kept beside it.'),save).then(a=>a===save&&document.save());
    return null;
  }
  const type=m.url.match(/^data:image\/(png|jpeg|webp);base64,/)?.[1];
  if(!type)return null;
  const stem=path.parse(m.name||'').name||'picture';
  try{return await savePicture(uri,stem+'.'+(type==='jpeg'?'jpg':type),Buffer.from(m.url.slice(m.url.indexOf(',')+1),'base64'))}
  catch(e){void vscode.window.showErrorMessage(t('The picture could not be saved in the folder images beside the note. {0}',e.message));return null}
}
// A figure from one of our pages, {name, alt, url}, becomes a picture file where
// the person chooses. GitHub shows such a file, but not the annotations.
async function saveFigure(uri,m) {
  const type=m.url.match(/^data:image\/(png|svg\+xml);base64,/)?.[1];
  if(!type)return;
  const at=folderOf(uri),name=path.basename(m.name),near=at??(vscode.workspace.workspaceFolders?.[0]&&{dir:vscode.workspace.workspaceFolders[0].uri.fsPath});
  const file=await vscode.window.showSaveDialog({title:t('Save the figure as a picture'),filters:type==='png'?{PNG:['png']}:{SVG:['svg']},
    ...(near&&{defaultUri:vscode.Uri.file(path.join(near.dir,(at?path.parse(uri.fsPath).name+'-':'')+name))})});
  if(!file)return;
  try{await vscode.workspace.fs.writeFile(file,Buffer.from(m.url.slice(m.url.indexOf(',')+1),'base64'))}
  catch(e){return void vscode.window.showErrorMessage(t('The picture file could not be saved. {0}',e.message))}
  const saved=t('Saved {0}.',path.basename(file.fsPath));
  // A link only works from a note that has a place of its own.
  if(!at||file.scheme!=='file')return void vscode.window.showInformationMessage(saved);
  const copy=t('Copy Markdown'),link='!['+String(m.alt??'').replace(/[\[\]\n]/g,' ')+']('+relative(at.dir,file.fsPath).split('/').map(encodeURIComponent).join('/')+')';
  // Not awaited: the page goes on without an answer.
  vscode.window.showInformationMessage(saved,copy).then(a=>a===copy&&vscode.env.clipboard.writeText(link));
}
// A message of a page. Something that did not happen must not be overlooked.
function tell({text,problem}) {
  if(problem)void vscode.window.showWarningMessage(text);
  else vscode.window.setStatusBarMessage(text,8000);
}
// Change only the characters that differ, so the cursor and undo stay useful.
async function replace(document,{from,to,insert}) {
  const old=document.getText().slice(from,to);let a=0,b=0;
  while(a<old.length&&a<insert.length&&old[a]===insert[a])a++;
  // Never cut a line end or a character of two units in half.
  if(/[\r\ud800-\udbff]/.test(old[a-1]??''))a--;
  while(b<old.length-a&&b<insert.length-a&&old[old.length-1-b]===insert[insert.length-1-b])b++;
  if(b&&/[\n\udc00-\udfff]/.test(old[old.length-b]))b--;
  const edit=new vscode.WorkspaceEdit();
  edit.replace(document.uri,new vscode.Range(document.positionAt(from+a),document.positionAt(to-b)),insert.slice(a,insert.length-b));
  return vscode.workspace.applyEdit(edit);
}
// Put a new figure at an offset, or into the empty block there. Returns its start.
async function insertAt(document,offset,figure) {
  const text=document.getText(),change=insertChange(text,offset,figure);
  // VS Code has no position between the two characters of a Windows line end.
  const inside=at=>text[at-1]==='\r'&&text[at]==='\n';
  if(inside(change.to))change.to--;
  if(inside(change.from)){change.from--;if(change.start>change.from)change.start--}
  return await replace(document,change)?change.start:null;
}
module.exports={insertAt,isNote,figures,folderOf,readPicture,storePicture,keepPicture,saveFigure,replace,tell};
