'use strict';
const D=require('../dist/orbfin.cjs'),assets=require('../examples/assets.json');
const fs=require('node:fs'),assert=require('node:assert/strict');
const {join}=require('node:path');
const read=f=>fs.readFileSync(join(__dirname,'..',f),'utf8');
const examples=JSON.parse(read('dist/Orbfin-Reference-Lab.html').match(/const EXAMPLES=(\[.+\]);const ASSETS=/)[1]);
const base=D.pages(read('examples/references.orbfin'));
assert.deepEqual(base,examples.map(x=>x.source));
assert.equal(examples.length,24);
assert.equal(new Set(examples.map(e=>e.ref.url)).size,24);
const count=[7,7,6,7,9,3,3,5,6], after=[8,8,4,4,7,4,4,7,6];
const norm=svg=>svg.replace(/od\d+_/g,'od_');
const render=s=>norm(D.render(s,assets));
const doNotTouch=(p,q)=>Math.abs(p.x-q.x)>=(p.w+q.w)/2-.01||Math.abs(p.y-q.y)>=(p.h+q.h)/2-.01;
const kinds=new Set();
for(const [i,ex] of examples.entries()){
  assert.ok(ex.ref.org&&ex.ref.where&&ex.ref.title&&ex.ref.change&&ex.ref.url.startsWith('https://'));
  for(const [k,code] of [ex.source,ex.variant].entries()){
    const id=ex.id+'/'+k;
    assert.doesNotMatch(code,/\b(?:size|font|at|in|gap|pad|radius|offset|weights|points|stroke|rotate)\s*=/);
    const scene=D.parse(code,assets), rep=D.describe(code,assets);
    rep.hierarchy.forEach(x=>kinds.add(x.type));
    assert.deepEqual(rep.warnings,[],id);
    assert.ok(!JSON.stringify(rep).includes('data:image/'));
    const svg=render(code);
    for(const src of [D.format(code),JSON.stringify(D.toJSON(code)),D.expand(code,assets)])
      assert.equal(svg===render(src),true,'Round trip failed on '+id);
    const [x,y,w,h]=svg.match(/viewBox="([^"]+)"/)[1].split(' ').map(Number);
    assert.ok(w>0&&h>0&&Number.isFinite(w+h));
    assert.equal(scene.edges.length,(svg.match(/data-edge="/g)||[]).length,id);
    for(const s of scene.shapes){
      assert.ok(!s.missing,id);
      const rad=(s.rotate||0)*Math.PI/180,c=Math.abs(Math.cos(rad)),d=Math.abs(Math.sin(rad));
      const dx=(s.w*c+s.h*d)/2,dy=(s.h*c+s.w*d)/2;
      assert.ok(s.x-dx>=x-1&&s.x+dx<=x+w+1&&s.y-dy>=y-1&&s.y+dy<=y+h+1,id+' clipped: '+s.id);
    }
    if(i>=count.length)continue;
    assert.equal(scene.edges.length,(k?after:count)[i],id);
    const labels=[];
    const ports=new Set();
    for(const [j,e] of scene.edges.entries()){
      assert.ok(e.points?.length>=2&&!e.obstructed,id);
      assert.ok(svg.includes('data-edge="'+j+'" data-from="'+e.from+'" data-to="'+e.to+'"'));
      for(const p of [e.points[0],e.points.at(-1)]){
        assert.ok(!ports.has(p.join('/')),id+' duplicate port');
        ports.add(p.join('/'));
      }
      if(e.text){
        assert.ok(!e.crowded&&e.caption&&[...labels,...scene.shapes].every(b=>doNotTouch(e.caption,b)),id+' caption '+e.text);
        labels.push(e.caption);
      }
      for(let m=1;m<e.points.length;m++){
        const [x0,y0]=e.points[m-1],[x1,y1]=e.points[m];
        for(let r=0;r<=100;r++){
          const u=x0+(x1-x0)*r/100,v=y0+(y1-y0)*r/100;
          assert.ok(u>=x&&v>=y&&u<=x+w&&v<=y+h,id);
          for(const b of scene.shapes)if(b.id!==e.from&&b.id!==e.to)
            assert.ok(Math.abs(u-b.x)>b.w/2||Math.abs(v-b.y)>b.h/2,id+' hit '+b.id);
        }
      }
    }
  }
}
for(const t of ['network','row','stack','grid','wrap','compare','radial','orbit','cluster','venn','pyramid','rings','funnel','matrix','annotate','overlay'])assert.ok(kinds.has(t),t);
const plain='alpha: box "A"\nbeta: box "B"\nalpha -> beta "CAN"\nalpha -> beta "I/O"\nbeta -> alpha "DATA"';
const {edges}=D.parse(plain);
assert.equal(new Set(edges.map(e=>e.caption.y)).size,3);
assert.equal(render(plain),render(D.expand(plain)));
const sample='net: network {\n  source: box "S"\n  sink: box "T"\n}\nsource -> sink "in"\nsource -> sink "out"';
const down=sample.replace('network','network direction=down');
assert.notEqual(D.parse(down).edges[0].caption.x,D.parse(down).edges[1].caption.x);
for(const bad of [sample.replace('network','network direction=left'),sample.replace('box "S"','stack {\n  u: box\n }'),sample+' route=weird',plain+' route=0'])assert.throws(()=>D.render(bad));
console.log('Reference Lab passed 24 pairs, 16 block kinds, SVG round trips, connection counts, port separation, labels, paths and validation.');
