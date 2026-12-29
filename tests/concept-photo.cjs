'use strict';
const proved=require('./proof.cjs');
const assert=require('node:assert/strict'), D=require('../dist/orbfin.cjs'), assets=require('../examples/assets.json');
const roles={
  matrix:['cell','cell','cell','cell'],
  venn:['set','intersection','set'],
  pyramid:['tier','tier','tier'],
  rings:['layer','layer','layer'],
  funnel:['stage','stage','stage']
};
const svg=s=>D.render(s,assets).replace(/od\d+_/g,'od_');
const full=(type,kinds=roles[type])=>{
  const header=type==='matrix'?' xLabel="検査対象" yLabel="工程"':'';
  return 'figure structure "検査設備"\nexample: '+type+header+' {\n'+
    kinds.map((t,i)=>'  id'+i+': '+t+' "項目 '+i+'" src="'+(i%2?'parts':'camera')+'" alt="図 '+i+'"'+(i%2?' fit=cover':'')).join('\n')+'\n}';
};
let count=0;
for(const [type,kinds] of Object.entries(roles)){
  const source=full(type);
  for(const src of [source,'slide 9:16\n'+source,source.replace('example:', 'frame: zone "設備" {\nexample:')+'\n}',
    source.replace(' src="camera" alt="図 0"','')]){
    const doc=D.toJSON(src), r=D.describe(src,assets), scene=D.parse(src,assets);
    assert.deepEqual(r.warnings,[]);
    assert(!JSON.stringify(r).includes('data:image'));
    const original=svg(src);
    for(const x of [doc,D.format(src),D.expand(src,assets)])assert(svg(x)===original,'SVG changed for '+type);
    const photos=scene.shapes.filter(n=>n.type==='image');
    assert.equal(photos.length,(src.match(/src=/g)||[]).length);
    assert.equal((original.match(/<image /g)||[]).length,new Set(photos.map(q=>q.asset)).size,'shared assets');
    for(const q of photos){
      const id=q.id.replace(/__image$/,''), i=Number(id.substring(2));
      const owner=scene.shapes.find(n=>n.id===id);
      assert(owner&&!q.missing);
      assert.equal(q.fit,i%2?'cover':'contain');
      assert.equal(q.asset,i%2?'parts':'camera');
      assert.equal(r.nodes.find(n=>n.id===q.id).alt,'図 '+i);
      assert(r.relations.some(e=>e.from===q.id&&e.kind==='shows'&&e.to===id));
      assert(r.unverifiedImages.includes(q.id));
      const label=scene.shapes.find(n=>n.id===id+'__caption')??owner;
      assert(label.text.includes('項目'));
      assert(Math.max(Math.abs(q.x-label.x)-(q.w+label.w)/2,Math.abs(q.y-label.y)-(q.h+label.h)/2)>0,'image and caption overlap in '+type);
      if(owner!==label){
        assert(Math.abs(q.x-owner.x)+q.w/2<=owner.w/2+.1);
        assert(Math.abs(q.y-owner.y)+q.h/2<=owner.h/2+.1);
      }
    }
    if(type==='venn'||type==='rings')assert.equal(r.relations.filter(e=>e.kind==='contains').length,2);
    count++;
  }
}
const matrix=full('matrix');
for(const bad of ['src=""','src="camera" fit=invalid','fit=cover','src=1']){
  assert.throws(()=>D.render(matrix.replace('src="camera"',bad),assets));
}
assert(D.describe(matrix.replace(' alt="図 0"',''),assets).warnings.some(t=>t.includes('id0__image')));
assert(D.describe(matrix.replace('src="camera"','src="none"'),assets).warnings.some(t=>t.includes('id0__image')));
proved('LANG-05');console.log('Illustrated concepts:',count,'layouts passed. Asset sharing, labels, geometry, relationships, validation and round trips verified.');
