// The editor for one figure, beside the text. The note is the only copy: every
// edit in the panel becomes an edit of the text, and the other way round.
'use strict';
const path=require('node:path');
const vscode=require('vscode');
const {figureChange}=require('../lib/dist/orbfin-editor.cjs');
const {isNote,figures,folderOf,readPicture,savePicture,replace,insertAt}=require('./note.cjs');
const {t}=vscode.l10n;

class FigurePanel {
  constructor(extension) {
    this.extension=extension;this.view=null;this.at=null;this.work=Promise.resolve();
    this.stops=[
      vscode.workspace.onDidChangeTextDocument(e=>this.follow(e)),
      vscode.window.onDidChangeTextEditorSelection(e=>this.select(e)),
      vscode.workspace.onDidCloseTextDocument(d=>{if(this.at&&d.isUntitled&&d.uri.toString()===this.at.uri.toString())this.view?.dispose()})
    ];
  }
  dispose(){this.view?.dispose();for(const s of this.stops)s.dispose()}
  figure(document){return figures(document).find(f=>f.start===this.at.start)}
  async open(document,start) {
    this.at={uri:document.uri,start};
    if(!this.figure(document))return;
    if(!this.view)this.create();
    else this.view.reveal(undefined,true);
    this.view.title=t('Figure: {0}',path.posix.basename(document.uri.path));
    this.show(document,true);
  }
  create() {
    const {Uri}=vscode,files=Uri.joinPath(this.extension,'lib');
    const view=this.view=vscode.window.createWebviewPanel('orbfin.figure','Orbfin',{viewColumn:vscode.ViewColumn.Beside,preserveFocus:false},{enableScripts:true,retainContextWhenHidden:true,localResourceRoots:[files]});
    view.iconPath=Uri.joinPath(this.extension,'media','icon.png');
    const url=name=>view.webview.asWebviewUri(Uri.joinPath(files,name)),source=view.webview.cspSource;
    // Mermaid and the editor place their styles in the page.
    view.webview.html='<!DOCTYPE html><html lang="'+(/^ja\b/i.test(vscode.env.language)?'ja':'en')+'"><head><meta charset="utf-8">'+
      '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src '+source+'; style-src '+source+' \'unsafe-inline\'; img-src '+source+' data: blob:; font-src '+source+' data:">'+
      ['dist/orbfin-editor.css','panel.css'].map(f=>'<link rel="stylesheet" href="'+url(f)+'">').join('')+'</head><body><main></main><p id="hint"></p>'+
      ['mermaid.min.js','dist/orbfin-editor.js','panel.js'].map(f=>'<script src="'+url(f)+'"></script>').join('')+'</body></html>';
    this.ready=new Promise(done=>{this.loaded=done});
    view.webview.onDidReceiveMessage(m=>{this.work=this.work.then(()=>this.receive(m)).catch(e=>console.error(e))});
    view.onDidDispose(()=>{this.view=null;this.at=null});
  }
  async post(message){await this.ready;await this.view?.webview.postMessage(message)}
  // fresh starts a new figure. Otherwise the panel keeps its selection.
  show(document,fresh=false) {
    const f=this.figure(document);
    if(!f)return this.gone();
    this.source=f.source;this.language=f.language;
    this.post({type:'show',fresh,key:document.uri.toString()+'#'+f.start,language:f.language,source:f.source,whole:document.languageId==='orbfin',
      hint:t('Drag to move, press + to connect, double-click to change words. Right-click for annotations and pictures.')});
  }
  gone(){this.source=null;this.post({type:'gone',text:t('This figure is no longer in the note.')})}

  // ---- From the text ----
  follow({document,contentChanges}) {
    if(!this.at||!contentChanges.length||document.uri.toString()!==this.at.uri.toString())return;
    for(const c of contentChanges){
      const end=c.rangeOffset+c.rangeLength;
      // Text at the very start pushes the figure down, unless it is the figure
      // coming back through undo.
      if(document.languageId!=='orbfin'&&(end<this.at.start||end===this.at.start&&this.source!==null))this.at.start+=c.text.length-c.rangeLength;
    }
    const f=this.figure(document);
    if(!f)this.gone();
    else if(f.source!==this.source||f.language!==this.language)this.show(document);
  }
  // The panel shows the figure that holds the cursor.
  select({textEditor:{document},selections:[s],kind}) {
    // An edit above the cursor moves it too, without a hand on it.
    if(kind!==vscode.TextEditorSelectionChangeKind.Mouse&&kind!==vscode.TextEditorSelectionChangeKind.Keyboard)return;
    if(!this.at||!this.view?.visible||!isNote(document)||document.uri.toString()!==this.at.uri.toString())return;
    const at=document.offsetAt(s.active),f=figures(document).find(f=>f.start<=at&&at<=f.end);
    if(f&&f.start!==this.at.start){this.at.start=f.start;this.show(document,true)}
  }

  // ---- From the panel ----
  async receive(m) {
    if(m.type==='ready')return this.loaded();
    if(m.type==='say')return void vscode.window.setStatusBarMessage(m.text,8000);
    if(!this.at)return;
    const {uri}=this.at;
    if(m.type==='picture')return this.post({type:'reply',id:m.id,value:readPicture(uri,m.name)});
    if(m.type==='save')return this.post({type:'reply',id:m.id,value:await this.keep(uri,m)});
    const document=await vscode.workspace.openTextDocument(uri),f=this.figure(document);
    if(!f)return this.gone();
    if(m.type==='reveal'){
      const open=vscode.window.visibleTextEditors.find(e=>e.document===document),from=document.positionAt(f.from),to=document.positionAt(f.to);
      const editor=await vscode.window.showTextDocument(document,{viewColumn:open?.viewColumn??vscode.ViewColumn.One,selection:new vscode.Range(from,from)});
      return editor.revealRange(new vscode.Range(from,to),vscode.TextEditorRevealType.InCenterIfOutsideViewport);
    }
    if(m.type==='remove'){
      const text=document.getText(),rest=text.slice(f.end).match(/^\r?\n(\r?\n)?/)?.[0].length??0;
      if(await replace(document,{from:f.start,to:f.end+rest,insert:''}))this.view?.dispose();
      return;
    }
    if(m.type==='insert'){
      const start=await insertAt(document,f.end,{language:m.language,source:m.source});
      return start===null?this.refused():this.open(document,start);
    }
    if(m.type==='change'){
      // The text has moved on since the panel drew it. The text wins.
      if(f.source!==m.base||document.languageId==='orbfin'&&m.language!==f.language)return this.show(document);
      this.source=m.source.replace(/\n$/,'');this.language=m.language;
      if(!await replace(document,figureChange(document.getText(),f,m.source,m.language))){this.show(document);this.refused()}
    }
  }
  refused(){void vscode.window.showWarningMessage(t('The note could not be changed.'))}
  async keep(uri,m) {
    if(!folderOf(uri)){
      const save=t('Save'),document=await vscode.workspace.openTextDocument(uri);
      // Not awaited: the panel goes on without the picture.
      vscode.window.showInformationMessage(t('Save the note first. Pictures are kept beside it.'),save).then(a=>a===save&&document.save());
      return null;
    }
    const type=m.url.match(/^data:image\/(png|jpeg|webp);base64,/)?.[1];
    if(!type)return null;
    const stem=path.parse(m.name||'').name||'picture';
    return savePicture(uri,stem+'.'+(type==='jpeg'?'jpg':type),Buffer.from(m.url.slice(m.url.indexOf(',')+1),'base64'));
  }
}
module.exports={FigurePanel};
