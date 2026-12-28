// Run after building with node build.cjs. This exercises the shipped scripts,
// using a small DOM double. Layout, mobile gestures and actual print rendering
// still need to be checked in a browser.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const html=fs.readFileSync(process.argv[2]||path.join(__dirname,'..','dist','Orbfin-Reference-Lab.html'),'utf8');
assert.ok(html.includes('<noscript>'));
const downloads = [], blobs = new Map(), timers = new Map();
let copied, confirmed = true, timer = 0;
class Element {
  constructor(tag = 'div') {
    this.tagName = tag.toUpperCase();
    this.value = this.textContent = this.innerHTML = '';
    this.children = [];
    this.attrs = {};this.style={};this.scrollLeft=this.scrollTop=0;
    this.events = {};
    const classes = new Set();
    this.classList = {
      add: key => classes.add(key), remove: key => classes.delete(key),
      contains: key => classes.has(key),
      toggle: (key, on) => on ? classes.add(key) : classes.delete(key)
    };
  }
  setAttribute(key, value) { this.attrs[key] = String(value); }
  getAttribute(key){return this.attrs[key] ?? null}
  hasAttribute(key){return Object.hasOwn(this.attrs,key)}
  closest(cls){return this.classList.contains(cls.slice(1))?this:null}
  setPointerCapture(){}
  focus(){}
  setSelectionRange(a,b){this.selectionStart=a;this.selectionEnd=b}
  getBoundingClientRect(){return {left:0,top:0,width:700,height:600}}
  querySelectorAll(selector){
    const attr=selector.split(',').map(s=>s.slice(1,-1));
    const result=[];
    for(const [,line] of this.innerHTML.matchAll(/<g\b([^>]+)>/g)){
      const el=new Element('g');
      for(const [,key,val] of line.matchAll(/(data-[\w-]+)="([^"]*)"/g))el.setAttribute(key,val);
      if(attr.some(key=>el.hasAttribute(key)))result.push(el);
    }
    if(selector==='[data-edge]')this.drawnEdges=result;
    else this.drawnNodes=result;
    return result;
  }
  append(...nodes) { this.children.push(...nodes); }
  replaceChildren(...nodes) { this.children = nodes; this.innerHTML = ''; }
  remove() { document.body.children = document.body.children.filter(x => x !== this); }
  showModal() { this.open = true; }
  close() { this.open = false; }
  addEventListener(type, handler) { (this.events[type] ??= []).push(handler); }
  async emit(type, props = {}) {
    const event = {type,target:this, preventDefault(){this.defaultPrevented = true}, ...props};
    for (const handler of [this['on'+type], ...this.events[type] || []]) {
      if (handler) await handler.call(this, event);
    }
    return event;
  }
  click() {
    if (this.disabled) return;
    if (this.tagName === 'A') downloads.push({name:this.download, blob:blobs.get(this.href)});
    return this.emit('click');
  }
}
const nodes = new Map();
for (const [,tag, id, rest] of html.split('<script>')[0].matchAll(/<(\w+)\b[^>]*\sid="([^"]+)"([^>]*)>/g)) {
  assert.ok(!nodes.has(id), 'Duplicate id '+id);
  const node = new Element(tag);
  node.hidden = /\bhidden\b/.test(rest);
  nodes.set(id, node);
}
const $ = id => { assert.ok(nodes.has(id), 'Missing #'+id); return nodes.get(id); };
const document = Object.assign(new Element('document'), {
  body:new Element('body'), documentElement:new Element('html'),
  createElement:tag => new Element(tag), getElementById:$,
  createDocumentFragment:() => new Element('fragment')
});
const window = new Element('window');
window.print = () => window.emit('beforeprint');
const context = vm.createContext({
  document, window, Blob, getComputedStyle:()=>({paddingTop:'18px',lineHeight:'24px'}),
  navigator:{clipboard:{writeText:async text => { copied = text; }}},
  URL:{
    createObjectURL(blob) { const key = 'blob:test/'+blobs.size; blobs.set(key,blob); return key; },
    revokeObjectURL(key) { blobs.delete(key); }
  },
  confirm:()=>confirmed,
  Option:class { constructor(label, value){Object.assign(this,{label, value})} },
  FileReader:class { readAsDataURL(file){ this.result = file.data; this.onload(); } },
  Image:class { async decode(){ this.naturalWidth = this.naturalHeight = 1; } },
  setTimeout(fn, ms){ timers.set(++timer, {fn,ms}); return timer; },
  clearTimeout(id){ timers.delete(id); }
});
function settle() {
  for (const [id,t] of timers) if (t.ms < 1000) { timers.delete(id); t.fn(); }
}
for (const [,script] of html.matchAll(/<script>([\s\S]*?)<\/script>/g)) {
  vm.runInContext(script.replace('const $=id=>','globalThis.TEST={EXAMPLES,ASSETS}; const $=id=>'),context,{filename:'Studio.html'});
}
const Orbfin = context.Orbfin;
const pages=Array.from(context.TEST.EXAMPLES.map(e=>e.source));
const assets=context.TEST.ASSETS;
const click = id => $(id).click();
const key = (key, target = document, extra = {}) => document.emit('keydown',{key,target,...extra});
const position = () => Number($('position').textContent.split('/')[0]);
async function edit(value) {
  $('source').value = value;
  await $('source').emit('input');
  settle();
}
async function main() {
  assert.ok(pages.length >= 2);
  await click('gallery');
  const choices=$('choices').children.filter(c=>c.tagName==='BUTTON');
  assert.equal(choices.length,pages.length);
  for(const b of choices)assert.match(b.children[0].innerHTML,/^<svg/);
  await choices[1].click();assert.equal(position(),2);await click('prev');
  const before=$('scale').textContent;await click('zoomIn');assert.notEqual($('scale').textContent,before);await click('fit');assert.equal($('scale').textContent,before);
  for (let i=0; i<pages.length; i++) {
    assert.equal(position(), i+1);
    assert.match($('screen').innerHTML, /^<svg/);
    await click('codeTab');
    assert.equal($('source').value, pages[i]);
    assert.equal($('source').readOnly, false);
    const ex=context.TEST.EXAMPLES[i];
    assert.ok(ex.ref && ex.ref.change && ex.ref.where && ex.ref.org && ex.ref.title);
    assert.ok(!$('reference').hidden);
    assert.equal($('origin').href,ex.ref.url);
    assert.match($('origin').href,/^https?:\/\//);
    await click('moreRef');
    assert.ok($('refDialog').open);
    assert.equal($('refLocator').textContent,ex.ref.where);
    assert.equal($('refChange').textContent,ex.ref.change);
    await key('ArrowRight');
    assert.equal(position(),i+1);
    await click('dismissRef');
    const {edges}=Orbfin.parse(ex.source,assets);
    assert.equal($('linkTab').hidden,!edges.length);
    assert.equal($('links').children.length,edges.length);
    if(edges.length){
      await click('linkTab');
      assert.ok(!$('connections').hidden && $('editor').hidden);
      const {from,to}=edges[0];
      $('filter').value=to;await $('filter').emit('change');
      const related=edges.filter(e=>e.from===to||e.to===to);
      assert.equal($('links').children.filter(el=>!el.hidden).length, related.length);
      await click('clearFocus');
      assert.equal($('links').children.filter(el=>!el.hidden).length,edges.length);
      await $('links').children[0].click();
      assert.equal($('links').children[0].getAttribute('aria-pressed'),'true');
      const scr=$('screen');
      if(scr.drawnEdges.length){
        for(const el of scr.drawnEdges)assert.equal(el.classList.contains('soften'),el.getAttribute('data-edge')!=='0');
      }
      const n=el=>el.getAttribute('data-node')||el.getAttribute('data-id');
      const target=scr.drawnNodes.find(el=>n(el)===from);
      assert.ok(target,'missing node '+from);
      assert.ok(target.classList.contains('selectable'));
      assert.ok(!$('jumpLine').hidden);
      await click('jumpLine');
      const editor=$('source');
      assert.equal(editor.value.slice(editor.selectionStart,editor.selectionEnd),ex.source.split('\n')[edges[0].line-1]);
      await click('linkTab');await key('Escape');assert.ok($('connections').hidden);
      for(const evt of ['pointerdown','pointerup'])await $('viewport').emit(evt,{target,pointerId:4,button:0,clientX:20,clientY:15});
      assert.equal($('filter').value,from);
      assert.ok(!$('connections').hidden);
      await click('codeTab');assert.ok($('connections').hidden);
    }
    if(ex.variant&&ex.action){
      assert.equal($('experimentLabel').textContent,ex.action);
      assert.equal($('experiment').hidden,false);
      await click('zoomIn');await click('experiment');
      assert.equal($('refState').textContent,'変更例');
      assert.equal($('source').value,ex.variant);assert.ok($('problem').hidden);
      assert.equal($('experimentLabel').textContent,'元の例に戻す');
      const norm=s=>s.replace(/od\d+_/g,'od_');
      assert.ok(norm($('screen').innerHTML)===norm(Orbfin.render(ex.variant,assets)),'Incorrect variant SVG');
      await click('experiment');assert.equal($('source').value,ex.source);assert.ok($('dirty').hidden);
    }
    await click('treeTab');
    assert.equal($('source').readOnly, true);
    assert.deepEqual(JSON.parse($('source').value),JSON.parse(JSON.stringify(Orbfin.describe(pages[i],assets))));
    assert.doesNotMatch($('source').value, /data:image\/\w+;base64,/);
    await click('flatTab');
    assert.equal($('source').value,Orbfin.expand(pages[i],assets));
    await click('codeTab');
    await key('ArrowRight');
  }
  assert.equal(position(), pages.length);
  await key('Home');
  await key('F');
  assert.ok(document.documentElement.classList.contains('present'));
  await key('Escape');
  assert.ok(!document.documentElement.classList.contains('present'));
  await click('codeTab');
  const source = $('source');
  await key('ArrowRight',source);
  await key('PageDown',source);
  await key('End',source);
  assert.equal(position(),1);
  const last=$('screen').innerHTML;await edit('Invalid???');
  assert.equal($('screen').innerHTML,last);assert.ok($('export').disabled);
  assert.ok(!$('problem').hidden && $('problem').textContent);
  assert.ok(!$('dirty').hidden);
  await click('next');
  await click('prev');
  assert.equal(source.value,'Invalid???');
  await click('restore');
  assert.equal(source.value,pages[0]);
  assert.ok($('dirty').hidden && $('problem').hidden);
  const changed = 'slide 16:9\nnote: text "編集済み" in=title';
  await edit(changed);
  assert.ok($('experiment').disabled);await click('experiment');assert.equal($('source').value,changed);
  assert.match($('screen').innerHTML,/編集済み/);
  await click('copy');
  assert.equal(copied,changed);
  await click('treeTab');
  await click('codeTab');
  assert.equal(source.value,changed);
  await key('s',source,{ctrlKey:true});
  assert.ok($('dirty').hidden);
  assert.equal(downloads[0].name,'Orbfin-Reference-Lab.orbfin');
  const saved = await downloads[0].blob.text();
  assert.deepEqual(Array.from(Orbfin.pages(saved)),[changed,...pages.slice(1)]);
  await click('print');
  const sections = $('paper').children[0].children;
  assert.equal(sections.length,pages.length);
  for (const section of sections) assert.match(section.children[1].innerHTML,/^<svg/);
  await window.emit('afterprint');
  assert.equal($('paper').children.length,0);
  await click('restore');
  assert.equal(source.value,pages[0]);
  // Use a separate fixture to keep these checks independent of the demo content.
  const pic = 'slide 16:9\nphoto: image src="fixture" in=left alt="Test"';
  $('file').files = [{name:'local.draw', size:pic.length, text:async()=>pic}];
  confirmed = false;
  await $('file').emit('change');
  assert.equal(source.value,pages[0]);
  confirmed = true;
  await $('file').emit('change');
  await click('codeTab');
  assert.equal(source.value,pic);
  assert.ok($('experiment').hidden && $('reference').hidden);
  assert.equal($('images').hidden,false);
  await click('images');
  assert.equal($('assetKey').value,'fixture');
  const data = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAOl8tpoAAAAASUVORK5CYII=';
  $('photo').files = [{type:'image/png', size:68, data}];
  await $('photo').emit('change');
  assert.ok($('screen').innerHTML.includes(data));
  await click('save');
  assert.equal(downloads[1].name,'local.orbfin');
  assert.equal((await downloads[1].blob.text()).trim(),pic);
  await click('export');assert.ok(downloads[2].name.endsWith('.svg'));assert.ok((await downloads[2].blob.text()).includes(data));
  await click('gallery');await click('defaults');assert.equal(pages[0],source.value);
  console.log('Orbfin '+Orbfin.version+' reference lab passed for '+pages.length+' pages (mock DOM).');
}
main().catch(e => {console.error(e);process.exitCode=1;});
