// The PowerPoint add-in: every kind of figure as shapes, and the pane against
// a stand-in for PowerPoint (tests/powerpoint-host.js).
//   node tests/powerpoint.cjs            everything
//   node tests/powerpoint.cjs shapes [folder]   only the figures, as .pptx files in a folder
//   node tests/powerpoint.cjs pane       only the pane
'use strict';
const proved=require('./proof.cjs');
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),http=require('node:http'),path=require('node:path'),{execFileSync}=require('node:child_process');
const {install,known}=require('./mermaid-versions.cjs'),{chromium}=require('playwright');
const root=path.resolve(__dirname,'..'),addin=path.join(root,'integrations/powerpoint'),[,,part,folder]=process.argv,out=folder&&path.resolve(folder);
const site=fs.mkdtempSync(path.join(os.tmpdir(),'orbfin-powerpoint-'));
const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.png':'image/png','.xml':'application/xml'};
const serve=()=>new Promise(done=>{
  const s=http.createServer((q,r)=>{
    const name=path.basename(new URL(q.url,'http://localhost').pathname)||'index.html',file=name==='powerpoint-host.js'?path.join(__dirname,name):path.join(site,name);
    if(!fs.existsSync(file))return r.writeHead(404).end();
    r.writeHead(200,{'Content-Type':types[path.extname(file)]+'; charset=utf-8'});fs.createReadStream(file).pipe(r);
  }).listen(0,'localhost',()=>done(s));
});
(async()=>{
  execFileSync(process.execPath,[path.join(addin,'build.cjs'),'https://localhost:3000',site],{env:{...process.env,MERMAID_FILE:install(known.at(-1)).file}});
  const server=await serve(),origin='http://localhost:'+server.address().port,browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined}),errors=[];
  const open=async(options,url='/')=>{
    const page=await browser.newPage({viewport:{width:380,height:820},locale:'ja-JP'});page.setDefaultTimeout(8000);
    page.on('pageerror',e=>errors.push(e.stack));page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
    // Office.js is not loaded in a test. The stand-in starts before the page.
    await page.route('https://appsforoffice.microsoft.com/**',r=>r.fulfill({contentType:'text/javascript',body:''}));
    if(options)await page.route('**/app.js',async r=>{
      const body=await (await r.fetch()).text();
      await r.fulfill({contentType:'text/javascript',body:body.replace(/^\/\/ ---- Start ----$/m,`await (await import('./powerpoint-host.js')).install(${JSON.stringify(options)});`)});
    });
    await page.goto(origin+url);return page;
  };
  const press=(page,name)=>page.getByRole('button',{name,exact:true}).click(),idle=page=>page.waitForFunction(()=>![...document.querySelectorAll('#notice span')].some(e=>e.textContent==='処理しています…'));
  const notice=page=>page.locator('#notice').innerText();
  const shown={'every kind of figure becomes shapes':'POWERPOINT-01','selecting a figure opens it, and an update keeps its place':'POWERPOINT-02','the slide stays when PowerPoint loses something':'POWERPOINT-03','the colors of the slide are linked to its theme':'POWERPOINT-05','the large window hands the figure over in both directions':'POWERPOINT-06','a picture on the slide becomes an annotated figure and keeps its pixels':'POWERPOINT-04','older versions fall back to a new slide or a picture':'POWERPOINT-07'};
  const check=(name,run)=>part&&(part==='shapes')!==/^every kind/.test(name)?null:run().then(()=>{if(shown[name])proved(shown[name]);console.log('ok  '+name)});
  try{
    let page=await open(null),base;
    await check('every kind of figure becomes shapes',async()=>{
      const photo={id:'photo',language:'orbfin',source:fs.readFileSync(path.join(root,'examples/inspection.orbfin'),'utf8'),assets:JSON.parse(fs.readFileSync(path.join(root,'examples/assets.json'),'utf8'))};
      const all=await page.evaluate(async photo=>{
        const {Deck,markOf,touched}=await import('./deck.js'),{capture,fit}=await import('./figure.js'),{toBase64,fromBase64}=await import('./zip.js'),rows=[];
        mermaid.initialize({startOnLoad:false});
        for(const s of [...OrbfinEditor.samples,photo]){
          const host=document.createElement('div');document.body.append(host);
          const ed=OrbfinEditor.createEditor(host,{...s,mermaid});await ed.ready;
          const {scene,images}=await capture(ed),deck=Deck.blank();
          deck.draw(scene,{at:fit(scene.box,deck.size),name:'orbfin',alt:'',images,data:{language:s.language,source:s.source}});
          const file=toBase64(await deck.save()),again=await Deck.open(fromBase64(file)),group=again.tree.lastElementChild,xml=new XMLSerializer().serializeToString(group),tag=JSON.parse(again.tagOf(group));
          const squeeze=t=>t.replace(/\s+/g,''),texts=[...group.getElementsByTagName('a:t')].map(t=>t.textContent).join('');
          const seen=[...ed.svg.querySelectorAll('text')].filter(t=>t.getClientRects().length&&getComputedStyle(t).visibility!=='hidden'&&t.textContent.trim()).map(t=>squeeze(t.textContent));
          const ids=[...group.querySelectorAll('*')].filter(e=>e.localName==='cNvPr').map(e=>e.getAttribute('id'));
          const glued=[...group.querySelectorAll('*')].filter(e=>/^(stCxn|endCxn)$/.test(e.localName));
          // A connector must name a shape and a site that exist.
          const sites=glued.filter(g=>{
            const to=[...group.querySelectorAll('*')].find(e=>e.localName==='cNvPr'&&e.getAttribute('id')===g.getAttribute('id'))?.parentNode.parentNode,own=to?[...to.querySelectorAll('*')].filter(e=>e.localName==='cxn').length:0;
            const name=to?.innerHTML.match(/prst="(\w+)"/)?.[1];return !to||+g.getAttribute('idx')>=(own||(name==='ellipse'?8:4));
          }).length;
          rows.push({id:s.id,file,bad:/NaN|undefined|Infinity/.test(xml),source:tag.source===s.source,missing:seen.filter(t=>!squeeze(texts).includes(t)),double:ids.length-new Set(ids).size,sites,glued:glued.length,same:!touched(group,tag.mark),links:[...group.querySelectorAll('*')].filter(e=>e.localName==='cxnSp').length});
          ed.destroy();host.remove();
        }
        return rows;
      },photo);
      assert.equal(all.length,await page.evaluate(()=>OrbfinEditor.samples.length+1));
      for(const r of all)assert.deepEqual({id:r.id,bad:r.bad,source:r.source,missing:r.missing,double:r.double,sites:r.sites,same:r.same},{id:r.id,bad:false,source:true,missing:[],double:0,sites:0,same:true});
      // Lines between parts stay attached in the kinds that have them.
      const by=id=>all.find(r=>r.id===id);
      assert.equal(by('flowchart').glued,10);assert.equal(by('mindmap').glued,20);assert.equal(by('er').glued,6);assert.equal(by('blank').glued,2);
      if(out){fs.mkdirSync(out,{recursive:true});for(const r of all)fs.writeFileSync(path.join(out,r.id+'.pptx'),Buffer.from(r.file,'base64'))}
    });
    await check('a page outside PowerPoint saves a file',async()=>{
      await press(page,'図の種類を選ぶ…');await page.keyboard.press('Escape');
      await page.evaluate(()=>{const d=new DataTransfer();d.setData('text/plain','flowchart LR\n a[はじめ] --> b[おわり]');document.body.dispatchEvent(new ClipboardEvent('paste',{clipboardData:d,bubbles:true}))});
      await page.locator('.orbfin-stage svg').waitFor();
      const [file]=await Promise.all([page.waitForEvent('download'),press(page,'PowerPoint ファイルに保存')]);
      base=fs.readFileSync(await file.path()).toString('base64');
      assert.match(execFileSync('unzip',['-t',await file.path()],{encoding:'utf8'}),/No errors/);
    });
    // The slide in the stand-in already holds the figure saved above.
    const paste=(page,text)=>page.evaluate(t=>{const d=new DataTransfer();d.setData('text/plain',t);document.body.dispatchEvent(new ClipboardEvent('paste',{clipboardData:d,bubbles:true}))},text);
    const inside=page=>page.evaluate(()=>{const s=pp.slides.find(s=>s.id===pp.selectedSlide);return {slides:pp.slides.length,log:pp.log,selected:pp.selected,shapes:pp.shapes(s).map(e=>({id:pp.idOf(e),kind:e.localName,text:[...e.getElementsByTagName('a:t')].map(t=>t.textContent).join('|'),box:[...e.querySelectorAll('*')].find(x=>x.localName==='off').getAttribute('x')}))}});
    if(part==='shapes')return;
    page=await open({base});
    await check('shapes go on the current slide, and stay selected',async()=>{
      await paste(page,'flowchart LR\n x[検査] --> y[出荷]');await page.locator('.orbfin-stage svg').waitFor();
      await press(page,'図形として入れる');await idle(page);
      const s=await inside(page);assert.equal(s.slides,1);assert.deepEqual(s.shapes.map(q=>q.text),['はじめ|おわり','検査|出荷']);
      assert.deepEqual(s.selected,[s.shapes[1].id]);assert.ok(s.log.includes('insert UseDestinationTheme'));
      assert.equal(await page.getByRole('button',{name:'スライドの図を更新'}).count(),1);
    });
    const edit=async(page,text)=>{if(!await page.locator('.orbfin-source').count())await press(page,'記法');await page.locator('.orbfin-source').fill(text);await page.waitForTimeout(500)};
    await check('selecting a figure opens it, and an update keeps its place',async()=>{
      const old=await page.evaluate(()=>{const s=pp.slides[0],e=pp.shapes(s)[0];for(const n of ['off','chOff'])for(const x of [...e.children].find(c=>c.localName==='grpSpPr').querySelectorAll('*'))if(x.localName===n&&n==='off')x.setAttribute('x','1234567');pp.select([pp.idOf(e)]);return pp.idOf(e)});
      await page.getByText('はじめ').waitFor();
      await edit(page,'flowchart LR\n a[はじめ] --> b[なおした]');
      await press(page,'スライドの図を更新');await idle(page);
      const s=await inside(page);assert.equal(s.slides,1);assert.deepEqual(s.shapes.map(q=>q.text),['はじめ|なおした','検査|出荷']);
      assert.equal(s.shapes[0].box,'1234567');assert.equal(s.shapes[0].id,old);
    });
    await check('edits made in PowerPoint are not lost without asking',async()=>{
      await page.evaluate(()=>{const s=pp.slides[0];pp.shapes(s)[0].getElementsByTagName('a:t')[0].textContent='手直し'});
      await press(page,'スライドの図を更新');await page.getByText('この図は PowerPoint でも手直しされています').waitFor();
      await press(page,'やめる');await idle(page);assert.equal((await inside(page)).shapes[0].text,'手直し|なおした');
      await press(page,'スライドの図を更新');await press(page,'更新する');await idle(page);assert.equal((await inside(page)).shapes[0].text,'はじめ|なおした');
    });
    await check('a selected piece leads to its figure, and unsaved changes are kept',async()=>{
      await edit(page,'flowchart LR\n a[はじめ] --> b[途中]');
      await page.evaluate(()=>{const s=pp.slides[0],e=pp.shapes(s)[1];pp.select([pp.idOf([...e.children].find(c=>c.localName==='sp'))])});
      await page.getByText('別の図が選ばれました').waitFor();assert.match(await page.locator('.orbfin-stage').textContent(),/途中/);
      await press(page,'選んだ図を開く');await page.locator('.orbfin-stage').getByText('出荷').waitFor();
    });
    await check('a figure can turn into a picture and back',async()=>{
      await press(page,'画像にして更新');await idle(page);
      let s=await inside(page);assert.deepEqual(s.shapes.map(q=>q.kind),['grpSp','pic']);assert.equal(await page.evaluate(()=>pp.coercion),'svg');
      assert.match(await page.evaluate(()=>pp.body),/検査/);
      await press(page,'図形にして更新');await idle(page);s=await inside(page);assert.deepEqual(s.shapes.map(q=>q.text),['はじめ|なおした','検査|出荷']);
    });
    await check('the slide stays when PowerPoint loses something',async()=>{
      await page.evaluate(()=>{pp.damage=true});await press(page,'スライドの図を更新');await idle(page);
      assert.match(await notice(page),/元のまま/);let s=await inside(page);assert.equal(s.slides,1);assert.equal(s.shapes.length,2);
      await page.evaluate(()=>{pp.damage=false;pp.drop=true});await press(page,'スライドの図を更新');await idle(page);assert.match(await notice(page),/受け取りませんでした/);
      s=await inside(page);assert.equal(s.shapes.length,2);await page.evaluate(()=>{pp.drop=false});
    });
    await check('the colors of the slide are linked to its theme',async()=>{
      await page.getByLabel('スライドの配色に合わせる').check();await idle(page);await press(page,'スライドの図を更新');await idle(page);
      assert.match(await page.evaluate(()=>pp.shapes(pp.slides[0])[1].innerHTML),/schemeClr val="accent1"/);
    });
    await check('the large window hands the figure over in both directions',async()=>{
      await press(page,'大きく編集');await page.waitForFunction(()=>pp.dialog);
      const big=await browser.newPage();await big.route('https://appsforoffice.microsoft.com/**',r=>r.fulfill({contentType:'text/javascript',body:`globalThis.sent=[];globalThis.Office={onReady:async()=>{},EventType:{DialogParentMessageReceived:'p'},context:{displayLanguage:'ja-JP',ui:{messageParent:m=>sent.push(m),addHandlerAsync:(t,f,done)=>{globalThis.give=f;setTimeout(()=>done({status:'ok'}))}}}}`}));
      big.on('pageerror',e=>errors.push(e.stack));
      await big.goto(origin+'/?window=1');await big.waitForFunction(()=>sent.length===1);
      await page.evaluate(m=>pp.dialog.reply(m),await big.evaluate(()=>sent[0]));
      for(const m of await page.evaluate(()=>pp.dialog.sent))await big.evaluate(m=>give({message:m}),m);
      await big.locator('.orbfin-stage').getByText('検査').waitFor();await edit(big,'flowchart LR\n x[大きな画面] --> y[出荷]');await press(big,'完了');
      await big.waitForFunction(()=>sent.length>1);for(const m of (await big.evaluate(()=>sent)).slice(1))await page.evaluate(m=>pp.dialog.reply(m),m);
      await page.locator('.orbfin-stage').getByText('大きな画面').waitFor();await press(page,'スライドの図を更新');await idle(page);
      assert.equal((await inside(page)).shapes[1].text,'大きな画面|出荷');await big.close();
    });
    await check('a picture on the slide becomes an annotated figure and keeps its pixels',async()=>{
      // The figure on the slide is still selected, and the pane follows the
      // selection a moment later. Clear it first, or the pane opens it again.
      await page.evaluate(()=>pp.select([]));await page.waitForTimeout(400);await press(page,'新しい図');
      await page.evaluate(()=>{const c=document.createElement('canvas');c.width=300;c.height=200;c.getContext('2d').fillStyle='#c33';c.getContext('2d').fillRect(0,0,300,200);pp.image=c.toDataURL().split(',')[1];pp.select([])});
      const b=page.getByRole('button',{name:'スライドで選んだ図や写真に注釈を付ける'});await b.click();await idle(page);assert.match(await notice(page),/1つ選んで/);
      await page.evaluate(()=>{const s=pp.slides[0];pp.selected=[pp.idOf(pp.shapes(s)[0])]});await b.click();await page.locator('.orbfin-stage svg').waitFor();await idle(page);
      await page.getByLabel('新しいスライドに入れる').check();await press(page,'図形として入れる');await idle(page);
      const s=await inside(page);assert.equal(s.slides,2,await notice(page));assert.equal(s.shapes.length,1);
      assert.ok(await page.evaluate(()=>[...pp.slides.find(s=>s.id===pp.selectedSlide).deck.files.keys()].some(f=>/^ppt\/media\/orbfin/.test(f))));
      // The picture travels with the figure.
      const id=s.selected;await page.evaluate(()=>pp.select([]));await press(page,'新しい図');await page.evaluate(id=>pp.select(id),id);await page.locator('.orbfin-stage image,.orbfin-stage use').first().waitFor({state:'attached'});
    });
    await page.close();
    await check('older versions fall back to a new slide or a picture',async()=>{
      page=await open({base,api:'1.5',svg:false});
      await paste(page,'flowchart LR\n x[検査] --> y[出荷]');await page.locator('.orbfin-stage svg').waitFor();
      assert.equal(await page.getByLabel('新しいスライドに入れる').count(),0);
      await press(page,'画像として入れる');await idle(page);assert.equal(await page.evaluate(()=>pp.coercion),'image');assert.deepEqual((await inside(page)).shapes.map(q=>q.kind),['grpSp','pic']);
      await press(page,'新しい図');await paste(page,'flowchart LR\n p --> q');await page.locator('.orbfin-stage svg').waitFor();
      await press(page,'図形として入れる');await idle(page);assert.equal((await inside(page)).slides,2);
    });
    assert.deepEqual(errors.filter(e=>!/Refused/.test(e)&&!/PowerPoint (?:could not|did not)/.test(e)),[]);
    console.log('PowerPoint add-in passed.');
  }finally{await browser.close();server.close();fs.rmSync(site,{recursive:true,force:true})}
})().catch(e=>{console.error(e);process.exitCode=1});
