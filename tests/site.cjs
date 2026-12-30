// The page where people try Orbfin: every example draws without a problem, an
// edit reaches the text, and nothing is sent to another place.
'use strict';
const proved=require('./proof.cjs');
const assert=require('node:assert/strict'),fs=require('node:fs'),http=require('node:http'),os=require('node:os'),path=require('node:path');
const {execFileSync}=require('node:child_process'),{chromium}=require('playwright');
(async()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'orbfin-site-'));
  execFileSync(process.execPath,[path.join(__dirname,'../site/build.cjs'),dir]);
  const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.png':'image/png'},missing=[];
  const server=http.createServer((q,r)=>{
    const name=new URL(q.url,'http://x').pathname.replace(/\/$/,'/index.html'),f=path.join(dir,name);
    if(!fs.existsSync(f)){missing.push(name);r.statusCode=404;return r.end()}
    r.setHeader('content-type',types[path.extname(f)]??'text/plain');r.end(fs.readFileSync(f));
  });
  await new Promise(done=>server.listen(0,'127.0.0.1',done));
  const base=`http://127.0.0.1:${server.address().port}/`,browser=await chromium.launch();
  try{
    const page=await browser.newPage({viewport:{width:1320,height:1000},locale:'en-US'}),errors=[],asked=[];
    page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>asked.push(r.url()));
    await page.goto(base);
    const count=await page.locator('#tabs button').count();assert.equal(count,6);
    for(let i=1;i<count;i++){
      await page.locator('#tabs button').nth(i).click();
      const at=await page.evaluate(async()=>{await playground.ready;return {failed:playground.failed,problems:document.querySelector('#figure').innerText.match(/^Line \d+:.*/m)?.[0]??'',parts:playground.hits.length}});
      assert.deepEqual([at.failed,at.problems],[false,''],'example '+i);assert(at.parts>0);
    }
    proved('SITE-01');
    // The first example is a whole note. Writing in it reaches the text on the
    // left, and the text reaches the note, its table and its figures.
    await page.locator('#tabs button').first().click();
    const note=page.locator('#figure .orbfin-note');await note.locator('.orbfin-stage svg .node').first().waitFor();
    await note.locator('.cm-line',{hasText:'Every change'}).click();await page.keyboard.press('End');await page.keyboard.type(' **Added**');
    await page.waitForFunction(()=>/figures\. \*\*Added\*\*\n/.test(document.querySelector('#source').value));
    await page.fill('#source',(await page.inputValue('#source')).replace('[Fix]','[Repair]').replace('10 min','12 min'));
    await note.locator('.orbfin-stage',{hasText:'Repair'}).waitFor();await note.locator('table',{hasText:'12 min'}).waitFor();
    await page.evaluate(()=>{playground.view.scrollDOM.scrollTop=1e6});await note.locator('.orbfin-stage image').first().waitFor({state:'attached'});
    assert.equal(await note.locator('.orbfin-trouble:not([hidden])').count(),0);proved('SITE-05');
    // Pull a part. The text on the left must follow, and the other way round.
    await page.locator('#tabs button').nth(1).click();await page.evaluate(()=>playground.ready);
    const before=await page.inputValue('#source');
    await page.evaluate(async()=>{playground.selectTarget('retry');playground.nudge(40,20);await playground.idle()});
    const after=await page.inputValue('#source');assert.notEqual(after,before);assert.match(after,/%% orbfin retry .*move=/);
    await page.fill('#source','flowchart LR\n  a[Changed here] --> b[Two]\n');
    await page.waitForFunction(()=>document.querySelector('#figure').textContent.includes('Changed here'));
    // A picture of the visitor.
    const chosen=page.waitForEvent('filechooser');await page.click('#picture');
    await (await chosen).setFiles(path.join(__dirname,'../site/images/settings.png'));
    await page.waitForFunction(()=>document.querySelector('#source').value.includes('src="settings.png"'));
    await page.evaluate(()=>playground.ready);assert.equal(await page.evaluate(()=>playground.failed),false);
    proved('SITE-02');
    const kept=await page.inputValue('#source');await page.click('#language');assert.equal(await page.inputValue('#source'),kept);assert.equal(page.url(),base+'ja/');assert.equal(await page.getAttribute('html','lang'),'ja');assert.match(await page.textContent('h1'),/図をマウスで/);
    // Each language has an address whose words are readable without a script.
    const plain=await browser.newPage({javaScriptEnabled:false}),map=fs.readFileSync(path.join(dir,'sitemap.xml'),'utf8'),home='https://whitebob5422-netizen.github.io/orbfin-lang/';
    for(const [at,lang,words] of [['','en',/Mermaid diagrams with the mouse/],['ja/','ja',/図をマウスで組み立てる/]]){
      await plain.goto(base+at);assert.equal(await plain.getAttribute('html','lang'),lang);assert.match(await plain.textContent('h1'),words);
      assert.equal(await plain.getAttribute('link[rel=canonical]','href'),home+at);assert(map.includes(`<loc>${home+at}</loc>`));
      assert.equal(await plain.locator('link[hreflang]').count(),3);assert((await plain.textContent('#about')).length>300);
    }
    assert(!/[A-Za-z ]{40}/.test(await plain.textContent('main')));
    const japanese=await browser.newPage({locale:'en-US'});japanese.on('pageerror',e=>errors.push(e.message));
    await japanese.goto(base+'ja/');await japanese.locator('.orbfin-stage svg .node').first().waitFor();assert.match(await japanese.inputValue('#source'),/[ぁ-ん]/);
    await japanese.click('#language');assert.match(await japanese.textContent('h1'),/^Write Markdown/);assert.match(await japanese.title(),/mouse/);assert.equal(japanese.url(),base+'?lang=en');
    proved('SITE-06');
    const phone=await browser.newPage({viewport:{width:390,height:800},locale:'ja-JP'});await phone.goto(base);await phone.evaluate(()=>playground.ready);
    assert.equal(await phone.getAttribute('html','lang'),'ja');assert(await phone.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    assert.deepEqual(asked.filter(u=>!u.startsWith(base)&&!/^(data|blob):/.test(u)),[]);assert.deepEqual([errors,missing.filter(n=>n!=='/favicon.ico')],[[],[]]);
    proved('SITE-03');console.log('Site: ok');
  }finally{await browser.close();server.close();fs.rmSync(dir,{recursive:true,force:true})}
})().catch(e=>{console.error(e);process.exit(1)});
