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
    const count=await page.locator('#tabs button').count();assert.equal(count,4);
    for(let i=0;i<count;i++){
      await page.locator('#tabs button').nth(i).click();
      const at=await page.evaluate(async()=>{await playground.ready;return {failed:playground.failed,problems:document.querySelector('#figure').innerText.match(/^Line \d+:.*/m)?.[0]??'',parts:playground.hits.length}});
      assert.deepEqual([at.failed,at.problems],[false,''],'example '+i);assert(at.parts>0);
    }
    proved('SITE-01');
    // Pull a part. The text on the left must follow, and the other way round.
    await page.locator('#tabs button').first().click();await page.evaluate(()=>playground.ready);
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
    await page.click('#language');assert.equal(await page.getAttribute('html','lang'),'ja');assert.match(await page.textContent('h1'),/注釈/);
    const phone=await browser.newPage({viewport:{width:390,height:800},locale:'ja-JP'});await phone.goto(base);await phone.evaluate(()=>playground.ready);
    assert.equal(await phone.getAttribute('html','lang'),'ja');assert(await phone.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    assert.deepEqual(asked.filter(u=>!u.startsWith(base)&&!/^(data|blob):/.test(u)),[]);assert.deepEqual([errors,missing.filter(n=>n!=='/favicon.ico')],[[],[]]);
    proved('SITE-03');console.log('Site: ok');
  }finally{await browser.close();server.close();fs.rmSync(dir,{recursive:true,force:true})}
})().catch(e=>{console.error(e);process.exit(1)});
