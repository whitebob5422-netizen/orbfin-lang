'use strict';
const proved=require('./proof.cjs');
const assert=require('node:assert/strict');
const fs=require('node:fs'), path=require('node:path');
const D=require('../dist/orbfin.cjs'), A=require('../examples/assets.json');
const read=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8');
const normalize=svg=>svg.replace(/od\d+_/g,'od_');
const same=(a,b)=>assert.equal(normalize(D.render(a,A))===normalize(D.render(b,A)),true,'SVG mismatch');
const sources=['intro','gallery'].map(n=>D.pages(read('examples/'+n+'.orbfin')));
const [intro,gallery]=sources;
const docSamples=['docs/Quickstart.en.md','docs/Specification.ja.md'].filter(f=>fs.existsSync(path.join(__dirname,'..',f)))
 .flatMap(f=>Array.from(read(f).matchAll(/^```orbfin\n([\s\S]*?)^```/gm),m=>D.pages(m[1])).flat());
assert.ok(docSamples.length >= 19, 'Expected Orbfin code fences in both language guides');
const all=[...intro,...gallery,...docSamples];
for(const s of all){
  try{
    const t=D.toJSON(s);
    assert.equal(t.version,2);
    assert.deepEqual(D.toJSON(D.format(s)),t);
    assert.deepEqual(D.toJSON(D.format(JSON.stringify(t))),t);
    same(s,t);same(s,D.format(s));same(s,D.expand(s,A));
    const data=D.describe(s,A);
    assert.ok(!JSON.stringify(data).includes('data:image'));
    const scene=D.parse(s,A);
    assert.ok(scene.shapes.length);
    for(const q of scene.shapes)assert.ok(!q.missing,'Missing image '+q.asset);
  }catch(e){console.error(s.slice(0,120));throw e}
}
proved('LANG-02');console.log('Round trips and SVG equivalence:',all.length,'pages including',docSamples.length,'documentation examples.');
{
  // A line has a length and an angle. extent measures what is drawn, not its box.
  const line='slide size=[300,200]\nl: line at=[100,50] size=200 rotate=90 stroke=4';
  assert.match(D.render(line),/rotate\(90\)[^]*<line x1="-100" x2="100"\/>/);
  assert.deepEqual(D.describe(line).nodes[0].bounds,[100,50,200,4]);
  const {ink,flush}=D.extent(line);assert.equal(flush,null);
  [98,-50,102,150].forEach((v,i)=>assert.ok(Math.abs(ink[i]-v)<=4,'extent '+ink));
  assert.deepEqual(D.extent('slide size=[300,200]\np: image src="camera" at=[10,20] size=[100,60]',A),{flush:[-40,-10,60,50],ink:null});
  assert.match(D.render('r: row {\n  a: line\n  b: box "B"\n}'),/<line x1="-80" x2="80"\/>/);
  assert.throws(()=>D.render('l: line size=[10,20]'));
  proved('LANG-11');
}
const row='r: row at=[200,80] size=[360,90] {\n  a: box "A"\n  b: box "B"\n}';
const compare=row.replace('row','compare');
same(row,compare);
assert.deepEqual(D.describe(row).relations,[]);
assert.deepEqual(D.describe(compare).relations,[{from:'a',kind:'compares',to:'b'}]);
assert.ok(D.describe(intro[6],A).structure.some(e=>e.from==='bottomView'&&e.kind==='magnifies'&&e.to==='lower'));
assert.deepEqual(D.describe(intro[6],A).hierarchy.map(h=>h.type),['compare','stack','stack']);
assert.deepEqual(D.describe(intro[4]).relations.filter(r=>r.kind==='contains').map(r=>r.to),['scratch','scratch']);
assert.ok(D.describe(gallery[2]).hierarchy.some(h=>h.type==='matrix'&&h.children.length===4));
const edit=intro.at(-1).replace('sides=6','sides=8');
assert.equal(D.parse(edit).shapes.find(s=>s.id==='mark').sides,8);
assert.match(D.parse(edit).shapes.find(s=>s.id==='source').text,/sides=8/);
const third=row.replace('\n}', '\n  c: box "C"\n}');
assert.deepEqual(D.parse(third).shapes.map(s=>s.w),[109.3333,109.3333,109.3333]);
assert.deepEqual(D.parse(row.replace('row','row weights=[1,3]')).shapes.map(s=>s.w),[86,258]);
assert.deepEqual(D.pages('a\r\n---\r\nb'),['a','b']);
assert.equal(D.toJSON('x: text "{ A } // B" // }').nodes[0].text,'{ A } // B');
assert.ok(!D.render('a: text "<script>unsafe</script>"').includes('<script>'));
assert.ok(!D.assetOK({url:'https://example.invalid/',w:12,h:34}));
assert.ok(D.describe('p: image src="absent"').warnings.some(w=>w.includes('unknown')));
const invalid=[
  'a: box\na: text "A"', 'r: row',row.slice(0,-1),row+'\n}',row.replace('a: box','b: box'),
  row.replace('a: box','a: box at=[3,3]').replace(' "A"',''), row.replace('row','row weights=[1,0]'),
  third.replace('row','compare'),row.replace('row','row gap=361'),row.replace('row','matrix'),
  row.replace('row','grid cols=0'),row.replace('row','venn'),row.replace('row','pyramid'),
  'n: zoom from=missing','p: code of=missing','t: text "A"\nrel t labels t','a: box group=q',
  'x: box at=y\ny: circle at=x','x: box\ny: box\nrel y partOf x\nrel x partOf y',
  'x: box fill=oops', 'x: box sides=3','x: polygon sides=2', 'a: box pop=1','slide 4:7',
  'f: focus ref=p\np: text "x"','s: row {\n  rel a compares b\n}', 't: text "A"\n---\ns: box'
];
for(const src of invalid)assert.throws(()=>D.render(src),undefined,src);
console.log('Checked semantics, edits, asset handling and',invalid.length,'invalid inputs.');
import('../dist/orbfin.mjs').then(m=>{assert.equal(m.default.version,D.version);assert.ok(m.render(compare).startsWith('<svg'));console.log('ESM loaded.')});
