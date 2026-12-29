// note, badge, frame and image shows in Orbfin figures.
'use strict';
const proved=require('./proof.cjs');
const assert=require('node:assert/strict');
const D=require('orbfin'),A=require('../examples/assets.json');
const normal=s=>s.replace(/od\d+_/g,'');
const base='a: box "撮影"\nz: zone "判定部" {\n  judge: diamond "合格?"\n}\nok: box "出荷"\nng: circle "記録"\na -> judge "画像"\njudge -> ok "はい"\njudge -> ng\n';
const notes='n1: note "幅 0.2mm 以上をキズとみなす" labels judge\nn2: note "毎分30枚" labels a->judge color=blue\nn3: note "途中" labels judge->ng\nb1: badge "1" labels ok\nf1: frame labels ng dashed\nn5: note "囲み" labels z\nimg: image src="camera" alt="カメラ" shows a offset=[-230,60]\nn4: note "型番" labels img at=[40%,50%] offset=[150,40]';
const flow=base+notes;
const photo='photo: image src="camera" alt="カメラ"\nzoomed: zoom from=f at=[-420,0] size=170\nn: note "ねじ" labels photo at=[74.5%,48%] offset=[210,-60]\nb: badge "1" labels photo at=[74.5%,48%]\nf: frame labels photo at=[74.5%,72%] size=[14%,21%] color=blue\nm: note "確認" labels f';
for(const s of [flow,photo]){
  const svg=normal(D.render(s,A)),tree=D.toJSON(s);
  assert.deepEqual(D.toJSON(D.format(s)),tree);
  for(const same of [tree,D.format(s),D.expand(s,A)])assert.ok(normal(D.render(same,A))===svg,'Round trip');
}
// Annotations sit on top. They never move a shape or divert a wire.
const geometry=(s,ids)=>{const p=D.parse(s,A);return [p.shapes.filter(q=>ids.includes(q.id)).map(q=>[q.id,q.x,q.y,q.w,q.h]),p.edges.filter(e=>ids.includes(e.from)).map(e=>e.points)]};
const ids=['a','judge','ok','ng'];
assert.deepEqual(geometry(flow,ids),geometry(base,ids));

const find=(s,id)=>D.parse(s,A).shapes.find(q=>q.id===id);
const image=find(photo,'photo').photo,note=find(photo,'n'),tip=find(photo,'n__point');
const at=[image.x+.245*image.w,image.y-.02*image.h],near=(a,b)=>assert.ok(Math.abs(a-b)<.01,a+' '+b);
near(tip.x,at[0]);near(tip.y,at[1]);near(note.x,at[0]+210);near(note.y,at[1]-60);
near(find(photo,'b').x,at[0]);
const report=D.describe(photo,A);
assert.deepEqual(report.annotations[0],{id:'n',type:'note',text:'ねじ',kind:'labels',to:'photo',at:['74.5%','48%'],offset:[210,-60]});
assert.ok(report.relations.some(r=>r.from==='m'&&r.kind==='labels'&&r.to==='f'));
assert.deepEqual(D.describe(flow,A).annotations.map(n=>n.to),['judge','a->judge','judge->ng','ok','ng','z','a','img']);
assert.ok(!D.describe(flow,A).relations.some(r=>r.to.includes('->')));
assert.equal(D.describe(base,A).annotations,undefined);
// Long Japanese text wraps without a closing mark at the start of a line.
assert.ok(!/\n[、。」]/.test(find('a: box "A"\nn: note "ゆるみがないか目で確かめる。二人目が必ず確認すること" labels a','n').text));

const a='a: box "A"\nb: box "B"\na -> b\n';
for(const [s,m] of [['n: note "x"',/needs labels/],['n: note labels a',/quoted text/],['n: note "x" labels c',/No shape or annotation has the id c/],['n: note "x" labels b->a',/No connector b->a/],['n: note "x" labels a->b#2',/No connector/],
  ['n: note "x" labels a at=[1,2]',/at is a point/],['n: note "x" labels a font=20',/font/],['n: box "x" labels a',/Use labels with note/],['n: badge "1" shows a',/badge needs labels/],['n: note "x" labels m\nm: note "y" labels n',/circle/],
  ['n: note "x" labels a\nn -> b',/Connect shapes/],['s: row {\n  c: box "C"\n  n: note "x" labels c\n}',/outside blocks/],['n: frame labels a size=[10%,10%]',/only on an image/],['n: note "x" labels "a"',/by its id/],['n: note "x" labels n',/itself/]])
  assert.throws(()=>D.render(a+s,A),m,s);
// A report with a shared master: table rows, paragraphs and photos take notes.
const report2=require('node:fs').readFileSync(require('node:path').join(__dirname,'../examples/annotated-report.orbfin'),'utf8');
const [first]=D.pages(report2),marks=D.describe(first,A).annotations;
assert.deepEqual(marks.map(n=>n.to),['photo','next','next','hold']);
const bare=first.split('\n').filter(l=>!/^\w+: (?:note|badge) /.test(l)).join('\n');
const parts=s=>D.parse(s,A).shapes.filter(q=>/^(?:hold__|results|photo$|next$)/.test(q.id)).map(q=>[q.id,q.x,q.y,q.w,q.h]);
assert.ok(parts(first).length>4);assert.deepEqual(parts(first),parts(bare));
assert.equal(D.pages(D.format(report2)).length,2);
proved('NOTATION-01');console.log('Annotations passed: placement, connectors, groups, photos, round trips, unchanged layouts and 15 invalid inputs.');
