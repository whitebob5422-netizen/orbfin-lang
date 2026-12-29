// The call a host makes: draw every block of a rendered note. A stand-in for
// Mermaid is enough here. tests/mermaid-browser.cjs uses the real ones.
'use strict';
const proved=require('./proof.cjs');
const assert=require('node:assert/strict'),path=require('node:path');
const {camera}=require('../examples/assets.json');
const {chromium}=require('playwright');
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined});
  try{
    const page=await browser.newPage();
    await page.setContent('<main></main>');
    await page.addStyleTag({path:path.join(__dirname,'../dist/orbfin-embed.css')});
    await page.addScriptTag({path:path.join(__dirname,'../dist/orbfin-embed.js')});
    const got=await page.evaluate(async camera=>{
      const block=(language,text)=>{const p=document.createElement('pre'),c=p.appendChild(document.createElement('code'));c.className='language-'+language;c.textContent=text;return p};
      const note=document.querySelector('main'),asked=[];
      note.append(block('orbfin','p: image src="images/a.jpg" alt="x"\nn: note "ここ" labels p at=[50%,50%]'),block('orbfin','a: nothing "<img src=x onerror=window.bad=1>"'),
        block('js','1'),block('mermaid','pie\n "a": 1\n%% orbfin n: note "x" labels a'),block('mermaid','broken'),block('orbfin','b: image src="images/a.jpg" alt="y"\nc: image src="none.png" alt="z"'));
      const mermaid={render:async(id,s)=>{if(s==='broken')throw new Error('Parse error');return {svg:'<svg id="'+id+'" aria-roledescription="pie" viewBox="0 0 100 80"><g/></svg>'}}};
      const blob=await (await fetch(camera.url)).blob(),asset=await OrbfinEmbed.imageAsset(blob);
      const resolve=async name=>{asked.push(name);if(name!=='images/a.jpg')throw new Error('no');return asset};
      const figures=await OrbfinEmbed.embed(note,{mermaid,resolve});
      const again=await OrbfinEmbed.embed(note,{mermaid,resolve});
      return {asset:[asset.w,asset.h],asked,again:again.length,bad:window.bad,left:note.querySelectorAll('pre>code').length,
        list:figures.map(f=>[f.type,f.element.className,f.error?.message??null,f.problems.map(p=>p.code)]),
        images:note.querySelectorAll('.orbfin-figure image').length,shown:note.querySelector('.orbfin-problems').textContent};
    },camera);
    assert.deepEqual(got.asset,[camera.w,camera.h]);
    assert.deepEqual(got.asked.sort(),['images/a.jpg','none.png']);
    assert.equal(got.again,0);assert.equal(got.bad,undefined);assert.equal(got.left,1);assert.equal(got.images,2);
    assert.deepEqual(got.list.map(r=>r[1]),['orbfin-figure','orbfin-error','orbfin-figure','orbfin-error','orbfin-figure']);
    assert.match(got.list[1][2],/nothing/);assert.equal(got.list[3][2],'Parse error');
    assert.deepEqual(got.list[2][3],['unreadable-diagram']);assert.match(got.shown,/No parts were recognized/);
    proved('EMBED-01');console.log('Embedding in a page passed: code blocks, images on demand, mistakes and repeated calls.');
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
