// Figures inside VS Code's own Markdown Editor (experimental in VS Code). That
// editor shows each code block of a known language in a frame, and asks the
// extension for the page in it. VS Code looks for this under the name
// markdownCodeBlockEditors.apiV2. Older versions of VS Code never ask.
'use strict';
const vscode=require('vscode');
const {figureChange}=require('../lib/dist/orbfin-editor.cjs');
const {figures,readPicture,keepPicture,saveFigure,replace,tell}=require('./note.cjs');
const {t,japanese}=require('./words.cjs');

// VS Code draws Mermaid itself, and two editors for one language would leave
// both out. So package.json names mermaid only as the start of a language,
// which VS Code uses when nothing else answers to the exact name.
const builtIn=()=>!!vscode.extensions.getExtension('vscode.mermaid-markdown-features');

class BlockEditors {
  /** The name of VS Code's own Markdown Editor. */
  static host='vscode.markdown.editor';
  constructor(extension,panel) {
    Object.assign(this,{extension,panel,pages:new Map(),changed:new vscode.EventEmitter()});
    const provider={resolve:r=>this.resolve(r),createHostTransport:line=>this.connect(line),onDidChange:this.changed.event};
    this.api={apiV2:{getProvider:id=>id==='orbfin'||id==='mermaid'?provider:undefined}};
  }
  dispose(){this.changed.dispose()}
  /** The pages again, in the language of now. */
  relabel(){this.changed.fire()}
  resolve({documentUri,language}) {
    const name=language.trim().split(/\s/)[0];
    if(name!=='orbfin'&&name!=='mermaid')return;
    // Frames with one key are used in turn for the figures of one note.
    const lang=japanese()?'ja':'en',runtimeKey=[...this.pages].find(([,p])=>p.uri.toString()===documentUri.toString()&&p.name===name&&p.lang===lang)?.[0]??'orbfin-'+(this.pages.size+1);
    this.pages.set(runtimeKey,{uri:documentUri,name,lang});
    const html='<!DOCTYPE html><html lang="'+lang+'" data-language="'+name+'"><head><meta charset="utf-8">'+
      ['dist/orbfin-editor.css','block.css'].map(f=>'<link rel="stylesheet" href="'+f+'">').join('')+'</head><body><main></main>'+
      ['dist/orbfin-editor.js','block.js'].map(f=>'<script src="'+f+'"></script>').join('')+'</body></html>';
    return {content:{html,baseUri:vscode.Uri.joinPath(this.extension,'lib')},runtimeKey,contentType:'text',initialHeight:240,presentation:{resizable:true,fullWidth:true,fullView:true}};
  }
  /** Messages between one frame and this extension. */
  connect(line) {
    const page=this.pages.get(line.runtimeKey);
    if(!page)throw Error('Unknown page: '+line.runtimeKey);
    return line.onDidReceiveMessage(m=>this.receive(page.uri,m,line).catch(e=>console.error(e)));
  }
  async receive(uri,m,line) {
    const reply=value=>line.sendMessage({type:'reply',id:m.id,value});
    if(m.type==='say')return tell(m);
    if(m.type==='picture')return reply(readPicture(uri,m.name));
    if(m.type==='save')return reply(await keepPicture(uri,m));
    if(m.type==='export')return saveFigure(uri,m);
    if(m.type==='turn')return this.turn(uri,m);
  }
  // The frame can write inside its block only. After it has written a figure of
  // the other language there, the name of the block changes here.
  async turn(uri,{from,language,source}) {
    const document=await vscode.workspace.openTextDocument(uri),find=()=>figures(document).find(f=>f.language===from&&f.source===source);
    if(!find())await new Promise(done=>{
      const end=()=>{clearTimeout(timer);stop.dispose();done()},timer=setTimeout(end,3000);
      const stop=vscode.workspace.onDidChangeTextDocument(e=>{if(e.document===document&&find())end()});
    });
    const f=find();
    if(!f||!await replace(document,figureChange(document.getText(),f,source,language)))return void vscode.window.showWarningMessage(t('The note could not be changed.'));
    // VS Code shows this one itself, without our tools. They open beside it.
    if(language==='mermaid'&&builtIn())await this.panel.open(document,f.start);
  }
}
module.exports={BlockEditors,builtIn};
