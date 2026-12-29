// Figures inside a whole note: a CodeMirror 6 page and a rendered page.
'use strict';
const proved=require('./proof.cjs');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {install,known,codeMirror}=require('./mermaid-versions.cjs');
const {camera}=require('../examples/assets.json');
const {chromium}=require('playwright');
const base='http://note.test/',{modules,imports}=codeMirror(base+'m/');
const note='# 手順\n\n最初の段落。\n\n```mermaid\nflowchart LR\n  a[撮影] --> b[検査]\n```\n\n次の段落。\n';
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined}),errors=[];
  const {file}=install(known.at(-1));
  try{
    const page=await browser.newPage({viewport:{width:1000,height:900}});page.setDefaultTimeout(4000);
    page.on('pageerror',e=>errors.push(e.stack));page.on('console',m=>{if(['error','warning'].includes(m.type()))errors.push(m.text())});
    await page.route(base+'**',r=>{
      const p=new URL(r.request().url()).pathname;
      if(p.startsWith('/m/'))return r.fulfill({contentType:'text/javascript',body:fs.readFileSync(path.join(modules,decodeURIComponent(p.slice(3))))});
      return r.fulfill({contentType:'text/html; charset=utf-8',body:`<!doctype html><html lang="ja"><head><script type="importmap">${JSON.stringify({imports})}</script></head><body><main></main></body></html>`});
    });
    await page.goto(base);
    await page.addStyleTag({path:path.join(__dirname,'../dist/orbfin-editor.css')});
    await page.addScriptTag({path:file});await page.addScriptTag({path:path.join(__dirname,'../dist/orbfin-editor.js')});
    await page.evaluate(async([note,camera])=>{
      mermaid.initialize({startOnLoad:false});window.saved=[];window.said=[];
      const [state,view,commands]=await Promise.all(['state','view','commands'].map(n=>import('@codemirror/'+n)));
      window.cm=new view.EditorView({parent:document.querySelector('main'),doc:note,extensions:[commands.history(),view.keymap.of([...commands.defaultKeymap,...commands.historyKeymap]),view.EditorView.lineWrapping,
        OrbfinEditor.codeMirror({state,view,commands},{mermaid,onMessage:t=>said.push(t),pickImage:async()=>new File([await (await fetch(camera.url)).blob()],'a.png',{type:'image/png'}),
          saveImage:async(f,asset)=>{saved.push(f.name);return {name:'images/a.png',asset}},menuItems:()=>[{label:'自分の項目',run:()=>{window.own=true}}]})]});
    },[note,camera]);
    const text=()=>page.evaluate(()=>cm.state.doc.toString()),wait=(what,n)=>page.waitForFunction(([w,n])=>document.querySelectorAll(w).length===n,[what,n]);
    const pick=(...names)=>names.reduce((p,n)=>p.then(()=>page.locator('.orbfin-menu').getByRole('menuitem',{name:n}).last().click()),Promise.resolve());
    await wait('.orbfin-stage svg',1);
    assert.equal(await page.locator('.cm-content').innerText().then(s=>/flowchart/.test(s)),false,'the source is folded');

    // Right-click the text and choose from the tree.
    await page.getByText('次の段落。').click({button:'right'});await pick('図を挿入','計画');
    await page.locator('.orbfin-menu').last().getByRole('menuitem',{name:'ガントチャート'}).hover();
    await page.waitForSelector('.orbfin-preview svg');await pick('ガントチャート');
    await wait('.orbfin-stage svg',2);
    let s=await text();assert.match(s,/次の段落。\n\n```mermaid\ngantt\n[^`]+\n```\n$/);
    assert.equal(s.slice(0,note.length-1),note.slice(0,-1),'the rest of the note is untouched');
    await page.getByText('最初の段落。').click();await page.keyboard.press('Control+z');await wait('.orbfin-stage svg',1);assert.equal(await text(),note);

    proved('FIGURE-20');

    // A picture goes to the host's store, and only its name to the note.
    await page.getByText('次の段落。').click({button:'right'});await pick('図を挿入','自分の画像に注釈を付ける');
    await wait('.orbfin-stage svg',2);s=await text();
    assert.match(s,/image src="images\/a\.png"/);assert.doesNotMatch(s,/data:/);assert.deepEqual(await page.evaluate(()=>saved),['a.png']);
    await page.getByText('最初の段落。').click();await page.keyboard.press('Control+z');await wait('.orbfin-stage svg',1);

    // The host's own items come after ours.
    await page.getByText('次の段落。').click({button:'right'});await pick('自分の項目');assert.equal(await page.evaluate(()=>window.own),true);

    // Work on the figure. The note's history undoes it.
    const at=t=>page.locator('.orbfin-stage').getByText(t).boundingBox().then(b=>[b.x+b.width/2,b.y+b.height/2]);
    let [x,y]=await at('検査');await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x+40,y+70,{steps:5});await page.mouse.up();
    await page.waitForFunction(()=>/%% orbfin b move=\[\d+,\d+\]\n```/.test(cm.state.doc.toString()));
    await page.keyboard.press('Control+z');await page.waitForFunction(n=>cm.state.doc.toString()===n,note);
    // Drawn from the note again, not from the editor's memory.
    await page.waitForTimeout(300);[x,y]=await at('検査');await page.mouse.dblclick(x,y);
    await page.locator('.orbfin-rename').fill('確認');await page.keyboard.press('Enter');
    await page.waitForFunction(()=>/b\[確認\]/.test(cm.state.doc.toString()));

    // Typing around the figure keeps its editor and never breaks the fence.
    await page.evaluate(()=>{window.kept=document.querySelector('.orbfin-editor')});
    await page.keyboard.press('Escape');await page.getByText('最初の段落。').click();await page.keyboard.press('End');await page.keyboard.type('追記');
    assert.equal(await page.evaluate(()=>kept===document.querySelector('.orbfin-editor')),true);
    for(const k of ['ArrowDown','ArrowDown','ArrowDown'])await page.keyboard.press(k);
    await page.keyboard.type('X');s=await text();assert.match(s,/```mermaid\nflowchart LR\n  a\[撮影\] --> b\[確認\]\n```\n/);
    // The source opens in the note itself.
    await page.locator('.orbfin-editor').hover();await page.locator('.orbfin-bar').getByRole('button',{name:'記法'}).click();
    await page.getByText('flowchart LR').waitFor();await page.locator('.orbfin-editor').hover();await page.locator('.orbfin-bar').getByRole('button',{name:'記法'}).click();
    // Backspace selects the figure first, then deletes it.
    await page.evaluate(()=>{const s=cm.state.doc.toString();cm.dispatch({selection:{anchor:s.lastIndexOf('```')+4}});cm.focus()});
    await page.keyboard.press('Backspace');await page.waitForTimeout(60);assert.match(await text(),/flowchart/);
    await page.keyboard.press('Backspace');await page.waitForFunction(()=>!/flowchart/.test(cm.state.doc.toString()));
    // An empty block offers every kind, takes the figure in place and undoes it.
    const blank='前。\n\n```mermaid\n\n```\n\n後。\n';
    await page.evaluate(s=>cm.dispatch({changes:{from:0,to:cm.state.doc.length,insert:s}}),blank);
    await page.locator('.orbfin-offer').getByRole('button',{name:'状態遷移図'}).click();
    await page.waitForFunction(()=>/^前。\n\n```mermaid\nstateDiagram[^`]+```\n\n後。\n$/.test(cm.state.doc.toString()));await wait('.orbfin-offer',0);
    await page.locator('.orbfin-editor').press('Control+z');await wait('.orbfin-offer',1);assert.equal(await text(),blank);
    await page.locator('.orbfin-offer h3').click({button:'right'});await pick('図形とポンチ絵','力の図');
    await page.waitForFunction(()=>/^前。\n\n```orbfin\n[^`]+```\n\n後。\n$/.test(cm.state.doc.toString()));await wait('.orbfin-stage>svg',1);
    await page.evaluate(()=>cm.destroy());proved('FIGURE-19');

    // One extension serves two notes, and the host can take it away again.
    const two=await page.evaluate(async camera=>{
      const [state,view,commands]=await Promise.all(['state','view','commands'].map(n=>import('@codemirror/'+n)));
      const asked=[],part=new state.Compartment(),note='```orbfin\nphoto: image src="a.png" size=[200,100]\n```\n\n終わり\n';
      const figures=OrbfinEditor.codeMirror({state,view,commands},{mermaid,sourceInNote:false,resolve:(name,v)=>{asked.push([name,v]);return camera}});
      const views=['one','two'].map(id=>{const v=new view.EditorView({parent:document.querySelector('main'),doc:note,extensions:part.of(figures)});v.dom.id=id;return v});
      await new Promise(done=>setTimeout(done,600));
      const editors=views.map(v=>OrbfinEditor.figuresIn(v)[0].editor);await Promise.all(editors.map(e=>e.ready));
      [...editors[0].element.querySelectorAll('.orbfin-bar button')].find(b=>b.textContent.includes('記法')).click();
      const source=editors[0].element.querySelector('.orbfin-source')?.value,folded=!views[0].contentDOM.querySelector('.cm-line')?.textContent.includes('orbfin');
      for(const v of views)v.dispatch({effects:part.reconfigure([])});
      const left=document.querySelectorAll('#one .orbfin-editor,#two .orbfin-editor').length;views.forEach(v=>v.destroy());
      return {asked:asked.map(([name,v])=>[name,v.dom.id]),source,folded,left};
    },camera);
    assert.deepEqual(two.asked.sort(),[['a.png','one'],['a.png','two']]);
    assert.match(two.source,/^photo: image/);assert.equal(two.folded,true,'the source opens below the figure');assert.equal(two.left,0);
    proved('EMBED-05');

    // A page that already shows the note as HTML.
    const out=await page.evaluate(async note=>{
      const main=document.querySelector('main');main.innerHTML='<h1>手順</h1><pre><code class="language-mermaid">flowchart LR\n  a[撮影] --> b[検査]\n</code></pre><p>次</p>';
      window.changed=[];window.view=await OrbfinEditor.editNote(main,{markdown:note,mermaid,onChange:s=>changed.push(s)});
      const e=view.editors[0];e.act(s=>({source:s+'\n%% orbfin n1: note "メモ" labels a'}));await e.idle();
      return {count:view.editors.length,text:view.markdown,last:changed.at(-1)};
    },note);
    assert.equal(out.count,1);assert.equal(out.last,note.replace('検査]\n','検査]\n%% orbfin n1: note "メモ" labels a\n'));assert.equal(out.text,out.last);
    await page.locator('.orbfin-editor').hover();await page.getByRole('button',{name:'図を削除'}).click();
    assert.equal(await page.evaluate(()=>view.markdown),'# 手順\n\n最初の段落。\n\n次の段落。\n');
    // The same in a rendered page.
    await page.evaluate(async()=>{const main=document.querySelector('main');main.innerHTML='<pre class="mermaid"></pre>';window.view=await OrbfinEditor.editNote(main,{markdown:'```mermaid\n```\n',mermaid})});
    await page.locator('.orbfin-offer').getByRole('button',{name:'力の図'}).click();await wait('.orbfin-stage>svg',1);
    assert.match(await page.evaluate(()=>view.markdown),/^```orbfin\n[^`]+\n```\n$/);
    assert.deepEqual(errors,[]);proved('EMBED-06');
    console.log('Notes passed: insertion with previews, pictures in the host\'s store, own menu items, shared history, typing around figures, source in place, deletion and rendered pages.');
  }catch(e){console.error(errors);const p=browser.contexts()[0]?.pages()[0];if(p){await p.screenshot({path:'/tmp/note-failed.png'});console.error(await p.evaluate(()=>[window.cm?.state.doc.toString(),window.said]))}throw e}
  finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
