// The note editor (orbfin/note) in a browser, bundled as an application would.
'use strict';
const proved=require('./proof.cjs');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {install,known,noteModules}=require('./mermaid-versions.cjs');
const {camera}=require('../examples/assets.json');
const {chromium}=require('playwright');
const root=path.join(__dirname,'..'),modules=noteModules();
(async()=>{
  const out=path.join(fs.mkdtempSync(path.join(os.tmpdir(),'orbfin-note-')),'note.js');
  require(path.join(modules,'esbuild')).buildSync({stdin:{contents:"import {createNoteEditor} from './note/index.mjs';import * as video from './note/video.mjs';import {EditorView} from '@codemirror/view';import {history,historyKeymap} from '@codemirror/commands';import {keymap} from '@codemirror/view';import {Sync} from './integrations/vscode/src/sync.js';Object.assign(window,{createNoteEditor,Sync,video,EditorView,base:[history(),keymap.of(historyKeymap)]});",resolveDir:root},outfile:out,bundle:true,format:'iife',nodePaths:[modules],logLevel:'warning'});
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined}),errors=[];
  try{
    const page=await browser.newPage({viewport:{width:1000,height:900}});page.setDefaultTimeout(5000);
    page.on('pageerror',e=>errors.push(e.stack));page.on('console',m=>{if(['error','warning'].includes(m.type()))errors.push(m.text())});
    await page.setContent('<!doctype html><html lang="ja"><body><main style="height:860px"></main></body></html>');
    for(const f of ['dist/orbfin-editor.css','note/note.css'])await page.addStyleTag({path:path.join(root,f)});
    await page.addScriptTag({path:install(known.at(-1)).file});await page.addScriptTag({path:out});
    await page.evaluate(camera=>{
      mermaid.initialize({startOnLoad:false});
      window.open_=markdown=>{
        window.note?.destroy();window.opened=[];window.board='';
        window.note=createNoteEditor(document.querySelector('main'),{markdown,mermaid,imageURL:()=>camera.url,resolve:async()=>camera,onOpenLink:h=>opened.push(h),clipboard:{writeText:t=>{board=t},readText:async()=>'貼った\r\n文'}});
        note.focus();
      };
    },camera);
    const open=text=>page.evaluate(t=>open_(t),text),text=()=>page.evaluate(()=>note.markdown),keys=async(...all)=>{for(const k of all)await page.keyboard.press(k)};
    const at=n=>page.evaluate(n=>note.view.dispatch({selection:{anchor:n}}),n),line=t=>page.locator('.cm-line',{hasText:t}).first();
    const is=async(want,what)=>{for(let i=0;i<40;i++){if(await text()===want)return;await page.waitForTimeout(50)}assert.equal(await text(),want,what)};

    // Marks hide, except where the cursor is.
    await open('# 題\n\n**太字**と[先](a.md)と`code`\n\n- [ ] 作業\n- 項目\n\n---\n\n終わり');
    await at(0);assert.equal(await line('題').innerText(),'# 題');assert.equal(await line('太字').innerText(),'太字と先とcode');
    await at(6);assert.equal(await line('題').innerText(),'題');assert.match(await line('太字').innerText(),/^\*\*太字\*\*と先と/);
    await page.locator('.note-check').click();assert.match(await text(),/- \[x\] 作業/);
    await page.locator('.note-link').click();assert.deepEqual(await page.evaluate(()=>opened),['a.md']);
    assert.equal(await page.locator('.note-rule').count(),1);
    // Words in brackets are no link without an address.
    await open('[これ] と [文献]\n\n[文献]: https://example.com\n');await at(20);assert.equal(await page.locator('.note-link').first().innerText(),'文献');assert.match(await line('これ').innerText(),/^\[これ\]/);
    // Front matter is not a heading.
    await open('---\ntitle: a\n---\n# 題\n');assert.equal(await page.locator('.note-front').count(),3);assert.equal(await page.locator('.note-h1').count(),1);

    proved('NOTE-01');
    // Writing: lists go on, formats toggle, a block closes itself.
    await open('');await page.keyboard.type('- 一');await keys('Enter');await page.keyboard.type('二');await keys('Enter','Enter');await is('- 一\n- 二\n','list');
    await open('語');await keys('Control+a','Control+b');await is('**語**');await keys('Control+b');await is('語');
    await open('');await page.keyboard.type('```js');await keys('Enter');await page.keyboard.type('1');await is('```js\n1\n```');
    await open('```\na\n```');await keys('Control+End','Enter');await is('```\na\n```\n','the end of a block opens no new one');
    proved('NOTE-02');
    // A block of code shows its language, and the button copies only the code.
    await open('前\n\n```py title="a"\nif a:\n    b = "`"\n\nc()\n```\n\n- 項目\n\n  ```js\n  if (a)\n    b();\n  ```\n\n> ```\n> 引用\n>\n> 2\n> ```\n\n```zzz\n```\n\n```\n閉じない');
    assert.deepEqual(await page.locator('.note-code-name').allInnerTexts().then(a=>a.map(s=>s.replace('\u200b',''))),['Python','JavaScript','','zzz','']);
    for(const [i,want] of ['if a:\n    b = "`"\n\nc()','if (a)\n  b();','引用\n\n2','','閉じない'].entries()){
      await page.locator('.note-copy').nth(i).click();assert.equal((await page.evaluate(()=>board)).replace(/\n$/,''),want);
    }
    assert.equal(await page.locator('.note-copy').last().innerText(),'コピーしました');assert.equal(await page.locator('.note-code-name').count(),5,'the cursor stays outside');
    await line('if a:').click();assert.match(await line('title="a"').innerText(),/^```py title="a"/);assert.equal(await page.locator('.note-copy').count(),5);
    proved('NOTE-07');
    // Selected code looks selected.
    await line('if a:').click();const spot=await line('if a:').boundingBox(),paper=()=>page.screenshot({clip:{x:spot.x+spot.width/2,y:spot.y+4,width:8,height:8}}),plainPaper=await paper();
    await keys('Home','Shift+ArrowDown','Shift+ArrowDown');await page.waitForTimeout(100);assert.notDeepEqual(await paper(),plainPaper);
    proved('NOTE-08');
    // The source of a figure has colors too.
    await open('```orbfin\nphoto: image src="a.png" size=[10,20]\n```\n');await page.locator('.orbfin-editor').hover();await page.locator('.orbfin-bar').getByRole('button',{name:'記法'}).click();
    await page.locator('.tok-string',{hasText:'"a.png"'}).waitFor();assert.equal(await page.locator('.tok-property',{hasText:'src'}).count(),1);

    proved('NOTE-10');
    // Tables: cells, a bar inside a cell, rows by Tab, undo, and text below.
    const table='| a | b |\n| --- | :---: |\n| 1 | **2** |';
    await open(table+'\n');assert.equal(await page.locator('.note-table strong').innerText(),'2');
    await page.locator('.note-table td').first().click();await keys('End');await page.keyboard.type('|x');await is('| a | b |\n| --- | :---: |\n| 1\\|x | **2** |\n');
    await keys('Tab');assert.equal(await page.evaluate(()=>document.activeElement.textContent),'**2**');
    await keys('Tab');await page.keyboard.type('new');await is('| a | b |\n| --- | :---: |\n| 1\\|x | **2** |\n| new |  |\n');
    await keys('Control+z','Control+z');await is('| a | b |\n| --- | :---: |\n| 1\\|x | **2** |\n');
    await page.locator('.note-table th').last().click({button:'right'});await page.locator('.orbfin-menu').getByRole('menuitem',{name:'右に列を追加'}).click();await is('| a | b |  |\n| --- | :---: | --- |\n| 1\\|x | **2** |  |\n');
    await page.locator('.note-table th').first().click({button:'right'});await page.locator('.orbfin-menu').getByRole('menuitem',{name:'列を削除'}).click();await is('| b |  |\n| :---: | --- |\n| **2** |  |\n');
    await page.locator('.note-table td').last().click();await keys('Enter');await page.keyboard.type('x');await is('| b |  |\n| :---: | --- |\n| **2** |  |\n\nx');
    await open(table);await page.locator('.note-table td').last().click();await keys('ArrowDown');await page.keyboard.insertText('続き');await is(table+'\n\n続き');
    await open('文');await page.locator('.cm-line').click({button:'right'});await page.locator('.orbfin-menu').getByRole('menuitem',{name:'表を挿入'}).click();
    await page.waitForFunction(()=>document.activeElement.tagName==='TH');assert.match(await text(),/^文\n\n\| 列 1 \| 列 2 \| 列 3 \|\n/);
    await page.locator('.note-table th').first().click({button:'right'});await page.locator('.orbfin-menu').getByRole('menuitem',{name:'表を削除'}).click();await page.waitForFunction(()=>!/\|/.test(note.markdown));

    proved('NOTE-03');
    // Figures: from the slash list, and around a picture at the very top.
    await open('');await page.keyboard.type('/円');await page.locator('.cm-tooltip-autocomplete li').first().waitFor();await page.waitForTimeout(100);await keys('Enter');
    await page.locator('.orbfin-stage svg').waitFor();assert.match(await text(),/^```mermaid\npie/);proved('NOTE-04');
    await open('![写真](a.png)\n\n後\n');await page.locator('.note-picture').hover();await page.locator('.note-annotate').click();
    await page.locator('.orbfin-stage image').first().waitFor({state:'attached'});assert.match(await text(),/^```orbfin\nfigure annotation "写真"\n[^`]+\n```\n\n後\n$/);
    proved('NOTE-05');
    // Near the end of a note, the page stays where it is while the figure is drawn.
    await open(Array.from({length:12},(_,i)=>'段落'+i).join('\n\n')+'\n\n![写真](a.png)\n\n後\n');await page.waitForFunction(()=>document.querySelector('.note-picture img')?.naturalWidth>1);
    for(let i=0;i<3;i++){await page.waitForTimeout(200);await page.evaluate(()=>{note.view.scrollDOM.scrollTop+=document.querySelector('.note-picture').getBoundingClientRect().top-20})}
    
    const place=()=>page.evaluate(()=>[note.view.scrollDOM.scrollTop,(document.querySelector('.note-picture')??document.querySelector('.orbfin-block')).getBoundingClientRect().top].map(Math.round)),was=await place();assert.ok(was[0]>100);
    await page.locator('.note-annotate').click();await page.locator('.orbfin-stage image').first().waitFor({state:'attached'});await page.waitForTimeout(300);
    assert.deepEqual(await place(),was);assert.equal(await page.evaluate(()=>note.view.contentDOM.style.minHeight),'');proved('NOTE-06');
    await page.keyboard.press('Escape');await open('あ');await page.locator('.cm-line').click({button:'right'});await page.locator('.orbfin-menu').getByRole('menuitem',{name:'貼り付け'}).click();await page.waitForFunction(()=>/貼った\n文/.test(note.markdown));

    proved('NOTE-09');
    // A video link shows its thumbnail, and changes between three looks.
    let seen=[];
    await page.route('https://i.ytimg.com/**',r=>{seen.push(r.request().url());return r.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="320" height="180"><rect width="320" height="180" fill="teal"/></svg>'})});
    const url='https://www.youtube.com/watch?v=_aB-cdEf_12',named=url.replaceAll('_','\\_'),thumb='https://i.ytimg.com/vi/_aB-cdEf_12/mqdefault.jpg',both=`[![${named}](${thumb})<br>${named}](${url})`;
    const pasteText=t=>page.evaluate(t=>{const d=new DataTransfer();d.setData('text/plain',t);document.activeElement.dispatchEvent(new ClipboardEvent('paste',{clipboardData:d,bubbles:true,cancelable:true}))},t);
    const pick=async name=>{await page.locator('.note-video').hover();await page.locator('.note-video .note-annotate').click();await page.locator('.orbfin-menu').getByRole('menuitem',{name}).click()};
    await open('');await pasteText(url+'\n');await is(both,'pasted');await page.waitForFunction(()=>document.querySelector('.note-video img')?.naturalWidth===320);assert.deepEqual(seen,[thumb]);
    assert.equal(await page.locator('.note-video-words').innerText(),url);
    await page.locator('.note-video-face').click();await page.locator('.note-video-words').click();assert.deepEqual(await page.evaluate(()=>opened),[url,url]);
    await keys('Control+z');await is(url,'undo leaves the address');
    // Only on a line of its own, and not in code.
    await open('- ');await at(2);await pasteText('https://youtu.be/abcdefghijk?t=5');assert.match(await text(),/^- \[!\[.*\/vi\/abcdefghijk\/.*\?t=5\)$/);
    for(const [before,n] of [['文 ',2],['```\n\n```',4]]){await open(before);await at(n);await pasteText(url);await is(before.slice(0,n)+url+before.slice(n))}
    await open('');await pasteText('https://example.com/watch?v=abcdefghijk');await is('https://example.com/watch?v=abcdefghijk');
    // Delete takes the whole video.
    await open('前\n\n'+both);await keys('Control+End','Backspace');await is('前\n\n');
    proved('NOTE-16');
    await open('前\n\n'+both+'\n\n後');await pick('サムネイルだけ');await is(`前\n\n[![${named}](${thumb})](${url})\n\n後`);assert.equal(await page.locator('.note-video-words').count(),0);
    await pick('リンクだけ');await is('前\n\n'+url+'\n\n後');assert.equal(await page.locator('.note-video').count(),0);
    // The menu of the text, in the middle of a sentence and with words of its own.
    await open(`見る: [**題** \\[1\\]](${url}) と続き`);await page.locator('.note-link').click({button:'right'});await page.locator('.orbfin-menu').getByRole('menuitem',{name:'動画の表示'}).click();await page.locator('.orbfin-menu').getByRole('menuitem',{name:'リンクとサムネイル'}).click();
    await is(`見る: [![**題** \\[1\\]](${thumb})<br>**題** \\[1\\]](${url}) と続き`);assert.equal(await page.locator('.note-video-words strong').innerText(),'題');
    await pick('リンクだけ');await is(`見る: [**題** \\[1\\]](${url}) と続き`);
    await open(`[題 [1]](${url}) 後`);await at(3);await page.locator('.cm-line').click({button:'right'});assert.equal(await page.locator('.orbfin-menu').getByRole('menuitem',{name:'動画の表示'}).count(),0);await keys('Escape');
    // Pull a corner to change the size. The text keeps it.
    const pull=async(corner,dx,drop=true)=>{await page.locator('.note-video').hover();const b=await page.locator('.note-grip-'+corner).boundingBox(),x=b.x+6,y=b.y+6;await page.mouse.move(x,y);await page.mouse.down();await page.waitForTimeout(100);await page.mouse.move(x+dx/2,y);await page.mouse.move(x+dx,y);if(drop)await page.mouse.up()};
    const wide=()=>page.locator('.note-video-face').evaluate(e=>[e.offsetWidth,e.offsetHeight]),big=thumb.replace('mq','maxres');
    const sized=(src,width,words='題 "a" &amp; b')=>`[<img src="${src}" alt="題 &quot;a&quot; &amp;amp; b" width="${width}"><br>${words}](${url})`;
    const small=`[![題 "a" &amp; b](${thumb})<br>題 "a" &amp; b](${url})`;
    await open('前\n\n'+small+'\n\n後');await pull('se',-120);await is('前\n\n'+sized(thumb,200)+'\n\n後');assert.deepEqual(await wide(),[200,113]);
    assert.deepEqual(await page.evaluate(()=>opened),[],'a pull opens nothing');
    await keys('Control+z');await is('前\n\n'+small+'\n\n後');
    await pull('nw',-160);await is('前\n\n'+sized(thumb,480)+'\n\n後','no large picture');await keys('Control+z');
    await page.unroute('https://i.ytimg.com/**');await page.route('https://i.ytimg.com/**',r=>r.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="720"/>'}));
    await open('前\n\n'+small+'\n\n後');await pull('ne',160);await is('前\n\n'+sized(big,480)+'\n\n後','the large picture');
    await pull('sw',-80,false);await keys('Escape');await page.mouse.up();await is('前\n\n'+sized(big,480)+'\n\n後','Escape');assert.equal((await wide())[0],480);
    await pull('se',5000);assert.ok((await wide())[0]<=await page.locator('.cm-line').first().evaluate(e=>e.clientWidth));await keys('Control+z');
    await pull('se',-5000);assert.equal((await wide())[0],120);await keys('Control+z');
    await pick('サムネイルだけ');await is(('前\n\n'+sized(big,480)+'\n\n後').replace(/<br>[^\]]*/,''));await pick('リンクとサムネイル');await is('前\n\n'+sized(big,480)+'\n\n後');
    // An <img> with more than a size is the writer's own.
    await open(sized(thumb,200).replace(' width',' style="x" width')+'\n\n後');await keys('Control+End');assert.equal(await page.locator('.note-video').count(),0);
    proved('NOTE-18');
    // A picture of the writer's own that leads to a video is left alone.
    await open(`[![絵](a.png)](${url})\n\n後`);await keys('Control+End');assert.equal(await page.locator('.note-video').count(),0);assert.equal(await page.locator('.note-picture').count(),1);
    // Without the picture there is still a link.
    await page.unroute('https://i.ytimg.com/**');await page.route('https://i.ytimg.com/**',r=>r.fulfill({status:404,body:''}));
    await open(`[![題](${thumb.replace('mq','hq')})](${url})\n\n後`);await page.locator('.note-video-words').waitFor();assert.equal(await page.locator('.note-video-words').innerText(),'題');
    errors.splice(0,errors.length,...errors.filter(e=>!/404/.test(e)));
    proved('NOTE-17');
    // The same in another editor, which does not know Markdown.
    await page.unroute('https://i.ytimg.com/**');await page.route('https://i.ytimg.com/**',r=>r.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="720"/>'}));
    await page.evaluate(()=>{note.destroy();window.opened=[];window.live=true;window.cm=new EditorView({parent:document.querySelector('main'),extensions:[base,video.videoLinks({locale:'ja',active:()=>live,onOpenLink:h=>opened.push(h)})]});cm.focus()});
    const plainText=()=>page.evaluate(()=>cm.state.doc.toString()),put=t=>page.evaluate(t=>cm.dispatch({changes:{from:0,to:cm.state.doc.length,insert:t},selection:{anchor:t.length}}),t);
    await pasteText(url);assert.equal(await plainText(),both);await page.locator('.note-video-face').click();assert.deepEqual(await page.evaluate(()=>opened),[url]);
    await pick('サムネイルだけ');assert.equal(await plainText(),`[![${named}](${thumb})](${url})`);await pull('se',-120);assert.match(await plainText(),/width="200"/);
    await keys('Control+z','Control+z');assert.equal(await plainText(),both);await keys('Control+z');assert.equal(await plainText(),url);
    assert.deepEqual(await page.evaluate(()=>{const v=video.videoAt(cm.state,3);video.videoItems(cm,v)[0].run();return [v.mode,v.words]}),['link',null]);assert.equal(await plainText(),both);
    await put('    - ');await pasteText(url);assert.equal(await plainText(),'    - '+both);assert.equal(await page.locator('.note-video').count(),1);
    await put(`![題](${url})`);assert.equal(await page.locator('.note-video').count(),0,'the host plays these');
    await page.evaluate(()=>{live=false});await put('');await pasteText(url);assert.equal(await page.locator('.note-video').count(),0);
    await page.evaluate(()=>cm.destroy());proved('NOTE-19');
    // Two sides change the text at random. Both must end with the same one.
    for(let seed=1;seed<=60;seed++){
      const [a,b]=await page.evaluate(seed=>{
        let x=seed;const random=n=>(x=(x*48271)%2147483647)%n,inbox=[],outbox=[];
        open_('0123456789\nabc\n');
        const {view}=note;let host=note.markdown,version=1;
        const sync=new Sync(1,host.length,m=>outbox.push(m));
        const put=(s,c)=>{let out='',at=0;for(const k of c){out+=s.slice(at,k.from)+k.insert;at=k.to}return out+s.slice(at)};
        const type=()=>{const n=view.state.doc.length,from=random(n+1),before=view.state,t=view.state.update({changes:{from,to:Math.min(n,from+random(3)),insert:'xyz'.slice(random(3))}});view.dispatch(t);sync.take({transactions:[t],state:view.state,startState:before})};
        const elsewhere=()=>{const from=random(host.length+1),c=[{from,to:Math.min(host.length,from+random(3)),insert:'ABC'.slice(random(3))}];host=put(host,c);inbox.push({type:'change',version:++version,changes:c})};
        const serve=()=>{const m=outbox.shift();if(!m||m.base!==version)return;host=put(host,m.changes);inbox.push({type:'accepted',version:++version})};
        const hear=()=>{const m=inbox.shift();if(m)m.type==='change'?sync.receive(view,m):sync.accepted(m.version)};
        for(let i=0;i<40;i++)[type,elsewhere,serve,hear,serve,hear][random(6)]();
        for(let i=0;i<100;i++){serve();hear()}
        return [host,note.markdown];
      },seed);
      assert.equal(a,b,'seed '+seed);
    }
    assert.deepEqual(errors,[]);proved('VSCODE-09');
    console.log('Note editor passed: marks, lists, tables, pictures, figures, menus and 60 histories of two writers.');
  }catch(e){console.error(errors);throw e}
  finally{await browser.close();fs.rmSync(path.dirname(out),{recursive:true,force:true})}
})().catch(e=>{console.error(e);process.exitCode=1});
