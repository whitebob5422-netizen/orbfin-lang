// The %% orbfin lines without a browser: reading, editing and the promise that
// an annotation is written the same way in Orbfin figures and in Mermaid.
'use strict';
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const path=require('node:path');
const M=require('orbfin/mermaid'),D=require('orbfin'),A=require('../examples/assets.json');

const body='flowchart LR\n  shot[撮影] --> judge{合格?}\n  judge -->|はい| ok';
const lines=[
  '%% orbfin shot move=[-10,20] icon=camera // カメラの位置',
  '%% orbfin note1: note "幅 0.2mm 以上\\n\\"キズ\\"" labels judge offset=[120,-60] color=#E45142',
  '%% orbfin img1: image src="camera" shows shot size=[150,100] alt="検査用カメラ"',
  '%% orbfin note2: note "先に締める" labels img1 at=[40%,50.5%]',
  '%% orbfin num1: badge "1" labels judge->ok#2',
  '%% orbfin mark1: frame labels "はい" dashed'];
const source=[body,...lines].join('\n')+'\n';
const doc=M.parse(source);
assert.deepEqual(doc.problems,[]);
assert.equal(doc.body,body+'\n');
assert.equal(M.strip(source),body+'\n');
assert.deepEqual(doc.parts,[{target:'shot',move:[-10,20],icon:'camera'}]);
assert.equal(doc.items[0].text,'幅 0.2mm 以上\n"キズ"');
assert.deepEqual(M.describe(source).map(n=>[n.id,n.kind,n.to]),[['note1','labels','judge'],['img1','shows','shot'],['note2','labels','img1'],['num1','labels','judge->ok#2'],['mark1','labels','"はい"']]);

// Every annotation of an Orbfin figure reads identically behind %% orbfin.
const figure=['photo: image src="camera" alt="カメラ"','a: box "A" at=[600,0]','b: box "B" at=[600,200]','a -> b',
  'n1: note "ねじ" labels photo at=[74.5%,48%] offset=[180,-60] color=red','n2: badge "2" labels a','n3: frame labels photo at=[74%,70%] size=[14%,21%] color=blue dashed',
  'n4: image src="parts" shows b offset=[200,0] size=[120,80] alt="部品"','n5: note "線" labels a->b color=mint','n6: frame labels a color=amber','n7: note "拡大" labels n4 at=[10%,20%]'];
const native=D.toJSON(figure.join('\n')).nodes.filter(n=>n.id[0]==='n');
const shared=M.parse(figure.filter(s=>/^n\d/.test(s)).map(s=>'%% orbfin '+s).join('\n'));
assert.equal(native.length,7);
// Only the figure knows that photo is an image, so its frame region is legal there.
assert.deepEqual(shared.problems.map(p=>p.id),['n3']);
assert.deepEqual(shared.items,native);

// Edits touch one line. Comments, order and line endings stay.
const changed=M.setPart(source,'shot',{move:[5,6]});
assert.equal(changed,source.replace('move=[-10,20]','move=[5,6]'));
assert.equal(M.setPart(M.setPart(source,'shot',{move:null}),'shot',{icon:null}),source.replace(lines[0]+'\n',''));
assert.equal(M.setPart(body,'judge',{move:[1,2]}),body+'\n%% orbfin judge move=[1,2]');
assert.equal(M.setPart(body,'judge',{move:null}),body);
const crlf=M.setPart(source.replaceAll('\n','\r\n'),'ok',{move:[1,2]});
assert.ok(crlf.endsWith('\r\n%% orbfin ok move=[1,2]\r\n')&&!/[^\r]\n/.test(crlf));
assert.equal(M.setItem(source,'num1',{text:'2',color:'navy'}),source.replace('badge "1" labels judge->ok#2','badge "2" labels judge->ok#2 color=navy'));
const added=M.add(source,{type:'note',text:'追加',labels:'ok'});
assert.equal(added.id,'note3');
assert.equal(added.source,source+'%% orbfin note3: note "追加" labels ok\n');
for(const bad of [()=>M.add(source,{type:'note',labels:'ok'}),()=>M.add(source,{id:'note1',type:'note',text:'x',labels:'ok'}),()=>M.setItem(source,'none',{text:'x'}),
  ()=>M.setItem(source,'note1',{at:[1,2]}),()=>M.setPart(source,'a b',{move:[1,2]}),()=>M.setPart(source,'ok',{color:'red'}),()=>M.add(source,{type:'badge',text:'1',labels:'ok',size:[1,2]})])assert.throws(bad);

// Deleting a part removes what was attached to it, including notes on notes.
assert.deepEqual(M.parse(M.remove(source,'shot')).items.map(n=>n.id),['note1','num1','mark1']);
assert.deepEqual(M.parse(M.remove(source,'judge')).items.map(n=>n.id),['img1','note2','mark1']);
assert.equal(M.remove(source,'note2'),source.replace(lines[3]+'\n',''));
const renamed=M.rename(source,'judge','check');
assert.deepEqual(M.describe(renamed).map(n=>n.to),['check','shot','img1','check->ok#2','"はい"']);
assert.equal(M.rename(renamed,'check','judge'),source.replace('color=#E45142','color=#E45142'));

// Parts without an id are named by their text, also at the ends of a connector.
const flow='sankey\nA,B b,5\n%% orbfin n1: note "x" labels "A"->"B b"#2 color=red\n%% orbfin n2: badge "1" labels a->"B b"\n%% orbfin "B b" icon=star';
assert.deepEqual(M.parse(flow).problems,[]);
assert.deepEqual(M.describe(flow).map(n=>n.to),['"A"->"B b"#2','a->"B b"']);
assert.deepEqual(M.describe(M.rename(flow,'"B b"','"C"')).map(n=>n.to),['"A"->"C"#2','a->"C"']);
assert.equal(M.remove(flow,'"B b"'),'sankey\nA,B b,5');
// YAML would reject a line that starts with %%.
const yaml='---\ntitle: t\n---\nyaml\na: 1\n',marked=M.add(yaml,{type:'note',text:'x',labels:'a'}).source;
assert.equal(marked,yaml+'# %% orbfin note1: note "x" labels a\n');
assert.equal(M.strip(marked),yaml);assert.deepEqual(M.parse(marked).problems,[]);
assert.equal(M.setItem(marked,'note1',{color:'red'}),yaml+'# %% orbfin note1: note "x" labels a color=red\n');

// A bad line is reported with its number. The rest still applies.
const faults={'x':/move, icon or image/,'x move=[1]':/move=\[dx,dy\]/,'x color=red':/Unknown property color/,'x move=[1,2] move=[1,2]':/Duplicate move/,'n: blob "a" labels x':/Unknown annotation blob/,
  'n: note labels x':/quoted text/,'n: note "a"':/needs labels/,'n: note "a" shows x':/uses labels/,'n: note "a labels x':/double quote/,'注: note "a" labels x':/ASCII id/,'n: badge "1" labels x at=[1,2]':/at=\[40%,50%\]/,
  'n: note "a" labels n':/itself/,'n: frame labels x size=[10%,10%]':/only on an image/,'n: image shows x':/needs src/,'n: note "a" labels x color=nope':/Unknown color/,'x move=[1,2] ]':/Unexpected/};
for(const [line,message] of Object.entries(faults)){
  const r=M.parse('flowchart LR\n%% orbfin '+line+'\n%% orbfin ok: note "good" labels x');
  assert.equal(r.problems.length,1,line);assert.match(r.problems[0].message,message);assert.equal(r.problems[0].line,2);assert.equal(r.items.at(-1).id,'ok');
}
assert.equal(M.parse('%% orbfin x move=[1,2]\n%% orbfin x icon=a').problems[0].code,'duplicate');
assert.equal(M.parse('%% orbfinish\n%% note\n%%{init: {}}%%').parts.length,0);

const browser={};
vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../dist/orbfin-mermaid.js'),'utf8'),browser);
assert.equal(browser.OrbfinMermaid.version,D.version);
console.log('Mermaid lines passed: shared grammar, edits, cascades and '+Object.keys(faults).length+' invalid lines.');
