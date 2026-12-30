// The Orbfin editor: a whole Markdown file, written and drawn in one place. The
// text document stays the only copy, so saving, Git and the text editor work as
// with any other file.
'use strict';
const path=require('node:path');
const vscode=require('vscode');
const {folderOf,readPicture,keepPicture,saveFigure,tell}=require('./note.cjs');
const {t,japanese}=require('./words.cjs');

// CodeMirror counts a line end as one character, also in a Windows file.
const plain=s=>s.replace(/\r\n?/g,'\n');
function difference(old,now) {
  let a=0,b=0;const n=Math.min(old.length,now.length);
  while(a<n&&old[a]===now[a])a++;
  while(b<n-a&&old[old.length-1-b]===now[now.length-1-b])b++;
  return {from:a,to:old.length-b,insert:now.slice(a,now.length-b)};
}
function apply(text,changes) {
  let out='',at=0;
  for(const c of changes){out+=text.slice(at,c.from)+c.insert;at=c.to}
  return out+text.slice(at);
}

class NoteView {
  constructor(views,document,view) {
    Object.assign(this,{views,document,view,at:null,again:null,serial:0,text:plain(document.getText()),expected:null,settling:new Map(),work:Promise.resolve()});
    this.uri=document.uri.toString();
    // What the page is asked to do before it is there.
    this.open=new Promise(done=>{this.opened=done});
    const {Uri}=vscode,{webview}=view,files=Uri.joinPath(views.extension,'lib'),folder=folderOf(document.uri);
    const folders=folder?[Uri.file(folder.dir),Uri.file(folder.root)]:[];
    webview.options={enableScripts:true,localResourceRoots:[files,...folders]};
    this.base=folders.map(u=>webview.asWebviewUri(u).toString().replace(/\/$/,''));
    const url=name=>webview.asWebviewUri(Uri.joinPath(files,name)),source=webview.cspSource;
    this.page=()=>'<!DOCTYPE html><html lang="'+(japanese()?'ja':'en')+'"><head><meta charset="utf-8">'+
      '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src '+source+'; style-src '+source+' \'unsafe-inline\'; img-src '+source+' https: data: blob:; font-src '+source+' data:">'+
      ['dist/orbfin-editor.css','note.css'].map(f=>'<link rel="stylesheet" href="'+url(f)+'">').join('')+'</head><body><main></main>'+
      ['mermaid.min.js','note.js'].map(f=>'<script src="'+url(f)+'"></script>').join('')+'</body></html>';
    webview.html=this.page();
    this.stops=[
      webview.onDidReceiveMessage(m=>this.receive(m)),
      vscode.workspace.onDidChangeTextDocument(e=>{if(e.contentChanges.length&&e.document.uri.toString()===this.uri)this.follow()}),
      // Ctrl+S right after typing: let every key reach the document first.
      vscode.workspace.onWillSaveTextDocument(e=>{if(e.document.uri.toString()===this.uri)e.waitUntil(this.settle().then(()=>[]))}),
      view.onDidChangeViewState(()=>views.mark(this))
    ];
    view.onDidDispose(()=>{for(const s of this.stops)s.dispose();views.remove(this)});
  }
  post(message){return this.view.webview.postMessage(message)}
  settle() {
    return new Promise(done=>{
      const id=++this.serial,end=()=>{clearTimeout(timer);this.settling.delete(id);done()};
      // VS Code itself stops waiting after a moment.
      const timer=setTimeout(end,1200);
      this.settling.set(id,end);this.post({type:'settle',id});
    });
  }
  /** The page again, in the language of now, at the same place. */
  async relabel(){await this.settle();this.again=this.at??0;this.view.webview.html=this.page()}
  position(at){const before=this.text.slice(0,at),line=before.split('\n').length-1;return new vscode.Position(line,at-before.lastIndexOf('\n')-1)}
  /** The document has changed, by this page or by anything else. */
  follow() {
    const now=plain(this.document.getText()),old=this.text;
    if(now===this.expected){this.expected=null;this.text=now;return this.post({type:'accepted',version:this.document.version})}
    // Also when only the line ends changed, because the version moved on.
    this.text=now;this.post({type:'change',version:this.document.version,changes:[difference(old,now)]});
  }
  async edit({base,changes}) {
    // A change that the page has not seen yet is on its way there. The page
    // answers it with this edit, moved to its new place.
    if(base!==this.document.version)return;
    const edit=new vscode.WorkspaceEdit(),eol=this.document.eol===vscode.EndOfLine.CRLF?'\r\n':'\n';
    this.expected=apply(this.text,changes);
    // Nothing would change, so no event would come.
    if(this.expected===this.text){this.expected=null;return this.post({type:'accepted',version:base})}
    for(const c of changes)edit.replace(this.document.uri,new vscode.Range(this.position(c.from),this.position(c.to)),c.insert.replaceAll('\n',eol));
    const done=await vscode.workspace.applyEdit(edit);
    if(!done&&this.document.version===base){this.expected=null;this.post({type:'refused',version:base,text:this.text});void vscode.window.showWarningMessage(t('The note could not be changed.'))}
  }
  async receive(m) {
    const {uri}=this.document,reply=value=>this.post({type:'reply',id:m.id,value});
    if(m.type==='edit'){this.work=this.work.then(()=>this.edit(m)).catch(e=>console.error(e));return}
    if(m.type==='ready'){this.text=plain(this.document.getText());this.expected=null;return this.post({type:'open',text:this.text,version:this.document.version,base:this.base[0]??'',root:this.base[1]??'',at:this.views.start(this.uri)??this.again??undefined,quiet:this.again!==null}).then(()=>{this.again=null;this.opened()})}
    if(m.type==='settled'){this.settling.get(m.id)?.();return}
    if(m.type==='at'){this.at=m.at;return}
    if(m.type==='say')return tell(m);
    if(m.type==='picture')return reply(readPicture(uri,m.name));
    if(m.type==='save')return reply(await keepPicture(uri,m));
    if(m.type==='export')return saveFigure(uri,m);
    if(m.type==='copy')return vscode.env.clipboard.writeText(m.text);
    if(m.type==='paste')return reply(plain(await vscode.env.clipboard.readText()));
    if(m.type==='link')return this.openLink(m.href);
  }
  async openLink(href) {
    if(/^(https?|mailto):/i.test(href))return vscode.env.openExternal(vscode.Uri.parse(href,true));
    const folder=folderOf(this.document.uri);
    // Nothing else, such as command:, may start from a note.
    if(!folder||/^[a-z][a-z\d+.-]+:/i.test(href)||href.startsWith('//'))return;
    const name=href.replace(/[?#].*$/,''),file=vscode.Uri.file(name[0]==='/'?path.join(folder.root,name):path.resolve(folder.dir,name));
    let found=null;
    for(const f of path.extname(name)?[file]:[file,file.with({path:file.path+'.md'})])if(!found)try{await vscode.workspace.fs.stat(f);found=f}catch{}
    if(!found)return void vscode.window.setStatusBarMessage(t('{0} was not found.',name),8000);
    return /\.(md|markdown)$/i.test(found.path)?vscode.commands.executeCommand('vscode.openWith',found,NoteViews.type):vscode.commands.executeCommand('vscode.open',found);
  }
}

class NoteViews {
  static type='orbfin.note';
  constructor(extension){this.extension=extension;this.all=new Set();this.active=null;this.starts=new Map()}
  resolveCustomTextEditor(document,view){const v=new NoteView(this,document,view);this.all.add(v);this.mark(v)}
  mark(v){if(v.view.active)this.active=v;else if(this.active===v)this.active=null}
  remove(v){this.all.delete(v);if(this.active===v)this.active=null}
  relabel(){for(const v of this.all)v.relabel()}
  shows(uri){return [...this.all].some(v=>v.uri===uri.toString())}
  start(uri){const at=this.starts.get(uri);this.starts.delete(uri);return at}
  /** Open a file with one editor in place of the other, in the same tab group. */
  async swap(uri,type) {
    const same=t=>t.input?.uri?.toString()===uri.toString()&&(type==='default'?t.input.viewType===NoteViews.type:t.input instanceof vscode.TabInputText);
    const old=vscode.window.tabGroups.activeTabGroup.tabs.find(same);
    await vscode.commands.executeCommand('vscode.openWith',uri,type);
    // The new tab shares the document, so nothing unsaved is lost.
    if(old)await vscode.window.tabGroups.close(old,true);
  }
  /** Show a file in the editor, at the place where the text editor is. */
  async open(uri) {
    const editor=vscode.window.activeTextEditor;
    uri??=editor?.document.uri;
    if(!uri||!folderOf(uri))return void vscode.window.showInformationMessage(t('Save the note as a Markdown file first.'));
    if(editor?.document.uri.toString()===uri.toString())this.starts.set(uri.toString(),plain(editor.document.getText(new vscode.Range(new vscode.Position(0,0),editor.selection.active))).length);
    const old=[...this.all].find(v=>v.uri===uri.toString()),at=this.starts.get(uri.toString());
    await this.swap(uri,NoteViews.type);
    if(old&&at!==undefined&&this.starts.delete(uri.toString()))old.post({type:'go',at});
  }
  /** Open a note, or go to it, and paste a picture there. */
  async paste(uri,at) {
    const find=()=>[...this.all].find(v=>v.uri===uri.toString());let v=find();
    if(v)v.view.reveal(undefined,false);
    else{
      const tab=vscode.window.tabGroups.all.flatMap(g=>g.tabs.map(tab=>({tab,column:g.viewColumn}))).find(({tab})=>tab.input instanceof vscode.TabInputText&&tab.input.uri.toString()===uri.toString());
      await vscode.commands.executeCommand('vscode.openWith',uri,NoteViews.type,{viewColumn:tab?.column??vscode.ViewColumn.One});
      // The new tab shares the document, so nothing unsaved is lost.
      if(tab)await vscode.window.tabGroups.close(tab.tab,true);
      v=find();
    }
    if(!v)return;
    await v.open;await v.post({type:'paste',at});
  }
  /** A new empty note, open for writing. Nothing has to be typed first. */
  async create(folder) {
    const near=vscode.window.activeTextEditor?.document.uri??this.active?.document.uri??vscode.workspace.workspaceFolders?.[0]?.uri;
    folder??=near&&folderOf(near)?(vscode.workspace.workspaceFolders?.some(f=>f.uri.toString()===near.toString())?near:vscode.Uri.joinPath(near,'..')):null;
    let file;
    if(folder){
      const there=async u=>{try{await vscode.workspace.fs.stat(u);return true}catch{return false}},name=t('Untitled');
      for(let i=1;!file||await there(file);i++)file=vscode.Uri.joinPath(folder,name+(i>1?' '+i:'')+'.md');
    }else file=await vscode.window.showSaveDialog({title:t('New note'),filters:{Markdown:['md']}});
    if(!file)return;
    await vscode.workspace.fs.writeFile(file,new Uint8Array());
    await vscode.commands.executeCommand('vscode.openWith',file,NoteViews.type);
  }
  /** Make this the editor for Markdown files. Comparisons in Git stay text. */
  async useAlways() {
    const settings=vscode.workspace.getConfiguration('workbench'),now=settings.inspect('editorAssociations')?.globalValue??{};
    await settings.update('editorAssociations',{...now,'*.md':NoteViews.type,'{git,gitlens,git-graph}:/**/*.md':'default'},vscode.ConfigurationTarget.Global);
    const undo=t('Undo');
    if(await vscode.window.showInformationMessage(t('Markdown files now open in the Orbfin editor.'),undo)===undo)await settings.update('editorAssociations',now,vscode.ConfigurationTarget.Global);
  }
  /** Back to the text editor, at the same place. */
  async text() {
    const v=this.active;if(!v)return;
    const at=v.position(Math.min(v.at??0,v.text.length));
    await this.swap(v.document.uri,'default');
    const editor=vscode.window.activeTextEditor;
    if(v.at!==null&&editor?.document.uri.toString()===v.uri){editor.selection=new vscode.Selection(at,at);editor.revealRange(new vscode.Range(at,at),vscode.TextEditorRevealType.InCenterIfOutsideViewport)}
  }
  /** The Markdown preview beside the note, which shows the figures too. */
  async preview(){if(this.active)await vscode.commands.executeCommand('markdown.showPreviewToSide',this.active.document.uri)}
  register() {
    return vscode.window.registerCustomEditorProvider(NoteViews.type,this,{webviewOptions:{retainContextWhenHidden:true},supportsMultipleEditorsPerDocument:true});
  }
}
module.exports={NoteViews};
