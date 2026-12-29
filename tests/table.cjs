'use strict';
const proved=require('./proof.cjs');
const assert=require('node:assert/strict');
const D=require('../dist/orbfin.cjs');
const core=require('../dist/orbfin-core.cjs');
const source=`slide 16:9
files: table "用途" at=[58,245] widths=[100,130] align=[left,right] pad=[10,8] font=20 headFont=16 leading=1.5 ink=#172444 headFill=#EEF0FB headInk=#445566 firstInk=#5948D6 stripe=#EEEFFF rule=#D6DDEC rich {
  fields: head cells=["用途","数"]
  project: tr cells=["[一二三四五](#4444EE,bold)","1"]
  library: tr cells=["","2"]
  summary: tr cells=["計","3"] ink=#122344 fill=#EEDDEE bold
}`;
const norm=s=>s.replace(/od\d+_/g,'od_');
const meta=input=>D.describe(input).hierarchy.find(n=>n.type==='table');
const shapes=input=>new Map(D.parse(input).shapes.map(s=>[s.id,s]));
const parsed=D.toJSON(source),expanded=D.toJSON(D.expand(source)),svg=norm(D.render(source));
const table=meta(source),nodes=shapes(source);
assert.deepEqual(table.children,['fields','project','library','summary']);
assert.deepEqual(table.widths,[100,130]);
assert.deepEqual(table.rows.map(r=>r.cells),[['用途','数'],['一二三四五','1'],['','2'],['計','3']]);
assert.deepEqual(table.rows.map(r=>r.bounds[3]),[41,77,47,47]);
assert.deepEqual(table.bounds,[173,351,230,212]);
assert.deepEqual(table.rows[1].bounds,[173,324.5,230,77]);
assert.equal(nodes.get('project__c1').text,'一二三四\n五');
assert.equal(nodes.get('project__c1').anchorX,68);
assert.equal(nodes.get('project__c2').anchorX,278);
assert.equal(nodes.get('project__c1').line,4);
assert.equal(nodes.get('project__c1').y,324);
assert.equal(nodes.get('project__c2').y,309);
assert.equal(nodes.get('project__c1').ink,'#5948D6');
assert.equal(nodes.get('project__c1').bold,true);
assert.equal(nodes.get('fields__c1').ink,'#445566');
assert.equal(nodes.get('fields__c2').bold,true);
assert.equal(nodes.get('fields__fill').fill,'#EEF0FB');
assert.equal(nodes.get('project__c2').ink,'#172444');
assert.equal(nodes.get('library__c1').text,'');
assert.equal(nodes.get('library__fill').fill,'#EEEFFF');
assert.equal(nodes.get('summary__fill').fill,'#EEDDEE');
assert.equal(nodes.get('summary__c1').ink,'#122344');
assert.equal(nodes.get('summary__c2').bold,true);
assert.equal(nodes.get('summary__rule').fill,'#D6DDEC');
assert.equal(nodes.get('summary__rule').y,456.5);
assert.equal(expanded.nodes.find(n=>n.id==='project__c1').text,parsed.nodes[0].children[1].cells[0]);
assert(expanded.nodes.filter(n=>n.type==='box').every(n=>n.decorative&&n.group==='files'));
assert(expanded.nodes.filter(n=>n.type==='text').every(n=>n.group===n.id.split('__')[0]));
assert.deepEqual(D.toJSON(D.format(source)),parsed);
for(const input of [parsed,D.format(source),D.expand(source)])assert.equal(norm(D.render(input)),svg);
assert.equal(norm(core.render(source)),svg);

// Changing one cell moves all later rows by exactly the added line height.
const short=source.replace('一二三四五','一二三四'), shorter=shapes(short);
assert.equal(meta(short).bounds[3],table.bounds[3]-30);
assert.equal(shorter.get('project__c2').y,nodes.get('project__c2').y);
assert.equal(shorter.get('summary__c1').y,nodes.get('summary__c1').y-30);
assert.equal(shorter.get('library__fill').y,nodes.get('library__fill').y-30);

// An optional title and header, hard line breaks, escapes, empty cells and
// comment-like content must survive source formatting, JSON and expansion.
const cells=['改行\nあり','1, "2" // ] { }','[文字](mono)'];
const simple=`t: table widths=[90,250,180] align=[center,left,right] pad=0 {
  r: tr cells=${JSON.stringify(cells)}
}`;
assert.deepEqual(meta(simple).rows[0].cells,cells);
assert.equal(meta(simple).bounds[3],55);
assert.equal(shapes(simple).get('r__c1').anchorX,45);
assert.deepEqual(D.toJSON(D.format(simple)).nodes[0].children[0].cells,cells);
assert.equal(norm(D.render(D.expand(simple))),norm(D.render(simple)));
assert.throws(()=>D.parse('outer: stack {\n'+simple+'\n}'),/top level/);
assert.throws(()=>D.parse('r: tr cells=["x"]'),/inside a table/);
assert.throws(()=>D.parse('t: table widths=[110] {\n}'),/non-empty/);

const appended=simple.replace('\n}', '\n  added: tr cells=["","追加","123"]\n}');
assert.equal(meta(appended).bounds[3],83);
assert.deepEqual(meta(appended).children,['r','added']);
assert.equal(shapes(appended).get('added__c2').y,68.5);

const reject=(from,to,pattern)=>assert.throws(()=>D.parse(source.replace(from,to)),pattern);
for(const [from,to,pattern] of [
  ['widths=[100,130]','widths=[20,130]',/widths/],
  ['widths=[100,130]','widths=[30,130]',/too narrow/],
  ['at=[58,245]','at=[58,245,0]',/at=/],
  ['align=[left,right]','align=[left]',/align/],
  ['align=[left,right]','align=[left,justify]',/align/],
  ['pad=[10,8]','pad=[10,-1]',/pad/],
  ['font=20','font=0',/font/],
  ['leading=1.5','leading=6',/leading/],
  ['rule=#D6DDEC','rule=bogus',/rule/],
  ['rich {','something=12 {',/something/],
  ['summary: tr','summary: head',/first row/],
  ['summary: tr','summary: box',/head or tr/],
  ['summary: tr','summary: tr extra=1',/extra/],
  ['summary: tr','summary: tr bold=2',/bold/],
  ['summary: tr','fields: tr',/Duplicate/],
  ['["計","3"]','["計"]',/cells/],
  ['["計","3"]','["計",3]',/cells/],
  ['["計","3"]','["計","[bad](url)"]',/Column 2/]
])reject(from,to,pattern);
assert.throws(()=>D.parse(source.replace('["計","3"]','["計"]')),e=>e.line===6);
const many=Array.from({length:251},(_,i)=>({type:'tr',id:'r'+i,cells:['x']}));
assert.throws(()=>D.parse({version:2,nodes:[{id:'t',type:'table',widths:[100],children:many}]}),/500/);
const bounded=source.replace('pad=[10,8]','pad=[10,8] maxHeight=180');
assert.equal(meta(bounded).bounds[3],180);
assert.deepEqual(meta(bounded).rows.map(r=>r.bounds[3]),[33,69,39,39]);
assert.equal(shapes(bounded).get('project__c1').text,'一二三四\n五');
assert.deepEqual(D.toJSON(D.format(bounded)),D.toJSON(bounded));
assert.deepEqual(meta(bounded.replace('=180','=250')),meta(source));
for(const v of [0,159,100001,'x'])assert.throws(()=>D.render(bounded.replace('=180','='+v)),/maxHeight/);
proved('LANG-09');console.log('Native tables: row layout, rich cells, geometry, editing, validation and round trips passed.');
