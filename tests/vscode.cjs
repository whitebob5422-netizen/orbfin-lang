// The VS Code extension without VS Code: a small stand-in for its API, and the
// real panel page in a browser. Edits must reach the note, and only the note.
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),Module=require('node:module');
const {execFileSync}=require('node:child_process');
const {install}=require('./mermaid-versions.cjs');
const dir=path.join(__dirname,'../integrations/vscode'),read=f=>fs.readFileSync(path.join(dir,f),'utf8');
execFileSync(process.execPath,[path.join(dir,'build.cjs')],{env:{...process.env,MERMAID_FILE:install('13.0.0').file}});

// ---- The stand-in ----
class Uri {
  constructor(scheme,p){this.scheme=scheme;this.path=p;this.fsPath=p}
  static file(p){return new Uri('file',p)}
  static joinPath(u,...p){return new Uri(u.scheme,path.posix.join(u.path,...p))}
  toString(){return this.scheme+'://'+this.path}
}
class Range{constructor(a,b,c,d){if(typeof a==='number'){this.start={line:a,character:b};this.end={line:c,character:d}}else{this.start=a;this.end=b}}}
class EventEmitter{constructor(){this.all=[];this.event=f=>{this.all.push(f);return {dispose(){}}}}fire(e){this.all.forEach(f=>f(e))}}
const changed=new EventEmitter(),selected=new EventEmitter(),closed=new EventEmitter(),commands={},documents=[],asked=[];
let editor=null,view=null,answer=null,lens=null;
class Document {
  constructor(uri,text,languageId='markdown'){Object.assign(this,{uri,text,languageId,isUntitled:uri.scheme==='untitled'});documents.push(this)}
  getText(){return this.text}
  get eol(){return this.text.includes('\r\n')?2:1}
  get rows(){return this.text.split(/\r?\n/)}
  get lineCount(){return this.rows.length}
  lineAt(i){return {text:this.rows[i]}}
  // As in VS Code, there is no place inside a line end.
  positionAt(at){const before=this.text.slice(0,at).split('\n'),line=before.length-1;return {line,character:Math.min(before.at(-1).length,this.rows[line].length)}}
  offsetAt({line,character}){let at=0;for(let i=0;i<line;i++)at=this.text.indexOf('\n',at)+1;return at+character}
  edit(from,to,insert){this.text=this.text.slice(0,from)+insert+this.text.slice(to);changed.fire({document:this,contentChanges:[{rangeOffset:from,rangeLength:to-from,text:insert}]})}
}
const vscode={Uri,Range,EventEmitter,ViewColumn:{One:1,Beside:-2},EndOfLine:{LF:1,CRLF:2},QuickPickItemKind:{Separator:-1},TextEditorSelectionChangeKind:{Keyboard:1,Mouse:2},TextEditorRevealType:{},
  CodeLens:class{constructor(range,command){Object.assign(this,{range,command})}},
  WorkspaceEdit:class{replace(uri,range,text){Object.assign(this,{uri,range,text})}},
  env:{language:'en'},l10n:{t:(s,...a)=>{asked.push(s);return s.replace(/\{(\d)\}/g,(_,i)=>a[i])}},
  commands:{registerCommand:(n,f)=>{commands[n]=f;return {dispose(){}}}},
  languages:{registerCodeLensProvider:(_,p)=>{lens=p;return {dispose(){}}}},
  workspace:{textDocuments:documents,getWorkspaceFolder:()=>undefined,getConfiguration:()=>({get:()=>true}),onDidChangeTextDocument:changed.event,onDidCloseTextDocument:closed.event,onDidChangeConfiguration:()=>({dispose(){}}),
    openTextDocument:async u=>documents.find(d=>d.uri.toString()===u.toString()),
    applyEdit:async e=>{const d=documents.find(d=>d.uri.toString()===e.uri.toString());d.edit(d.offsetAt(e.range.start),d.offsetAt(e.range.end),e.text);return true},
    fs:{stat:async u=>fs.statSync(u.fsPath),copy:async(a,b)=>{fs.mkdirSync(path.dirname(b.fsPath),{recursive:true});fs.copyFileSync(a.fsPath,b.fsPath)},writeFile:async(u,b)=>{fs.mkdirSync(path.dirname(u.fsPath),{recursive:true});fs.writeFileSync(u.fsPath,b)}}},
  window:{get activeTextEditor(){return editor},get visibleTextEditors(){return editor?[editor]:[]},onDidChangeTextEditorSelection:selected.event,setStatusBarMessage(){},
    showInformationMessage:async()=>undefined,showWarningMessage:async()=>undefined,showQuickPick:async items=>items.find(answer),showOpenDialog:async()=>[answer],showTextDocument:async()=>editor,
    createWebviewPanel:()=>{
      const got=new EventEmitter(),ended=new EventEmitter();
      return view={visible:true,reveal(){},dispose(){ended.fire();view=null},onDidDispose:ended.event,got,
        webview:{cspSource:'http://orbfin.test',asWebviewUri:u=>'http://orbfin.test/'+path.relative(path.join(dir,'lib'),u.fsPath),onDidReceiveMessage:got.event,postMessage:async m=>view.page?.evaluate(m=>window.postMessage(m,'*'),m)}};
    }}
};
const load=Module._load;
Module._load=(name,...rest)=>name==='vscode'?vscode:load(name,...rest);

(async()=>{
  // ---- Words ----
  const pack=JSON.parse(read('package.json')),keys=[...JSON.stringify(pack).matchAll(/"%([\w.]+)%"/g)].map(m=>m[1]);
  for(const f of ['package.nls.json','package.nls.ja.json'])assert.deepEqual(Object.keys(JSON.parse(read(f))).sort(),[...new Set(keys)].sort(),f);
  const words=['extension.cjs','src/panel.cjs'].flatMap(f=>[...read(f).matchAll(/\bt\('((?:[^'\\]|\\.)*)'/g)].map(m=>m[1]));
  assert.deepEqual(Object.keys(JSON.parse(read('l10n/bundle.l10n.ja.json'))).sort(),[...new Set(words)].sort());

  const folder=fs.mkdtempSync(path.join(os.tmpdir(),'orbfin-'));
  fs.mkdirSync(path.join(folder,'pics'));fs.copyFileSync(path.join(dir,'sample/camera.jpg'),path.join(folder,'pics/my cam.jpg'));
  const start='# Note\r\n\r\n```mermaid\r\nflowchart LR\r\n  a[One] --> b[Two]\r\n```\r\n\r\n![Camera](pics/my%20cam.jpg)\r\n\r\n```js\r\n![no](a.png)\r\n```\r\n';
  const note=new Document(Uri.file(path.join(folder,'note.md')),start);
  editor={document:note,selection:{active:{line:0,character:0}}};
  const {extendMarkdownIt}=require(path.join(dir,'extension.cjs')).activate({subscriptions:[],extensionUri:Uri.file(dir)});
  assert.equal(typeof extendMarkdownIt,'function');
  const links=lens.provideCodeLenses(note).map(l=>[l.command.command,l.range.start.line]);
  assert.deepEqual(links,[['orbfin.editFigure',2],['orbfin.annotatePicture',7]]);
  const windows=()=>assert.doesNotMatch(note.text,/[^\r]\n|\r(?!\n)/,'mixed line ends');

  const {chromium}=require('playwright'),browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined});
  try{
    const page=await browser.newPage({viewport:{width:900,height:800}}),problems=[];
    page.on('console',m=>{if(m.type()==='error')problems.push(m.text())});page.on('pageerror',e=>problems.push(e.message));
    await page.exposeFunction('toHost',m=>view.got.fire(m));
    await page.addInitScript(()=>{window.acquireVsCodeApi=()=>({postMessage:m=>window.toHost(m)})});
    await page.route('http://orbfin.test/**',r=>{
      const p=new URL(r.request().url()).pathname;
      return p==='/panel'?r.fulfill({contentType:'text/html',body:view.webview.html}):r.fulfill({path:path.join(dir,'lib',p)});
    });
    const shows=text=>page.locator('.orbfin-stage',{hasText:text}).waitFor({timeout:15000});
    const until=async(test,what)=>{for(let i=0;i<100;i++){if(test())return;await page.waitForTimeout(50)}assert.fail(what+'\n'+note.text)};

    // A link opens the panel. A drag becomes one line of the note.
    await commands['orbfin.editFigure'](note.uri,start.indexOf('```mermaid'));
    view.page=page;await page.goto('http://orbfin.test/panel');await shows('Two');
    const drag=async()=>{const b=await page.locator('.orbfin-stage .node').nth(1).boundingBox(),x=b.x+b.width/2,y=b.y+b.height/2;await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x+30,y+60,{steps:5});await page.mouse.up()};
    await drag();await until(()=>/\r\n%% orbfin b move=\[[^\]]+\]\r\n```\r\n\r\n!\[Camera\]/.test(note.text),'the drag did not arrive');windows();
    await page.keyboard.press('Control+z');await until(()=>note.text===start,'undo');
    await page.keyboard.press('Control+Shift+z');await until(()=>/b move=/.test(note.text),'redo');windows();
    // Text above and inside the block. The panel follows its figure.
    note.edit(0,0,'New\r\n\r\n');note.edit(note.text.indexOf('b[Two]')+6,note.text.indexOf('b[Two]')+6,' --> c[Three]');await shows('Three');
    await page.locator('.orbfin-editor').press('Control+z');await page.waitForTimeout(200);assert.match(note.text,/Three/,'undo reached into an edit of the text');

    // The picture under the link becomes a figure. A new picture is saved beside the note.
    await commands['orbfin.annotatePicture'](note.uri,note.rows.findIndex(l=>l.startsWith('![Camera')));
    assert.match(note.text,/```orbfin\r\nfigure annotation "Camera"\r\nslide size=\[900,600\]\r\nphoto: image src="pics\/my cam.jpg"[^\r]+\r\n```\r\n\r\n```js/);windows();
    await page.locator('.orbfin-stage image').first().waitFor({state:'attached'});
    const box=await page.locator('.orbfin-stage [data-node=photo]').boundingBox();
    await page.mouse.click(box.x+box.width*.7,box.y+box.height*.5,{button:'right'});await page.locator('.orbfin-menu button').first().click();
    await page.keyboard.type('Here');await page.keyboard.press('Enter');await until(()=>/note "Here" labels photo at=\[(69\.|70)/.test(note.text),'the annotation did not arrive');windows();
    const at=note.offsetAt({line:note.rows.findIndex(l=>/a\[One\]/.test(l)),character:3});
    selected.fire({textEditor:{document:note},selections:[{active:note.positionAt(at)}],kind:2});await shows('Three');
    await page.locator('.orbfin-stage .node').first().click({button:'right'});await page.locator('.orbfin-menu button',{hasText:'Picture'}).first().click();
    const [chooser]=await Promise.all([page.waitForEvent('filechooser'),page.locator('.orbfin-menu button',{hasText:/icture/}).last().click()]);
    await chooser.setFiles(path.join(dir,'media/icon.png'));await until(()=>/%% orbfin a image="images\/icon.png"/.test(note.text),'the picture did not arrive');windows();
    assert.ok(fs.existsSync(path.join(folder,'images/icon.png')));

    // Insert from the list, at the cursor.
    answer=i=>i.sample?.id==='pie';editor.selection={active:note.positionAt(note.text.length)};
    await commands['orbfin.insertFigure']();await shows('Scratch');assert.match(note.text,/```\r\n\r\n```mermaid\r\npie showData[^`]+\r\n```\r\n$/);windows();
    // A removed figure leaves an empty panel, and undo in the text brings it back.
    const whole=note.text,cut=whole.lastIndexOf('```mermaid');
    note.edit(cut,whole.length,'');await page.locator('#hint',{hasText:'no longer'}).waitFor();
    note.edit(cut,cut,whole.slice(cut));await shows('Scratch');
    // The figure of an .orbfin file is the whole file.
    const file=new Document(Uri.file(path.join(folder,'a.orbfin')),'a: box "Alone" at=[100,100]\n','orbfin');
    await commands['orbfin.editFigure'](file.uri,0);await shows('Alone');
    assert.equal(await page.locator('.orbfin-bar button[title="Delete figure"]').count(),0);
    assert.deepEqual(problems,[]);
  }finally{await browser.close();fs.rmSync(folder,{recursive:true,force:true})}
  console.log('VS Code extension passed: links, panel, undo, pictures, insertion, Windows line ends and '+words.length+' phrases.');
})().catch(e=>{console.error(e);process.exitCode=1});
