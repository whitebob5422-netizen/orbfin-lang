// The parts of the editor that need no page: edits of a note, edits of a
// diagram's source, and the words of the interface.
'use strict';
const proved=require('./proof.cjs');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const E=require('../dist/orbfin-editor.cjs'),dir=path.join(__dirname,'../src/editor/');
const files=fs.readdirSync(dir).filter(f=>f.endsWith('.js')),read=f=>fs.readFileSync(dir+f,'utf8');

// Blocks in a note, with Windows line ends, indents and longer fences.
const note='a\r\n\r\n- x\r\n  ```mermaid\r\n  pie\r\n    "a": 1\r\n  ```\r\n\r\n````md\r\n```orbfin\r\nno: box\r\n```\r\n````\r\n\r\n~~~orbfin\r\n~~~\r\n';
const [a,b,...rest]=E.findFigures(note).filter(f=>f.language);
assert.equal(rest.length,0);assert.equal(a.source,'pie\n  "a": 1');assert.equal(b.empty,true);
const apply=(s,c)=>s.slice(0,c.from)+c.insert+s.slice(c.to);
let next=apply(note,E.figureChange(note,a,'pie\n  "b": 2\n'));
assert.equal(next,note.replace('"a": 1','"b": 2'));
next=apply(note,E.figureChange(note,b,'c: box'));assert.ok(next.endsWith('~~~orbfin\r\nc: box\r\n~~~\r\n'));
assert.equal(apply(note,E.figureChange(note,a,a.source)),note);
// A new block goes on lines of its own, and never into another block.
const put=(s,at)=>apply(s,E.insertChange(s,at,{language:'orbfin',source:'c: box'})),block='```orbfin\nc: box\n```';
assert.equal(put('',0),block+'\n');
assert.equal(put('one\ntwo\n',2),'one\n\n'+block+'\n\ntwo\n');
assert.equal(put('one\n\n\n\ntwo\n',5),'one\n\n'+block+'\n\ntwo\n');
const twice=put('```mermaid\npie\n```\n',14);assert.equal(twice,'```mermaid\npie\n```\n\n'+block+'\n');
assert.equal(twice.slice(E.insertChange('```mermaid\npie\n```\n',14,{language:'orbfin',source:'c: box'}).start).startsWith(block),true);

// The adapters, without a page.
const inner=new Function(files.map(read).filter(s=>/^const (escapeText|dataHead|flow|flowShapes)\b/m.test(s)).join('\n')+';const T=(k)=>k,palette={};return {dataAdapter,flow}');
const {dataAdapter:D,flow:F}=inner();
const json='json\n{"a": {"b": [1, "x"], "c": "d"}, "e": null}',key=(id,k='value')=>({k,id});
assert.deepEqual([...D.parse(json).byPath.keys()],['a','a.b','a.b[0]','a.b[1]','a.c','e']);
assert.equal(D.rename(json,key('a.b[0]'),'25').source,json.replace('1,','25,'));
assert.equal(D.rename(json,key('a.b[1]'),'25').source,json.replace('"x"','"25"'),'text stays text');
assert.deepEqual(D.rename(json,key('a','key'),'z').renamed,{a:'z','a.b':'z.b','a.b[0]':'z.b[0]','a.b[1]':'z.b[1]','a.c':'z.c'});
for(const id of D.parse(json).byPath.keys()){
  assert.doesNotThrow(()=>JSON.parse(D.remove(json,key(id)).source.slice(5)),id);
  assert.doesNotThrow(()=>JSON.parse(D.add(json,key(id)).source.slice(5)),id);
}
const yaml='yaml\na:\n  - n: 1\n    m: 2\n  - n: 3\nb: "x" # why\nc: {d: 1}\n# %% orbfin n1: note "t" labels a';
assert.deepEqual([...D.parse(yaml).byPath.keys()],['a','a[0]','a[0].n','a[0].m','a[1]','a[1].n','b','c']);
assert.equal(D.remove(yaml,key('a[0].n')).source,yaml.replace('n: 1\n    m','m'));
assert.equal(D.remove(yaml,key('a[0]')).source,yaml.replace('  - n: 1\n    m: 2\n',''));
assert.equal(D.rename(yaml,key('b'),'no: 1').source,yaml.replace('"x"','"no: 1"'));
assert.match(D.add(yaml,key('a[1]')).source,/ {2}- n: 3\n {2}- New item\nb:/);
const flow='flowchart LR\n  a["A"] --> b{B} -->|yes| c & d %%x';
assert.equal(F.parse(flow.replace(' %%x','')).edges.length,3);
proved('FIGURE-18');

// A connector ends at the contour of a turned shape, not at its box before the turn.
for(const [angle,reach] of [[0,60],[45,42.4],[90,30],[-30,60]])for(const route of ['',' route=direct']){
  const svg=E.Orbfin.render('a: box "A" at=[300,100] size=[120,60] rotate='+angle+'\nb: box "B" at=[600,100]\na -> b'+route,{});
  const x=+svg.match(/data-edge[^]*? d="M ?([\d.]+)/)[1]-300;assert.ok(Math.abs(x-reach-3.7)<1.6,angle+route+': '+x);
}

// Every phrase has its translation, and none is left over from old code.
const code=files.filter(f=>f!=='words.inc.js').map(read).join('\n'),ja=read('words.inc.js');
const used=new Set([...code.matchAll(/\bT\('((?:[^'\\]|\\.)*)'/g)].map(m=>m[1]));
const table=new Function('return '+ja.slice(ja.indexOf('{ja:'),ja.indexOf('}};')+2))().ja;
for(const k of used)assert.ok(Object.hasOwn(table,k),'No Japanese for: '+k);
for(const k of Object.keys(table))assert.ok(used.has(k)||code.includes("'"+k+"'")||/^[a-z]+$/.test(k),'Unused: '+k);
for(const s of E.samples){assert.ok(s.title.ja&&s.title.en);assert.ok(!/orbfin .*move=/.test(s.source));assert.doesNotMatch(s.en??s.source,/[\u3040-\u30ff\u4e00-\u9fff]/,s.id)}
assert.match(E.pictureFigure('a b.png',{w:1600,h:800},'x'),/size=\[900,450\] alt="x"$/);
proved('FIGURE-21');console.log('Editor sources passed: code blocks, insertion, JSON and YAML edits, '+used.size+' phrases in two languages.');
