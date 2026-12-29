'use strict';
const proved=require('./proof.cjs');
const D=require('../dist/orbfin.cjs'), A=require('../examples/assets.json');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const examples=['patterns','photos','extras'].flatMap(file=>require('../examples/'+file+'.json'));
const norm=s=>s.replace(/od\d+_/g,'od_');
const deck=D.pages(fs.readFileSync(path.join(__dirname,'../examples/auto.orbfin'),'utf8'));
assert.equal(deck.length,24);
const labels=new Set();
let tests=0;
const byId=(name,variant=false)=>examples.find(ex=>ex.id===name)[variant?'variant':'source'];
for(const e of examples){
  assert.ok(deck.includes(e.source));
  assert.ok(!labels.has(e.id));labels.add(e.id);
  for(const p of [e.source,e.variant]){
    assert.ok(!/\b(at|size|in|font|radius|rotate|offset|gap|pad|weights|points)\s*=/.test(p));
    const svg=norm(D.render(p,A));
    const report=D.describe(p,A);
    assert.deepEqual(report.warnings,[]);
    assert.doesNotMatch(JSON.stringify(report),/data:image/);
    const t=D.toJSON(p);
    assert.deepEqual(D.toJSON(D.format(t)),t);
    for(const text of [D.format(p),JSON.stringify(t),D.expand(p,A)])assert.ok(norm(D.render(text,A))===svg,'round trip '+e.id);
    const scene=D.parse(p,A);
    const [x,y,w,h]=svg.match(/viewBox="([^"]+)"/)[1].split(' ').map(Number);
    assert.ok(w>0&&h>0&&w*h<2000000);
    for(const q of scene.shapes){
      assert.ok(!q.missing);
      const r=q.rotate*Math.PI/180||0, c=Math.abs(Math.cos(r)),s=Math.abs(Math.sin(r));
      const dx=(q.w*c+q.h*s)/2,dy=(q.h*c+q.w*s)/2;
      assert.ok(q.x-dx>=x-1&&q.x+dx<=x+w+1&&q.y-dy>=y-1&&q.y+dy<=y+h+1,'outside SVG '+q.id);
    }
    if(!report.hierarchy.some(v=>['venn','annotate','rings','overlay','pyramid','matrix'].includes(v.type))){
      for(const [i,q] of scene.shapes.entries())for(const b of scene.shapes.slice(0,i)){
        const clear=Math.max(Math.abs(q.x-b.x)-(q.w+b.w)/2,Math.abs(q.y-b.y)-(q.h+b.h)/2);
        assert.ok(clear>=-.01,'overlapping '+e.id+' '+q.id+' '+b.id);
      }
    }
    tests++;
  }
}
assert.equal(D.parse(byId('vision-hub')).edges.length,6);
assert.equal(D.parse(byId('vision-hub',true)).edges.length,7);
assert.equal(D.describe(byId('factory-scope')).relations.filter(x=>x.kind==='contains').length,3);
assert.equal(D.describe(byId('storage-options')).relations.some(x=>x.kind==='compares'),true);
assert.equal(D.describe(byId('storage-options',true)).relations.some(x=>x.kind==='compares'),false);
const q=D.parse(byId('product-teams',true)).shapes;
assert.equal(q.find(x=>x.id==='old').y,q.find(x=>x.id==='plan').y);
const cols=D.parse(byId('auto-flow',true)).shapes;
assert.equal(new Set(cols.map(s=>s.x)).size,2);
assert.equal(new Set(cols.map(s=>s.y)).size,3);
const [a,b]=[false,true].map(v=>D.parse(byId('travel-kit',v)).shapes.find(x=>x.id==='laptop'));
assert.ok(a.y!==b.y);
const big=byId('auto-flow',true).replace('量産','量産した部品について生産数量と納入状況を記録する');
const scene=D.parse('slide 9:16\n'+big);
assert.ok(scene.shapes.every(s=>s.x-s.w/2>=0&&s.x+s.w/2<=540&&s.y-s.h/2>=0&&s.y+s.h/2<=960));
const manual='fixed: box "固定" at=[250,300]\n'+byId('auto-flow').split('\n').slice(1).join('\n');
const mixed=D.parse(manual).shapes;
assert.equal(mixed[0].x,250);assert.equal(mixed[0].y,300);
assert.ok(mixed.slice(1).every(x=>x.y-x.h/2>330));
for(const broken of [
  'a: radial {\n  b: box\n  c: box\n}',
  'a: orbit {\n  b: box\n}',
  'a: rings {\n  b: layer "A"\n}',
  'a: overlay {\n  b: text "A" anchor=never\n}',
  'a: wrap {\n  b: box at=[9,2]\n}',
  'a: annotate {\n  photo: image\n  b: detail "A" region=upstairs\n}',
  'a: funnel {\n  b: stage "A"\n  d: text "B"\n}'
])assert.throws(()=>D.render(broken));
proved('LANG-01');console.log('Auto layout passed:',tests,'cases, round trips, bounds, grouping and edits.');
