// The smallest note editor: the main process reads and saves the note and its
// images, and the page draws and edits the figures. The page itself has no
// access to files.
'use strict';
const {app,BrowserWindow,ipcMain}=require('electron');
const fs=require('node:fs/promises'),path=require('node:path');
const {loadAssets}=require('orbfin/node');

const note=process.env.ORBFIN_NOTE?path.resolve(process.env.ORBFIN_NOTE):path.join(__dirname,'note.md'),dir=path.dirname(note);
ipcMain.handle('note',()=>fs.readFile(note,'utf8'));
// One write after another, so that quick edits cannot mix.
let saving=Promise.resolve();
ipcMain.handle('save',(event,text)=>saving=saving.catch(()=>{}).then(()=>fs.writeFile(note,String(text))));
ipcMain.handle('asset',(event,name)=>loadAssets('p: image src='+JSON.stringify(String(name))+' alt="x"',{dir}).assets[name]??null);
ipcMain.handle('save-image',async(event,bytes,type)=>{
  const ending={'image/png':'.png','image/jpeg':'.jpg','image/webp':'.webp'}[type];
  if(!ending)return null;
  await fs.mkdir(path.join(dir,'images'),{recursive:true});
  const name='images/'+new Date().toISOString().replace(/\D/g,'')+ending;
  // wx: never replace a file that is already there.
  await fs.writeFile(path.join(dir,name),Buffer.from(bytes),{flag:'wx'});
  return name;
});

app.whenReady().then(()=>{
  const win=new BrowserWindow({width:1000,height:900,webPreferences:{preload:path.join(__dirname,'preload.cjs')}});
  win.loadFile('index.html');
});
app.on('window-all-closed',()=>app.quit());
