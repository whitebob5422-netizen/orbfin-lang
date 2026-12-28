'use strict';
const assert=require('node:assert/strict');
const path=require('node:path');
const fs=require('node:fs');
const vm=require('node:vm');
const Orbfin=require('orbfin');
const load=file=>fs.readFileSync(path.join(__dirname,'..',file),'utf8');
const GuiSource=vm.runInNewContext(load('src/gui-source.js')+'\nGuiSource');
const read=s=>GuiSource.read(Orbfin,s);
const table=s=>Orbfin.describe(s).hierarchy.find(n=>n.type==='table');

// The first cell deliberately contains a quote, comma, bracket and a comment
// marker. Editing another cell preserves the exact spelling of those bytes.
const start=[
  '\uFEFFslide 16:9',
  'files: table "管理" at=[58,245] widths=[200,220,180] { // caption',
  '  fields: head cells=["用途","保持内容","扱い方"]',
  '  tr1: tr ink=navy',
  '    cells = [ "a \\"] , //", "原文" , "\\u0041" ] // 原文',
  '  files2: tr cells=["資料","","保存"]',
  '}',''
].join('\r\n');
const edit=read(start).patchCell('tr1',1,'一行目\n"二行目"');
assert.equal(edit.source,start.replace('"原文"',JSON.stringify('一行目\n"二行目"')));
assert.equal(edit.id,'tr1');
assert.equal(edit.column,1);
assert.equal(table(edit.source).rows[1].cells[1],'一行目\n"二行目"');
assert.equal(read(edit.source).patchCell('tr1',1,'原文').source,start);
assert.equal(read(start).patchCell('tr1',2,'A').source,start);
assert.throws(()=>read(start).patchCell('tr1',3,'invalid'));
assert.throws(()=>read(start).patchCell('files',0,'invalid'));
assert.throws(()=>read(start).patchCell('tr1',0,'a'.repeat(501)));
const rich=read(start).patchCell('files2',1,'[重要](#5948d6)',{rich:true,leading:1.8,widths:[200,260,180]});
assert.equal(rich.source,start.replace('220,180] {','260,180] rich leading=1.8 {')
  .replace('"資料",""','"資料","[重要](#5948d6)"'));
assert.deepEqual(table(rich.source).rows[2].cells,['資料','重要','保存']);
assert.match(Orbfin.render(rich.source),/data-node="files2__c2"/);
const row=read(start).addRow('tr1');
assert.equal(row.id,'tr2');
assert.deepEqual(table(row.source).rows[2].cells,['項目','','']);
assert.equal(read(row.source).remove(row.id).source,start);
const add=read('tr1: box "A"').add(null,'table');
assert.equal(add.id,'tr2');
assert.deepEqual(table(add.source).children,['head1','tr2']);
const next=read(add.source).add('table1','table',220);
assert.equal(next.id,'tr3');
assert.deepEqual(read(next.source).nodes.get('table2').node.at,[64,220]);
const positioned=read(next.source).patchCell('tr3',2,'',{at:[80,230]});
assert.equal(positioned.source,next.source.replace('[64,220]','[80,230]'));
assert.equal(read(add.source).remove('table1').source,'tr1: box "A"');

const text='説明 [原文] と重要';
const colored=GuiSource.colorRange(text,9,11,'#5948d6');
assert.equal(colored,'説明 \\[原文\\] と[重要](#5948d6)');
const base='p: text "原文" // paragraph';
const paragraph=read(base).patch('p',{text:colored,rich:true,wrap:112,leading:1.6});
assert.equal(read(paragraph.source).nodes.get('p').node.text,colored);
assert.match(Orbfin.render(paragraph.source),/#5948d6/i);
assert.equal(read(paragraph.source).patch('p',{text:'原文',rich:null,wrap:null,leading:null}).source,base);
const bold='[重要](red,bold,mono)';
assert.equal(GuiSource.colorRange(bold,1,3,'#112233',true),'[重要](#112233,bold,mono)');
assert.equal(GuiSource.colorRange(bold,1,2,'#112233',true),null);
assert.equal(GuiSource.colorRange(bold,1,3,'url(#style)',true),null);
console.log('GUI text formatting, rich ranges, table creation and individual cell/row edits passed.');
