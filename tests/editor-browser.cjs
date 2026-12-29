// Work the figure editor like a person: with the mouse and the keyboard, on
// real Mermaid diagrams.
//   node tests/editor-browser.cjs            the newest version known to work
//   node tests/editor-browser.cjs 11.17.2    another version
'use strict';
const assert=require('node:assert/strict'),path=require('node:path');
const {install,known}=require('./mermaid-versions.cjs');
const {camera}=require('../examples/assets.json');
const {chromium}=require('playwright');
const near=(a,b,by=1.5,what='')=>assert.ok(Math.abs(a-b)<=by,`${what} ${a} is not near ${b}`);

async function check(browser,{version,file}) {
  const page=await browser.newPage({viewport:{width:1000,height:900}}),errors=[];
  page.setDefaultTimeout(4000);
  page.on('pageerror',e=>errors.push(e.stack));
  page.on('console',m=>{if(['error','warning'].includes(m.type()))errors.push(m.text())});
  await page.setContent('<!doctype html><html lang="ja"><body style="margin:60px 40px"><main></main></body></html>');
  await page.addStyleTag({path:path.join(__dirname,'../dist/orbfin-editor.css')});
  await page.addScriptTag({path:file});
  await page.addScriptTag({path:path.join(__dirname,'../dist/orbfin-editor.js')});
  await page.evaluate(camera=>{
    mermaid.initialize({startOnLoad:false});window.said=[];
    const png=async()=>new File([await (await fetch(camera.url)).blob()],'a.png',{type:'image/png'});
    window.open_=async(language,source,more={})=>{
      window.ed?.destroy();document.querySelector('main').replaceChildren();said.length=0;window.changes=[];
      window.ed=OrbfinEditor.createEditor(document.querySelector('main'),{language,source,mermaid,assets:{camera},pickImage:png,onMessage:t=>said.push(t),onChange:s=>changes.push(s),...more});
      await ed.ready;
    };
    window.boxAt=target=>{
      const h=ed.hits.find(h=>h.target===target);if(!h)throw new Error('No '+target+' in '+ed.hits.map(h=>h.target));
      const e=h.part?.type==='edge'||h.path,o=ed.element.getBoundingClientRect(),b=ed.px(ed.boxOf(h)),p=e?ed.along(h,.5):[b.x,b.y];
      return {x:p[0]+o.x+ed.element.clientLeft,y:p[1]+o.y+ed.element.clientTop,w:b.w,h:b.h};
    };
  },camera);
  const open=(language,source,more)=>page.evaluate(a=>open_(...a),[language,source,more]);
  const settle=()=>page.evaluate(()=>ed.idle());
  const source=async()=>{await settle();return page.evaluate(()=>ed.source)};
  const box=target=>page.evaluate(t=>boxAt(t),target);
  const said=()=>page.evaluate(()=>said.join('\n'));
  // A toolbar may cover the next target, so leave the selection first.
  const click=async(target,more)=>{await page.evaluate(()=>{if(!ed.wanted)ed.select(null)});const b=typeof target==='string'?await box(target):target;await page.mouse.click(b.x,b.y,more);await settle()};
  const pull=async(a,b,key)=>{
    await page.mouse.move(a.x,a.y);await page.mouse.down();if(key)await page.keyboard.down(key);
    for(let i=1;i<=5;i++)await page.mouse.move(a.x+(b.x-a.x)*i/5,a.y+(b.y-a.y)*i/5);
    await page.waitForTimeout(40);await page.mouse.up();if(key)await page.keyboard.up(key);
    // The next click must not count as the end of this drag.
    await page.waitForTimeout(260);await settle();
  };
  const handle=async(selector,i=0)=>{const b=await page.locator(selector).nth(i).boundingBox();return {x:b.x+b.width/2,y:b.y+b.height/2}};
  const tool=async name=>{await page.locator('.orbfin-tools').getByRole('button',{name,exact:true}).click();await settle()};
  const item=async name=>{await page.locator('.orbfin-menu').getByRole('menuitem',{name}).last().click();await settle()};
  const type=async text=>{await page.locator('.orbfin-rename').fill(text);await page.keyboard.press('Enter');await settle()};
  const by=(p,x,y)=>({x:p.x+x,y:p.y+y});
  const done=[],step=async(name,run)=>{
    try{await run();assert.deepEqual(errors,[]);done.push(name)}
    catch(e){await page.screenshot({path:process.env.SHOT||'/tmp/editor-failed.png'});console.error(`Mermaid ${version}, ${name}:\n${await page.evaluate(()=>ed.source)}`);throw e}
  };

  const flow='flowchart LR\n  a[撮影] --> b{合格?}\n  b -->|はい| c[出荷]\n  d[保管]';
  await step('move, line up and undo',async()=>{
    await open('mermaid',flow);
    const a=await box('a');await pull(a,by(a,70,90),'Alt');
    const s=await source();assert.match(s,/^%% orbfin a move=\[\d+,\d+\]$/m);
    const b=await box('a'),c=await box('b');near(b.y-c.y-(a.y-c.y),90,14,'moved');
    assert.equal(await page.evaluate(()=>changes.length),1,'one change for one drag');
    await page.keyboard.press('Control+z');assert.equal(await source(),flow);
    await page.keyboard.press('Control+Shift+z');assert.equal(await source(),s);
    await page.keyboard.press('Shift+ArrowRight');assert.notEqual(await source(),s);
  });
  await step('add a part, name it, connect and move ends',async()=>{
    await open('mermaid',flow);
    await click('d');
    await pull(await handle('.orbfin-plus',1),await box('c'));
    assert.match(await source(),/^ *d --> c$/m);
    await pull(await handle('.orbfin-end',1),await box('a'));
    assert.match(await source(),/^ *d --> a$/m);
    await click('c');const p=await handle('.orbfin-plus',1);await page.mouse.click(p.x,p.y);await settle();
    // Enter ends an input method's word, not the text.
    await page.locator('.orbfin-rename').evaluate(t=>t.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',isComposing:true,bubbles:true})));
    assert.equal(await page.locator('.orbfin-rename').count(),1);
    await type('梱包');
    assert.match(await source(),/c --> n1\[梱包\]/);
    await page.keyboard.press('Delete');assert.doesNotMatch(await source(),/梱包/);
    await page.locator('.orbfin-bar').getByRole('button',{name:'部品'}).click();await settle();await type('新規');
    const n=(await source()).match(/(\w+)\[新規\]/)[1];
    await pull(await handle('.orbfin-plus',0),await box('b'));
    assert.match(await source(),new RegExp(`^ *${n} --> b$`,'m'));
  });
  await step('a new group connects too',async()=>{
    await open('mermaid',flow);
    await page.locator('.orbfin-bar').getByRole('button',{name:'囲み'}).click();await settle();await type('検査');
    const id=(await source()).match(/subgraph (\w+)\[検査\]/)[1];
    await pull(await handle('.orbfin-plus',0),await box('a'));
    assert.match(await source(),new RegExp(`^ *${id} --> a$`,'m'));
  });
  await step('notes follow their target',async()=>{
    await open('mermaid',flow);
    await click('b');await tool('注釈');await tool('引き出し線と説明');await type('0.2mm 以上');
    assert.match(await source(),/^%% orbfin note1: note "0.2mm 以上" labels b color=red$/m);
    // Redrawn at every step, a note without a place of its own must not run ahead of the pointer.
    const n=await box('note1');
    await page.mouse.move(n.x,n.y);await page.mouse.down();
    for(let i=1;i<=6;i++){
      await page.mouse.move(n.x+i*5,n.y+i*10);await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
      const q=await box('note1');near(q.x-n.x,i*5,8,'under the pointer');near(q.y-n.y,i*10,8,'under the pointer');
    }
    await page.mouse.up();await page.waitForTimeout(260);await settle();
    assert.match(await source(),/labels b offset=\[-?\d+,-?\d+\] color=red/);
    await tool('色');await tool('青');assert.match(await source(),/color=blue/);
    await tool('相手を変える');await click('c');assert.match(await source(),/labels c/);
    await click('b->c');await tool('注釈');await tool('番号');
    assert.match(await source(),/badge "1" labels b->c/);
    await click('b');await page.keyboard.press('Delete');
    const s=await source();assert.doesNotMatch(s,/badge/);assert.match(s,/labels c/);
  });
  await step('a picture resizes from the opposite corner and takes notes',async()=>{
    await open('mermaid',flow);
    await click('b');await tool('画像');await tool('画像を添える…');
    await page.waitForFunction(()=>/orbfin img1/.test(ed.source));await settle();
    const b=await box('img1');await pull(await handle('.orbfin-size',2),by(await handle('.orbfin-size',2),60,45));
    const c=await box('img1');assert.ok(c.w>b.w+20);near(c.x-c.w/2,b.x-b.w/2,2.5,'left');near(c.y-c.h/2,b.y-b.h/2,2.5,'top');near(c.w/c.h,b.w/b.h,.05,'ratio');
    await page.mouse.click(c.x-c.w/4,c.y,{button:'right'});await item('引き出し線と説明');await type('ここ');
    const [,x,y]=(await source()).match(/note "ここ" labels img1 at=\[([\d.]+)%,([\d.]+)%\]/);near(+x,25,2);near(+y,50,2);
    // Zooming the drawing must not lose the picture.
    assert.equal(await page.locator('.orbfin-stage image').count(),1);
  });
  await step('sequence and class diagrams',async()=>{
    await open('mermaid','sequenceDiagram\n  participant A as 画面\n  participant B as サーバー\n  A->>B: 送信');
    await click('B');await pull(await handle('.orbfin-plus',1),await box('A'));
    assert.match(await source(),/B->>A: /);
    if(await page.locator('.orbfin-rename').count())await type('返事');
    assert.match(await source(),/B->>A: 返事/);
    await open('mermaid','classDiagram\n  class 注文 {\n    +int 番号\n    +確定()\n  }\n  class 顧客\n  顧客 --> 注文');
    const a=await box('注文');await pull(a,by(a,60,40),'Alt');
    assert.match(await source(),/^%% orbfin 注文 move=/m);
  });
  await step('rotate a shape with the mouse',async()=>{
    await open('orbfin','a: box "A" at=[200,120] size=[140,60]\nb: box "B" at=[480,120] size=[120,60]\na -> b');
    await click('a');
    const c=await box('a'),k=await handle('.orbfin-turn'),r=Math.hypot(k.x-c.x,k.y-c.y),t=Math.atan2(k.y-c.y,k.x-c.x)+Math.PI/6;
    await pull(k,{x:c.x+r*Math.cos(t),y:c.y+r*Math.sin(t)});
    let s=await source();near(+s.match(/rotate=(-?\d+)/)[1],30,1);
    // The handles turn with the shape, and its far corner holds.
    const corner=await handle('.orbfin-size',0),g=await handle('.orbfin-size',2);
    await pull(g,by(g,40,30));
    s=await source();const [,w,h]=s.match(/^a:.*size=\[(\d+),(\d+)\]/m);assert.ok(+w>150&&+h>60,s);
    const now=await handle('.orbfin-size',0);near(now.x,corner.x,3,'far corner x');near(now.y,corner.y,3,'far corner y');
    const k2=await handle('.orbfin-turn'),d=await box('a');
    await pull(k2,{x:d.x+200,y:d.y-10},'Shift');assert.equal(+(await source()).match(/^a:.*rotate=(-?\d+)/m)[1]%15,0);
    await page.keyboard.press('Control+z');await page.keyboard.press('Control+z');await page.keyboard.press('Control+z');
    assert.doesNotMatch(await source(),/rotate/);
  });
  await step('shapes from the context menu',async()=>{
    await open('orbfin','a: box "A" at=[200,120] size=[140,60]\nb: box "B" at=[480,320] size=[120,60]');
    const b=await box('b');await page.mouse.click(b.x-20,b.y-200,{button:'right'});
    await item('星');assert.match(await source(),/: star at=\[/);
    const id=(await source()).match(/^(\w+): star/m)[1];
    await pull(await handle('.orbfin-plus',2),await box('b'));
    assert.match(await source(),new RegExp(`^${id} -> b$`,'m'));
    await page.keyboard.press('Escape');
  });
  await step('magnified detail keeps one shape and one color',async()=>{
    await open('orbfin','figure annotation "x"\nslide size=[800,600]\nphoto: image src="camera" at=[400,300] size=[800,600] alt="x"');
    const p=await box('photo');await page.mouse.click(p.x-p.w*.2,p.y+p.h*.1,{button:'right'});await item('拡大図');await type('傷');
    let s=await source();assert.match(s,/focus ref=photo/);assert.match(s,/note "傷" labels zoom1/);
    const ratio=t=>{const w=t.match(/^focus1:.*size=\[([\d.]+)%,([\d.]+)%\]/m),z=t.match(/^zoom1:.*size=\[([\d.]+),([\d.]+)\]/m);return [w[1]*8/(w[2]*8*720/1080),z[1]/z[2]]};
    near(...ratio(s),.05,'shape');
    await click('focus1');assert.equal(await page.locator('.orbfin-size').count(),8);
    const g=await handle('.orbfin-size',5);await pull(g,by(g,40,0));near(...ratio(await source()),.06,'shape after resize');
    await tool('枠の形');await tool('丸');assert.match(await source(),/^focus1:.*round/m);
    await tool('色');await tool('青');s=await source();assert.equal(s.match(/=blue/g).length,4,s);
  });
  await step('a broken edit changes nothing',async()=>{
    await open('mermaid',flow);
    const ok=await page.evaluate(()=>ed.act(s=>({source:s+'\n  ]] broken'})));
    await settle();assert.equal(await source(),flow);assert.ok(!ok);assert.match(await said(),/変えませんでした/);
  });
  await step('escape ends every mode',async()=>{
    const a=await box('a');await page.mouse.move(a.x,a.y);await page.mouse.down();await page.mouse.move(a.x+80,a.y+60,{steps:4});
    await page.keyboard.press('Escape');await page.mouse.up();assert.equal(await source(),flow);
  });
  await step('dark pages, read only and leaving',async()=>{
    await page.evaluate(()=>{document.body.style.background='#111';document.body.style.color='#eee'});
    await open('mermaid',flow);assert.equal(await page.evaluate(()=>'dark' in ed.element.dataset),true);
    await page.evaluate(()=>{document.body.style.background='';document.body.style.color=''});
    await page.waitForFunction(()=>!('dark' in ed.element.dataset));
    await open('mermaid',flow,{readOnly:true});const a=await box('a');await pull(a,by(a,60,60));assert.equal(await source(),flow);
    await page.evaluate(()=>ed.destroy());assert.equal(await page.locator('.orbfin-editor').count(),0);
  });
  await page.close();
  console.log(`Editor on Mermaid ${version} passed: ${done.join('; ')}.`);
}
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined});
  try{for(const v of process.argv.slice(2).length?process.argv.slice(2):known.slice(-1))await check(browser,install(v))}
  finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
