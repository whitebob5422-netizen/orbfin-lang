// The VS Code extension without VS Code: a small stand-in for its API, and the
// real panel page in a browser. Edits must reach the note, and only the note.
'use strict';
const proved=require('./proof.cjs');
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),Module=require('node:module');
const {execFileSync}=require('node:child_process');
const {install,noteModules}=require('./mermaid-versions.cjs');
const dir=path.join(__dirname,'../integrations/vscode'),read=f=>fs.readFileSync(path.join(dir,f),'utf8');
execFileSync(process.execPath,[path.join(dir,'build.cjs')],{env:{...process.env,NOTE_MODULES:noteModules(),MERMAID_FILE:install('13.0.0').file}});

// ---- The stand-in ----
class Uri {static parse(s){const u=documents.find(d=>d.uri.toString()===s)?.uri;if(!u)throw Error(s);return u}
  constructor(scheme,p){this.scheme=scheme;this.path=p;this.fsPath=p}
  static file(p){return new Uri('file',p)}
  static joinPath(u,...p){return new Uri(u.scheme,path.posix.join(u.path,...p))}
  toString(){return this.scheme+'://'+this.path}
}
class Position{constructor(line,character){Object.assign(this,{line,character})}}
class Range{constructor(a,b,c,d){if(typeof a==='number'){this.start={line:a,character:b};this.end={line:c,character:d}}else{this.start=a;this.end=b}}}
class EventEmitter{constructor(){this.all=[];this.event=f=>{this.all.push(f);return {dispose(){}}}}fire(e){this.all.forEach(f=>f(e))}}
const changed=new EventEmitter(),selected=new EventEmitter(),closed=new EventEmitter(),saving=new EventEmitter(),configured=new EventEmitter(),commands={},documents=[],settings={codeLens:true,language:'auto'};
let editor=null,view=null,answer=null,lens=null,provider=null;const opened=[];
class Document {
  constructor(uri,text,languageId='markdown'){Object.assign(this,{uri,text,languageId,version:1,isUntitled:uri.scheme==='untitled'});documents.push(this)}
  getText(r){return r?this.text.slice(this.offsetAt(r.start),this.offsetAt(r.end)):this.text}
  get eol(){return this.text.includes('\r\n')?2:1}
  get rows(){return this.text.split(/\r?\n/)}
  get lineCount(){return this.rows.length}
  lineAt(i){return {text:this.rows[i]}}
  // As in VS Code, there is no place inside a line end.
  positionAt(at){const before=this.text.slice(0,at).split('\n'),line=before.length-1;return {line,character:Math.min(before.at(-1).length,this.rows[line].length)}}
  offsetAt({line,character}){let at=0;for(let i=0;i<line;i++)at=this.text.indexOf('\n',at)+1;return at+character}
  edit(from,to,insert){this.version++;this.text=this.text.slice(0,from)+insert+this.text.slice(to);changed.fire({document:this,contentChanges:[{rangeOffset:from,rangeLength:to-from,text:insert}]})}
}
const vscode={Uri,Range,Position,EventEmitter,ViewColumn:{One:1,Beside:-2},EndOfLine:{LF:1,CRLF:2},QuickPickItemKind:{Separator:-1},TextEditorSelectionChangeKind:{Keyboard:1,Mouse:2},TextEditorRevealType:{},
  CodeLens:class{constructor(range,command){Object.assign(this,{range,command})}},
  WorkspaceEdit:class{all=[];replace(uri,range,text){this.uri=uri;this.all.push({range,text})}},
  env:{language:'en',openExternal:async u=>opened.push(u),clipboard:{writeText:async()=>{},readText:async()=>''}},
  commands:{executeCommand:async(...a)=>{opened.push(a)},registerCommand:(n,f)=>{commands[n]=f;return {dispose(){}}}},
  languages:{registerCodeLensProvider:(_,p)=>{lens=p;return {dispose(){}}}},
  workspace:{textDocuments:documents,getWorkspaceFolder:()=>undefined,getConfiguration:()=>({get:k=>settings[k]}),onDidChangeTextDocument:changed.event,onDidCloseTextDocument:closed.event,onDidChangeConfiguration:configured.event,
    openTextDocument:async u=>documents.find(d=>d.uri.toString()===u.toString()),
    applyEdit:async e=>{const d=documents.find(d=>d.uri.toString()===e.uri.toString());for(const {range,text} of e.all.reverse())d.edit(d.offsetAt(range.start),d.offsetAt(range.end),text);return true},
    onWillSaveTextDocument:saving.event,
    fs:{stat:async u=>fs.statSync(u.fsPath),copy:async(a,b)=>{fs.mkdirSync(path.dirname(b.fsPath),{recursive:true});fs.copyFileSync(a.fsPath,b.fsPath)},writeFile:async(u,b)=>{fs.mkdirSync(path.dirname(u.fsPath),{recursive:true});fs.writeFileSync(u.fsPath,b)}}},
  extensions:{all:[],getExtension:id=>vscode.extensions.all.find(e=>e.id===id)},
  window:{tabGroups:{activeTabGroup:{}},registerCustomEditorProvider:(_,p)=>{provider=p;return {dispose(){}}},get activeTextEditor(){return editor},get visibleTextEditors(){return editor?[editor]:[]},onDidChangeTextEditorSelection:selected.event,setStatusBarMessage(){},
    showInformationMessage:async()=>undefined,showWarningMessage:async()=>undefined,showQuickPick:async items=>items.find(answer),showOpenDialog:async()=>[answer],showTextDocument:async()=>editor,
    createWebviewPanel:()=>{
      const got=new EventEmitter(),ended=new EventEmitter();
      return view={visible:true,reveal(){},dispose(){ended.fire();view=null},onDidDispose:ended.event,got,
        webview:{cspSource:'http://orbfin.test',asWebviewUri:u=>'http://orbfin.test/'+path.relative(path.join(dir,'lib'),u.fsPath),onDidReceiveMessage:got.event,postMessage:async m=>view.page?.evaluate(m=>window.postMessage(m,'*'),m)}};
    }}
};
const load=Module._load,pack=JSON.parse(read('package.json'));
Module._load=(name,...rest)=>name==='vscode'?vscode:load(name,...rest);

(async()=>{
  // ---- Words ----
  const keys=[...JSON.stringify(pack).matchAll(/"%([\w.]+)%"/g)].map(m=>m[1]);
  for(const f of ['package.nls.json','package.nls.ja.json'])assert.deepEqual(Object.keys(JSON.parse(read(f))).sort(),[...new Set(keys)].sort(),f);
  const words=['extension.cjs','src/panel.cjs','src/note.cjs','src/view.cjs','src/block.cjs'].flatMap(f=>[...read(f).matchAll(/\bt\('((?:[^'\\]|\\.)*)'/g)].map(m=>m[1]));
  assert.deepEqual(Object.keys(JSON.parse(read('l10n/bundle.l10n.ja.json'))).sort(),[...new Set(words)].sort());

  // Every figure has a place in the tree of the menu, and stays out of the palette.
  const {samples}=require('../dist/orbfin-editor.cjs'),kinds=samples.filter(s=>s.id!=='zenuml'),{menus,submenus}=pack.contributes;
  for(const s of kinds){
    assert.ok(menus['orbfin.menu.'+s.group].some(m=>m.command==='orbfin.insert.'+s.id),s.id);
    assert.ok(menus.commandPalette.some(m=>m.command==='orbfin.insert.'+s.id&&m.when==='false'),s.id);
    for(const [f,l] of [['package.nls.json','en'],['package.nls.ja.json','ja']])assert.equal(JSON.parse(read(f))['insert.'+s.id],s.title[l]);
  }
  assert.equal(submenus.slice(1).flatMap(m=>menus[m.id]).length,kinds.length);
  assert.equal(submenus.slice(1).every(m=>menus['orbfin.menu'].some(i=>i.submenu===m.id)),true);

  proved('VSCODE-04');

  // The insert menu of VS Code's own Markdown Editor offers the same figures.
  // A second provider for exactly mermaid would turn off that of VS Code.
  const blocks=pack.contributes['markdown.codeBlockEditorProviders'],shapes=samples.filter(s=>s.language==='orbfin');
  assert.deepEqual(blocks.map(b=>b.selector),[{language:'orbfin'},{languagePrefix:'mermaid'}]);
  assert.deepEqual(blocks[0].insertActions.slice(1).map(a=>a.content),shapes.map(s=>'%block.'+s.id+'.source%'));
  for(const s of shapes){assert.equal(JSON.parse(read('package.nls.json'))['block.'+s.id+'.source'],s.en??s.source);assert.equal(JSON.parse(read('package.nls.ja.json'))['block.'+s.id+'.source'],s.source)}

  const folder=fs.mkdtempSync(path.join(os.tmpdir(),'orbfin-'));
  fs.mkdirSync(path.join(folder,'pics'));fs.copyFileSync(path.join(dir,'sample/camera.jpg'),path.join(folder,'pics/my cam.jpg'));
  const start='# Note\r\n\r\n```mermaid\r\nflowchart LR\r\n  a[One] --> b[Two]\r\n```\r\n\r\n![Camera](pics/my%20cam.jpg)\r\n\r\n```js\r\n![no](a.png)\r\n```\r\n';
  const note=new Document(Uri.file(path.join(folder,'note.md')),start);
  editor={document:note,selection:{active:{line:0,character:0}}};
  const {extendMarkdownIt,markdownCodeBlockEditors}=require(path.join(dir,'extension.cjs')).activate({subscriptions:[],extensionUri:Uri.file(dir)});
  assert.equal(typeof extendMarkdownIt,'function');
  const links=lens.provideCodeLenses(note).map(l=>[l.command.command,l.range.start.line]);
  assert.deepEqual(links,[['orbfin.editFigure',2],['orbfin.annotatePicture',7]]);
  proved('VSCODE-01');
  // The setting wins over the language of VS Code, in both directions.
  const title=()=>lens.provideCodeLenses(note)[0].command.title;
  for(const [setting,language,want] of [['auto','en','Edit with the mouse'],['auto','ja','マウスで編集'],['ja','en','マウスで編集'],['en','ja','Edit with the mouse']]){
    settings.language=setting;vscode.env.language=language;assert.equal(title(),'$(edit) '+want);
  }
  settings.language='auto';vscode.env.language='en';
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

    proved('VSCODE-02');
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

    proved('VSCODE-03');
    // Insert from the list, at the cursor.
    answer=i=>i.sample?.id==='pie';editor.selection={active:note.positionAt(note.text.length)};
    await commands['orbfin.insertFigure']();await shows('Scratch');assert.match(note.text,/```\r\n\r\n```mermaid\r\npie showData[^`]+\r\n```\r\n$/);windows();
    // A removed figure leaves an empty panel, and undo in the text brings it back.
    const whole=note.text,cut=whole.lastIndexOf('```mermaid');
    note.edit(cut,whole.length,'');await page.locator('#hint',{hasText:'no longer'}).waitFor();
    note.edit(cut,cut,whole.slice(cut));await shows('Scratch');
    // An empty block offers every kind, and the chosen one can be edited at once.
    const offer=page.locator('.orbfin-offer'),kind=name=>offer.locator('button',{hasText:name}).first();
    for(const [eol,gap] of [['\n',''],['\n','\n\n'],['\r\n','\r\n\r\n']]){
      const text=['# Empty','','```mermaid',gap+'```','','End',''].join(eol),empty=new Document(Uri.file(path.join(folder,'empty'+documents.length+'.md')),text);
      const waits=async(test,what)=>{for(let i=0;i<100;i++){if(test())return;await page.waitForTimeout(50)}assert.fail(what+'\n'+JSON.stringify(empty.text))};
      await commands['orbfin.editFigure'](empty.uri,text.indexOf('```'));await offer.waitFor();
      assert.equal(await page.locator('.orbfin-trouble').isVisible(),false);
      assert.equal(await offer.locator('section button').count(),kinds.length+1,'every kind, and a picture');
      await kind('Flowchart').click();await waits(()=>/^# Empty\r?\n\r?\n```mermaid\r?\nflowchart [^`]+[^`\s]\r?\n```\r?\n\r?\nEnd\r?\n$/.test(empty.text),'the figure did not arrive');
      if(eol==='\r\n')assert.doesNotMatch(empty.text,/[^\r]\n/);
      await page.locator('.orbfin-stage .node').first().waitFor();await drag();await waits(()=>/%% orbfin \S+ move=/.test(empty.text),'no drag');
      await page.keyboard.press('Control+z');await waits(()=>!/move=/.test(empty.text),'no undo');
      await page.keyboard.press('Control+z');await offer.waitFor();await waits(()=>/```mermaid\r?\n\s*```\r?\n\r?\nEnd/.test(empty.text),'no undo to the empty block');
      // Right-click works as well. An Orbfin figure renames the block.
      await offer.locator('h3').click({button:'right'});await page.locator('.orbfin-menu button',{hasText:'Shapes and sketches'}).click();
      await page.locator('.orbfin-menu button',{hasText:'Forces'}).click();await waits(()=>/^# Empty\r?\n\r?\n```orbfin\r?\n[^`]+```\r?\n\r?\nEnd\r?\n$/.test(empty.text),'the sketch did not arrive');
      await page.locator('.orbfin-stage [data-node]').first().waitFor();
      await page.keyboard.press('Control+z');await offer.waitFor();await waits(()=>/```mermaid\r?\n\s*```/.test(empty.text),'no undo to Mermaid');
      await page.locator('.orbfin-editor').press('Control+Shift+z');await waits(()=>/```orbfin/.test(empty.text),'no redo');
      // Another figure goes below this one, and the panel moves on to it.
      await page.locator('.orbfin-stage [data-node]').first().waitFor();await page.locator('.orbfin-editor').click({button:'right',position:{x:4,y:500}});
      await page.locator('.orbfin-menu button',{hasText:'Insert another figure below'}).click();await page.locator('.orbfin-menu button',{hasText:'Numbers'}).click();
      await page.locator('.orbfin-menu button',{hasText:'Pie chart'}).click();await shows('Scratch');assert.match(empty.text,/```orbfin[^`]+```\r?\n\r?\n```mermaid\r?\npie[^`]+```\r?\n\r?\nEnd/);
      // The menu of the text fills an empty block at the cursor.
      empty.edit(0,empty.text.length,text);editor={document:empty,selection:{active:empty.positionAt(text.indexOf('```mermaid')+4)}};
      await commands['orbfin.insert.mindmap']();await page.locator('.orbfin-stage .mindmap-node, .orbfin-stage .node').first().waitFor();
      assert.match(empty.text,/^# Empty\r?\n\r?\n```mermaid\r?\nmindmap[^`]+```\r?\n\r?\nEnd\r?\n$/);
    }
    proved('VSCODE-05');
    // Ctrl+V goes into the figure: to the selected part of a diagram, onto the page of a sketch, and below a diagram without a selection.
    const paste=()=>page.evaluate(b64=>{const d=new DataTransfer();d.items.add(new File([Uint8Array.from(atob(b64),c=>c.charCodeAt(0))],'image.png',{type:'image/png'}));document.activeElement.dispatchEvent(new ClipboardEvent('paste',{clipboardData:d,bubbles:true,cancelable:true}))},fs.readFileSync(path.join(dir,'media/icon.png')).toString('base64'));
    for(const [name,language,source,spot,want] of [
      ['part','mermaid','flowchart LR\r\n  a[One] --> b[Two]','.node',/^```mermaid\r\n[^`]*%% orbfin \w+: image src="images\/image[^"]*" shows a [^`]*```\r\n$/],
      ['beside','mermaid','flowchart LR\r\n  a[One] --> b[Two]',null,/^```mermaid\r\n[^`]*```\r\n\r\n```orbfin\r\n[^`]*image src="images\/image[^`]*```\r\n$/],
      ['sketch','orbfin','slide size=[600,300]\r\na: box "One" at=[300,150] size=[140,70]',null,/^```orbfin\r\n[^`]*a: box[^`]*image src="images\/image[^`]*```\r\n$/]]){
      const own=new Document(Uri.file(path.join(folder,'paste-'+name+'.md')),'```'+language+'\r\n'+source+'\r\n```\r\n');
      await commands['orbfin.editFigure'](own.uri,0);await shows('One');
      if(spot)await page.locator('.orbfin-stage '+spot).first().click();else await page.locator('.orbfin-editor').focus();
      await paste();for(let i=0;i<100&&!want.test(own.text);i++)await page.waitForTimeout(50);
      assert.match(own.text,want,name);await page.locator('.orbfin-stage image').first().waitFor({state:'attached'});
    }
    proved('VSCODE-15');
    // A figure becomes a picture file where the person chooses, with a link to it for the note.
    const target=path.join(folder,'my pics','フロー.svg'),told=[];let asked=null,copied='';
    const {showInformationMessage}=vscode.window,{writeText}=vscode.env.clipboard;
    vscode.window.showSaveDialog=async o=>{asked=o;return Uri.file(target)};
    vscode.window.showInformationMessage=async(...a)=>{told.push(a);return a[1]};vscode.env.clipboard.writeText=async s=>{copied=s};
    const own=new Document(Uri.file(path.join(folder,'export.md')),'```mermaid\nflowchart LR\n  a[One] --> b[Two]\n%% orbfin n: note "Look" labels b\n```\n');
    await commands['orbfin.editFigure'](own.uri,0);await shows('Look');const unchanged=own.text;
    await page.locator('.orbfin-bar').getByRole('button',{name:'Save as a picture'}).click();await page.locator('.orbfin-menu').getByRole('menuitem',{name:'SVG'}).click();
    for(let i=0;i<100&&!copied;i++)await page.waitForTimeout(50);
    assert.equal(asked.defaultUri.fsPath,path.join(folder,'export-flowchart.svg'));assert.match(fs.readFileSync(target,'utf8'),/^<svg[\s\S]*Look[\s\S]*<\/svg>$/);
    assert.deepEqual(told,[['Saved フロー.svg.','Copy Markdown']]);assert.equal(copied,'![Flowchart](my%20pics/%E3%83%95%E3%83%AD%E3%83%BC.svg)');assert.equal(own.text,unchanged);
    Object.assign(vscode.window,{showInformationMessage});vscode.env.clipboard.writeText=writeText;
    proved('VSCODE-18');
    // The figure of an .orbfin file is the whole file.
    const file=new Document(Uri.file(path.join(folder,'a.orbfin')),'a: box "Alone" at=[100,100]\n','orbfin');
    await commands['orbfin.editFigure'](file.uri,0);await shows('Alone');
    assert.equal(await page.locator('.orbfin-bar button[title="Delete figure"]').count(),0);
    const bare=new Document(Uri.file(path.join(folder,'b.orbfin')),'','orbfin');
    await commands['orbfin.editFigure'](bare.uri,0);await offer.waitFor();assert.equal(await kind('Flowchart').count(),0);
    await kind('Forces').click();for(let i=0;i<100&&!bare.text;i++)await page.waitForTimeout(50);assert.doesNotMatch(bare.text,/```/);assert.ok(bare.text);
    proved('VSCODE-06');
    // The panel turns to another language with the figure it shows.
    await commands['orbfin.editFigure'](file.uri,0);await shows('Alone');
    settings.language='ja';configured.fire({affectsConfiguration:k=>'orbfin.language'.startsWith(k)});
    await page.goto('http://orbfin.test/panel');await shows('Alone');assert.match(await page.locator('#hint').textContent(),/^引くと移動/);
    assert.equal(view.title,'図: a.orbfin');assert.deepEqual(opened.splice(0),[['markdown.preview.refresh']]);settings.language='auto';
    proved('VSCODE-07');
    await noteEditor(browser,folder);
    await preview(browser,extendMarkdownIt,folder);
    await blockEditor(browser,markdownCodeBlockEditors.apiV2,folder);
    assert.deepEqual(problems,[]);
  }finally{await browser.close();fs.rmSync(folder,{recursive:true,force:true})}
  console.log('VS Code extension passed: note editor, preview, blocks of the Markdown Editor, links, panel, undo, pictures, insertion, empty blocks, Windows line ends and '+words.length+' phrases.');
})().catch(e=>{console.error(e);process.exitCode=1});

// The Orbfin editor for a whole note, with the text document on the other side.
async function noteEditor(browser,folder) {
  const start='# One\r\n\r\ntext\r\n',doc=new Document(Uri.file(path.join(folder,'whole.md')),start),page=await (await browser.newContext({viewport:{width:900,height:800}})).newPage(),got=new EventEmitter(),problems=[];
  page.setDefaultTimeout(5000);page.on('pageerror',e=>problems.push(e.message));
  await page.exposeFunction('toHost',m=>got.fire(m));
  await page.addInitScript(()=>{window.acquireVsCodeApi=()=>({postMessage:m=>window.toHost(m),getState(){},setState(){}})});
  const webview={cspSource:'http://orbfin.test',asWebviewUri:u=>'http://orbfin.test/'+(u.fsPath.startsWith(dir)?path.relative(path.join(dir,'lib'),u.fsPath):'files'),onDidReceiveMessage:got.event,postMessage:m=>page.evaluate(m=>window.postMessage(m,'*'),m)};
  provider.resolveCustomTextEditor(doc,{active:true,webview,onDidDispose(){},onDidChangeViewState(){}});
  await page.route('http://orbfin.test/**',r=>{
    const p=decodeURIComponent(new URL(r.request().url()).pathname);
    return p==='/'?r.fulfill({contentType:'text/html',body:webview.html}):r.fulfill({path:p.startsWith('/files/')?path.join(folder,p.slice(7)):path.join(dir,'lib',p)});
  });
  await page.goto('http://orbfin.test/');await page.locator('.cm-line',{hasText:'text'}).click();
  const is=async(want,what)=>{for(let i=0;i<80;i++){if(doc.text===want)return;await page.waitForTimeout(50)}assert.equal(doc.text,want,what)};
  await page.keyboard.press('End');await page.keyboard.type(' more');
  // Saving waits for every key.
  const waits=[];saving.fire({document:doc,waitUntil:p=>waits.push(p)});await Promise.all(waits);assert.equal(doc.text,'# One\r\n\r\ntext more\r\n');
  await page.keyboard.press('Enter');await page.keyboard.type('next');await is('# One\r\n\r\ntext more\r\nnext\r\n','Windows line ends');
  // An edit of the text editor arrives, and the cursor stays with its words.
  doc.edit(0,5,'# Another title\r\n');await page.locator('.note-h1',{hasText:'Another title'}).waitFor();
  await page.keyboard.type('!');await is('# Another title\r\n\r\n\r\ntext more\r\nnext!\r\n');
  await page.keyboard.press('Control+z');await page.keyboard.press('Control+z');await page.waitForTimeout(200);assert.match(doc.text,/^# Another title/,'undo keeps the edit from elsewhere');
  proved('VSCODE-08');
  // Pictures of the folder, and links that may not start anything else.
  doc.edit(doc.text.length,doc.text.length,'\r\n![cam](pics/my%20cam.jpg) [run](command:evil) [web](https://example.com)\r\n');
  await page.waitForFunction(()=>document.querySelector('.note-picture img')?.naturalWidth>100);
  await page.locator('.note-link',{hasText:'run'}).click();await page.waitForTimeout(100);assert.deepEqual(opened,[]);proved('VSCODE-13');
  // Pictures of one's own: pasted, dropped and chosen. Each becomes a file beside the note and a figure to annotate.
  const png=path.join(dir,'media/icon.png'),bytes=fs.readFileSync(png),pictures=()=>fs.existsSync(path.join(folder,'images'))?fs.readdirSync(path.join(folder,'images')):[];
  const arrives=async(how,act)=>{
    const old=doc.text,had=pictures();await page.locator('.cm-line',{hasText:'text'}).click();await page.keyboard.press('End');await act();
    const added=()=>doc.text.match(/image src="images\/[^"]+"/g)??[];
    for(let i=0;i<100&&!added().length;i++)await page.waitForTimeout(50);
    assert.equal(added().length,1,how+': no picture in the note\n'+doc.text);
    const fresh=pictures().filter(f=>!had.includes(f));assert.equal(fresh.length,1,how+': no new file');
    assert.ok(fs.readFileSync(path.join(folder,'images',fresh[0])).length>50);assert.ok(doc.text.includes('"images/'+fresh[0]+'"'),how);
    assert.doesNotMatch(doc.text,/data:image/);assert.doesNotMatch(doc.text,/[^\r]\n/,how+': line ends');
    await page.locator('.orbfin-stage image').first().waitFor({state:'attached'});
    doc.edit(0,doc.text.length,old);await page.locator('.orbfin-stage').waitFor({state:'detached'});
  };
  // The clipboard takes pictures only from a secure page.
  const source=await page.context().newPage();await source.route('http://localhost/',r=>r.fulfill({contentType:'text/html',body:'<!doctype html>'}));await source.goto('http://localhost/');
  await page.context().grantPermissions(['clipboard-read','clipboard-write'],{origin:'http://localhost'});await source.bringToFront();
  await source.evaluate(async b64=>navigator.clipboard.write([new ClipboardItem({'image/png':(await fetch('data:image/png;base64,'+b64)).blob()})]),bytes.toString('base64'));
  await source.close();await page.bringToFront();
  await arrives('paste',()=>page.keyboard.press('Control+v'));proved('NOTE-11');
  await arrives('drop',async()=>{
    const spot=await page.locator('.note-h1').first().boundingBox();
    await page.locator('.cm-content').evaluate((e,[b64,x,y])=>{const d=new DataTransfer();d.items.add(new File([Uint8Array.from(atob(b64),c=>c.charCodeAt(0))],'dropped.png',{type:'image/png'}));e.dispatchEvent(new DragEvent('drop',{dataTransfer:d,clientX:x,clientY:y,bubbles:true,cancelable:true}))},[bytes.toString('base64'),spot.x+5,spot.y+5]);
  });proved('NOTE-12');
  await arrives('choose',async()=>{
    await page.locator('.cm-line',{hasText:'text'}).click({button:'right'});await page.locator('.orbfin-menu button',{hasText:'Insert figure'}).click();
    const [chooser]=await Promise.all([page.waitForEvent('filechooser'),page.locator('.orbfin-menu button',{hasText:/picture/i}).last().click()]);await chooser.setFiles(png);
  });proved('NOTE-13','VSCODE-14');
  // Paste in the menu, for the same picture. A browser asks for the clipboard; the page here stands for one that may read it.
  await page.evaluate(b64=>{const blob=new Blob([Uint8Array.from(atob(b64),c=>c.charCodeAt(0))],{type:'image/png'});Object.defineProperty(navigator,'clipboard',{configurable:true,value:{read:async()=>window.board==='picture'?[{types:['image/png'],getType:async()=>blob}]:[]}});window.board='picture'},bytes.toString('base64'));
  const pasteItem=async()=>{await page.locator('.cm-line',{hasText:'text'}).click({button:'right'});await page.locator('.orbfin-menu button',{hasText:/^Paste$/}).click()};
  await arrives('Paste in the menu',pasteItem);
  // Nothing to paste, a picture that cannot be read, or a folder that cannot be written: each says so.
  const told=[],{showWarningMessage,showErrorMessage}=vscode.window,{writeFile}=vscode.workspace.fs,says=async(what,act,want)=>{told.length=0;const old=doc.text;await act();for(let i=0;i<100&&!told.length;i++)await page.waitForTimeout(50);assert.match(told.join('|'),want,what);assert.equal(doc.text,old,what)};
  vscode.window.showWarningMessage=vscode.window.showErrorMessage=async m=>{told.push(m)};
  await page.evaluate(()=>{window.board=''});await says('an empty clipboard',pasteItem,/no text or picture/);proved('NOTE-14');
  const dropFile=(name,type,b64)=>page.locator('.cm-content').evaluate((e,[name,type,b64])=>{const d=new DataTransfer(),b=e.querySelector('.note-h1').getBoundingClientRect();d.items.add(new File([Uint8Array.from(atob(b64),c=>c.charCodeAt(0))],name,{type}));e.dispatchEvent(new DragEvent('drop',{dataTransfer:d,clientX:b.x+5,clientY:b.y+5,bubbles:true,cancelable:true}))},[name,type,b64]);
  await says('an unreadable picture',()=>dropFile('photo.heic','',Buffer.from('not a picture').toString('base64')),/could not be read/);
  for(const [name,type,data] of [['moving.gif','image/gif','R0lGODlhAQABAIAAAP8AAP///yH5BAAAAAAALAAAAAABAAEAAAICRAEAOw=='],['drawn.svg','image/svg+xml',Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="80" height="40"><rect width="80" height="40"/></svg>').toString('base64')]])await arrives(name,()=>dropFile(name,type,data));
  // More than the 13 MB that a figure may read: made smaller, and shown.
  const heavy=await page.evaluate(()=>{const c=document.createElement('canvas');c.width=2400;c.height=2000;const g=c.getContext('2d'),d=g.createImageData(c.width,c.height),v=new Uint32Array(d.data.buffer);let s=1;for(let i=0;i<v.length;i++){s=Math.imul(s,1664525)+1013904223|0;v[i]=s|0xff000000}g.putImageData(d,0,0);return c.toDataURL('image/png').split(',')[1]});
  assert.ok(heavy.length*.75>13e6);await arrives('a heavy picture',()=>dropFile('heavy.png','image/png',heavy));
  for(const f of pictures())assert.ok(fs.statSync(path.join(folder,'images',f)).size<13e6,f);
  proved('NOTE-15');
  vscode.workspace.fs.writeFile=async()=>{throw Error('EPERM')};await says('a folder that cannot be written',()=>dropFile('a.png','image/png',bytes.toString('base64')),/could not be saved.*EPERM/);
  vscode.workspace.fs.writeFile=writeFile;Object.assign(vscode.window,{showWarningMessage,showErrorMessage});proved('VSCODE-17');
  // The commands of the extension reach the note.
  await commands['orbfin.insertFigure']();await page.locator('.orbfin-menu').waitFor();await page.keyboard.press('Escape');
  // Another language: the page starts again with every key typed so far, at the same place.
  await page.locator('.cm-line',{hasText:'text'}).click();await page.keyboard.press('End');await page.keyboard.type(' last');
  const before=webview.html;settings.language='ja';configured.fire({affectsConfiguration:k=>'orbfin.language'.startsWith(k)});
  for(let i=0;i<80&&webview.html===before;i++)await page.waitForTimeout(50);
  assert.match(webview.html,/<html lang="ja">/);assert.match(doc.text,/text.* last\r\n/);const kept=doc.text;
  await page.goto('http://orbfin.test/');await page.locator('.note-h1',{hasText:'Another title'}).waitFor();
  assert.equal(await page.evaluate(()=>document.activeElement.className.includes('cm-content')),false,'the focus stays where it was');
  await page.locator('.cm-content').focus();await page.keyboard.type('!');await is(kept.replace(' last',' last!'),'the place is kept');
  await commands['orbfin.insertFigure']();await page.locator('.orbfin-menu button',{hasText:'つながり'}).waitFor();
  settings.language='auto';
  assert.deepEqual(problems,[]);await page.close();
}
const mermaidOfCode={id:'vscode.mermaid-markdown-features'};
// The Markdown preview, beside an extension that draws every Mermaid block itself.
async function preview(browser,extend,folder) {
  vscode.extensions.all=[mermaidOfCode];
  const rules=[],escapeHtml=s=>s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  const md={core:{ruler:{push:(_,f)=>rules.push(f)}},utils:{escapeHtml},renderer:{render:()=>'',rules:{fence:(t,i)=>'<pre class="other">'+escapeHtml(t[i].content)+'</pre>'},renderAttrs:t=>t.attrs.map(([k,v])=>' '+k+'="'+escapeHtml(v)+'"').join('')},use(f,o){f(this,o);return this}};
  extend(md);
  const fence=content=>({type:'fence',info:'mermaid',content,attrs:[['data-line','3']],attrJoin(k,v){this.attrs.push([k,v])}}),env={currentDocument:Uri.file(path.join(folder,'note.md'))};
  const html=source=>{const tokens=[fence(source)];for(const r of rules)r({tokens});return md.renderer.rules[tokens[0].type](tokens,0,{},env)};
  assert.match(html('flowchart LR\n a-->b\n'),/^<pre class="other">/,'plain diagrams stay with the others');
  // Without any other extension for Mermaid, ours draws all of them.
  vscode.extensions.all=[];assert.match(html('flowchart LR\n a-->b\n'),/orbfin-mermaid/);vscode.extensions.all=[mermaidOfCode];
  const source='flowchart LR\n  a[One] --> b[Two]\n%% orbfin n1: note "<Here>" labels b\n%% orbfin a image="pics/my cam.jpg"\n';
  const page=await browser.newPage(),problems=[];page.on('pageerror',e=>problems.push(e.message));page.on('console',m=>{if(m.type()==='error')problems.push(m.text())});
  await page.route('http://orbfin.test/**',r=>{const p=new URL(r.request().url()).pathname;return p==='/'?r.fulfill({contentType:'text/html',body:'<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src \'none\';img-src data:;style-src \'unsafe-inline\';script-src \'nonce-n1\'"><body class="vscode-light"><script nonce="n1">window.mermaid="theirs"</script><main>'+html(source)+'</main><script nonce="n1" src="/preview.js"></script>'}):r.fulfill({path:path.join(dir,'lib',p)})});
  await page.goto('http://orbfin.test/');await page.locator('.orbfin-mermaid svg').getByText('Here').waitFor({timeout:15000});
  assert.equal(await page.locator('.orbfin-mermaid image').count(),1);assert.equal(await page.locator('.orbfin-problems').count(),0);assert.equal(await page.evaluate(()=>window.mermaid),'theirs');
  // The preview is replaced on every edit. The drawing must be there before the next paint.
  assert.equal(await page.evaluate(html=>{document.querySelector('main').innerHTML=html;return Promise.resolve().then(()=>!!document.querySelector('.orbfin-mermaid svg'))},html(source)),true);
  proved('VSCODE-10');
  // Code: the name of its language, and a button that copies the code alone.
  const block={type:'fence',info:'py',content:'a < 1\n',attrs:[],attrSet(k,v){this.attrs.push([k,v])}};md.renderer.rules.fence([block],0,{},env);
  assert.deepEqual(block.attrs,[['data-orbfin-code','Python'],['data-orbfin-words','["Copy","Copied","Copy code"]']]);
  await page.evaluate(attrs=>{
    Object.defineProperty(navigator,'clipboard',{value:{writeText:async t=>{window.board=t}}});
    const pre=document.createElement('pre'),code=document.createElement('code');for(const [k,v] of attrs)code.setAttribute(k,v);code.textContent='a < 1\n';pre.append(code);document.querySelector('main').append(pre);
  },block.attrs);
  const head=page.locator('.orbfin-code-head');await head.waitFor();assert.match(await head.innerText(),/^Python\s*Copy$/);
  await head.locator('button').click();assert.equal(await page.evaluate(()=>board),'a < 1\n');assert.equal(await head.locator('button').innerText(),'Copied');proved('VSCODE-11');
  // Pictures: the menu names the note and the next block. The commands put the picture between them.
  const uri=Uri.file(path.join(folder,'seen.md')),seen=new Document(uri,'# One\r\n\r\ntext\r\n\r\nlast\r\n');
  await page.evaluate(source=>{document.body.insertAdjacentHTML('afterbegin','<div id="vscode-markdown-preview-data"></div><div class="markdown-body"><h1 data-line="0">One</h1><p data-line="2">text</p><p data-line="4">last</p></div>');document.querySelector('#vscode-markdown-preview-data').dataset.settings=JSON.stringify({source})},uri.toString());
  const asked=async word=>{await page.locator('.markdown-body',{hasText:'One'}).getByText(word,{exact:true}).click({button:'right'});return JSON.parse(await page.evaluate(()=>document.body.dataset.vscodeContext))};
  assert.deepEqual(await asked('text'),{preventDefaultContextMenuItems:true,orbfinNote:uri.toString(),orbfinBefore:4});
  const at=await asked('text'),posted=[],{all}=provider;provider.all=new Set([{uri:uri.toString(),view:{reveal(){}},open:Promise.resolve(),post:async m=>posted.push(m)}]);
  await commands['orbfin.previewPaste'](at);assert.deepEqual(posted.splice(0),[{type:'paste',at:'# One\n\ntext'.length}]);
  // The shortcut knows only the tab. The note stays at its own cursor.
  md.renderer.render([],{}, {currentDocument:uri});vscode.window.tabGroups.activeTabGroup={activeTab:{label:'Preview seen.md'}};
  await commands['orbfin.previewPaste']();assert.deepEqual(posted.splice(0),[{type:'paste',at:undefined}]);
  provider.all=all;vscode.window.tabGroups.activeTabGroup={};
  answer=Uri.file(path.join(dir,'media/icon.png'));await commands['orbfin.previewPicture'](at);
  assert.match(seen.text,/^# One\r\n\r\ntext\r\n\r\n```orbfin\r\n[^`]*image src="[^"]*icon[^"]*\.png"[^`]*```\r\n\r\nlast\r\n$/);
  const keys=pack.contributes.keybindings.find(k=>k.command==='orbfin.previewPaste');assert.equal(keys.key,'ctrl+v');assert.match(keys.when,/markdown\.preview.*!inputFocus/,'the shortcut stays out of text fields');
  proved('VSCODE-16');
  assert.deepEqual(problems,[]);await page.close();
}
// VS Code's own Markdown Editor: the page of one block in a frame, with the
// host side of the package that VS Code uses.
async function blockEditor(browser,api,folder) {
  assert.equal(api.getProvider('other'),undefined);
  const modules=noteModules(),host=require(path.join(modules,'esbuild')).buildSync({stdin:{contents:`
    import {WebEditorHost,WindowMessageTransport} from '@vscode/web-editors';
    import {HubRpcConnection,JsonRpcChannel} from '@vscode/hubrpc';
    window.start=(html,text)=>{
      const frame=document.createElement('iframe'),heard=[];frame.style.cssText='width:800px;height:300px;border:0';document.body.append(frame);
      const d=frame.contentDocument;d.open();
      const connection=new HubRpcConnection(JsonRpcChannel.create(new WindowMessageTransport(window,frame.contentWindow)));
      window.host=new WebEditorHost({connection,initialText:text,contentType:'text',hostTransport:{sendMessage:m=>window.toHost(m),onMessage:f=>{heard.push(f);return {dispose(){}}}}});
      window.fromHost=m=>heard.forEach(f=>f(m));
      host.onDidChangeText(({text})=>window.changed(text));
      host.onDidReportSize(({height})=>{frame.style.height=height+'px'});
      d.write(html);d.close();
    };`,resolveDir:modules,loader:'js'},bundle:true,write:false,format:'iife',nodePaths:[modules],logLevel:'silent'}).outputFiles[0].text;
  const at='```orbfin\n',doc=new Document(Uri.file(path.join(folder,'blocks.md')),'# Blocks\n\n'+at+'a: box "One" at=[100,100]\nphoto: image src="pics/my cam.jpg" at=[300,100] size=[160,120]\n```\n');
  const provider=api.getProvider('orbfin');
  assert.equal(provider.resolve({documentUri:doc.uri,language:'mermaidx'}),undefined);
  const made=provider.resolve({documentUri:doc.uri,language:'orbfin'}),again=provider.resolve({documentUri:doc.uri,language:'orbfin'});
  assert.equal(made.runtimeKey,again.runtimeKey);assert.notEqual(made.runtimeKey,provider.resolve({documentUri:Uri.file('/b.md'),language:'orbfin'}).runtimeKey);
  const page=await browser.newPage({viewport:{width:900,height:900}}),got=new EventEmitter(),problems=[];page.setDefaultTimeout(8000);page.on('pageerror',e=>problems.push(e.message));
  await page.exposeFunction('toHost',m=>got.fire(m));
  // VS Code writes the text of the frame into the block.
  const inner=()=>doc.text.match(/```(?:orbfin|mermaid)\n([^]*?)\n?```/);
  await page.exposeFunction('changed',text=>{const m=inner(),from=m.index+m[0].indexOf('\n')+1;doc.edit(from,from+m[1].length,text)});
  provider.createHostTransport({runtimeKey:made.runtimeKey,onDidReceiveMessage:got.event,sendMessage:m=>page.evaluate(m=>window.fromHost(m),m)});
  await page.route('http://orbfin.test/**',r=>{const p=new URL(r.request().url()).pathname;return p==='/'?r.fulfill({contentType:'text/html',body:'<!doctype html><script>'+host.replace(/<\/script/g,'<\\/script')+'</script>'}):r.fulfill({path:path.join(dir,'lib',p)})});
  await page.goto('http://orbfin.test/');
  await page.evaluate(([html,text])=>start(html,text),[made.content.html.replace('<head>','<head><base href="http://orbfin.test/">'),inner()[1]]);
  const frame=page.frameLocator('iframe'),until=async(f,what)=>{for(let i=0;i<100&&!f();i++)await page.waitForTimeout(50);assert.ok(f(),what+'\n'+doc.text)};
  await frame.locator('.orbfin-stage svg').getByText('One').waitFor();
  await frame.locator('.orbfin-stage image').first().waitFor({state:'attached'});
  // Move a part, and take it back.
  const place=await frame.locator('.orbfin-stage svg').getByText('One').boundingBox(),[x,y]=[place.x+place.width/2,place.y+place.height/2];
  await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x+40,y+30,{steps:5});await page.mouse.up();
  await until(()=>!/"One" at=\[100,100\]/.test(doc.text),'the move did not arrive');assert.match(doc.text,/^# Blocks\n\n```orbfin\na: box "One" at=\[[\d.]+,[\d.]+\]\nphoto[^\n]+\n```\n$/);
  await page.keyboard.press('Control+z');await until(()=>/"One" at=\[100,100\]/.test(doc.text),'no undo');
  // Read only.
  await page.evaluate(()=>host.setReadOnly(true));await frame.locator('.orbfin-bar').waitFor({state:'hidden'});await page.evaluate(()=>host.setReadOnly(false));
  // An empty block takes a figure of Mermaid, and the block gets its name.
  doc.edit(0,doc.text.length,'# Blocks\n\n```orbfin\n\n```\n');await page.evaluate(()=>host.setText(''));
  await frame.locator('.orbfin-offer button',{hasText:'Mind map'}).click();
  await until(()=>/^# Blocks\n\n```mermaid\nmindmap[^`]+\n```\n$/.test(doc.text),'no Mermaid block');
  assert.deepEqual(problems,[]);await page.close();
  // The note is open in that editor, which has no cursor for extensions: choose from a list.
  doc.edit(doc.text.length,doc.text.length,'\n```orbfin\nb: box "Two" at=[100,100]\n```\n');
  vscode.window.tabGroups.activeTabGroup={activeTab:{input:{viewType:'vscode.markdown.editor',uri:doc.uri}}};
  answer=i=>i.description==='Orbfin';await commands['orbfin.editFigure']();assert.equal(view.title,'Figure: blocks.md');proved('VSCODE-12');
  vscode.window.tabGroups.activeTabGroup={};
}
