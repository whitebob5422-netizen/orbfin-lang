'use strict';
const proved=require('./proof.cjs');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const read=k=>fs.readFileSync(path.resolve(__dirname,'..',k),'utf8');
const D=require('../dist/orbfin.cjs'),assets=require('../examples/assets.json');
require('../baseline/orbfin-0.6.0.js');
const old=globalThis.Orbfin;
assert.equal(old.version,'0.6.0');assert.equal(D.version,'0.10.1');
const survey=['systems','business','tech','pages','data'].flatMap(k=>require('../examples/survey/'+k+'.json'));
const norm=s=>s.replace(/od\d+_/g,'od_');
assert.equal(survey.length,40);
assert.equal(new Set(survey.map(e=>e.id)).size,survey.length);
assert.deepEqual(['oldGrade','grade'].map(k=>[...'ABCD'].map(g=>survey.filter(x=>x[k]===g).length)),[[6,20,9,5],[18,8,9,5]]);
assert.equal(survey.filter(x=>x.oldGrade==='B'&&x.grade==='A').length,12);
const manual=/\b(?:size|at|gap|pad|radius|offset|weights|points|left|right|above|below)\s*=/;
for(const [engine,file] of [[old,'atlas-v06'],[D,'atlas']]){
  const pages=engine.pages(read('examples/'+file+'.orbfin'));
  assert.equal(pages.length,40);
  for(const [i,e] of survey.entries()){
    const src=engine===old?(e.before??e.source):e.source,grade=engine===old?e.oldGrade:e.grade;
    assert.equal(src.trim(),pages[i].trim(),e.id);
    assert(e.task&&e.limit&&e.note&&e.ref.where&&e.ref.title&&new URL(e.ref.url).protocol==='https:');
    if('AB'.includes(grade))assert(!manual.test(src),e.id+' has manual geometry');
    if(grade==='C')assert(manual.test(src),e.id+' needs a manual example');
    const doc=engine.toJSON(src),ref=norm(engine.render(src,assets));
    for(const input of [doc,engine.format(src),engine.expand(src,assets)])assert(norm(engine.render(input,assets))===ref,e.id+' round trip '+engine.version);
    const report=engine.describe(src,assets);
    assert.deepEqual(report.warnings,[],e.id);
    assert(!JSON.stringify(report).includes('data:image/'));
    const scene=engine.parse(src,assets);
    assert(scene.shapes.length&&scene.shapes.every(s=>!s.missing));
    assert.equal((ref.match(/data-edge="/g)||[]).length,report.edges.length);
    for(const e of scene.edges.filter(e=>e.route==='ortho')){
      assert(e.points?.length>1);
      e.points.slice(1).forEach(([x,y],i)=>assert(x===e.points[i][0]||y===e.points[i][1]));
    }
    for(const b of report.bundles||[])assert(b.shared&&b.indices.length>=2);
    for(const z of report.zones||[]){
      assert(!report.nodes.some(n=>n.id===z.id+'__frame'||n.id===z.id+'__title'));
      const [x,y,w,h]=z.bounds;
      for(const id of z.members){
        const m=scene.shapes.find(s=>s.id===id);
        assert(Math.abs(m.x-x)+m.w/2<=w/2+.01&&Math.abs(m.y-y)+m.h/2<=h/2+.01,id);
      }
    }
  }
}
const get=id=>survey.find(e=>e.id===id).source;
const opc=D.describe(get('opc'));assert.deepEqual(opc.bundles,[
  {id:'feed',indices:[0,1],shared:true},{id:'publish',indices:[2,3,4],shared:true}
]);
const vpc=D.describe(get('vpc')+'\nlbA -> appB "cross" route=ortho');
assert.equal(vpc.zones.length,7);
assert.deepEqual(vpc.edges.at(-1).boundaries,{exit:['pubA','azA'],enter:['azB','privateB']});
assert.equal(vpc.zones[0].members.length,6);
const one=get('gige'),extra=one.replace('    a: box','    extra: box "増設"\n    a: box')+'\nextra -> sw "追加"';
assert(D.describe(extra).zones[0].bounds[3]>D.describe(one).zones[0].bounds[3]);
const example=read('examples/inspection.orbfin'),report=D.describe(example,assets);
assert(norm(D.render(example,assets))===norm(D.render(example.replace('checks: compare','checks: row'),assets)), 'comparison example must remain visually identical');
assert(report.structure.some(e=>e.kind==='magnifies'));
assert(report.relations.some(e=>e.kind==='compares'));
assert(!D.describe(example.replace('checks: compare','checks: row'),assets).relations.some(e=>e.kind==='compares'));
assert.equal(norm(D.render(example,assets))===norm(D.render(D.expand(example,assets),assets)),true);
const plain='figure structure "Bundle"\na: box "A" at=[0,0]\nb: box "B" at=[400,10]\nc: box "C" at=[-400,10]\n';
const split=D.describe(plain+'a -> b bundle=wire\na -> c bundle=wire');
assert(!split.bundles[0].shared&&split.warnings.some(w=>w.includes('separate paths')));
const maze='figure structure "S"\na: box "A" at=[0,0] size=[80,50]\nb: box "B" at=[350,0] size=[80,50]\nc: box "C" at=[105,0] size=[70,120]\nd: box "D" at=[253,0] size=[80,110]\na -> b "wire" route=ortho';
const pathA=D.parse(maze).edges[0];
assert(pathA.points.length>=6&&pathA.points.some(([x,y])=>Math.abs(y)>65));
assert.deepEqual(D.describe(maze).warnings,[]);
// A nonparticipating lane must remain clear of the return wire.
const lane=get('order-swimlanes'),edge=D.parse(lane).edges.at(-1);
const [x,y,w,h]=D.describe(lane).zones[1].bounds;
for(const [i,[u,v]] of edge.points.slice(1).entries()){
 const [a,b]=edge.points[i];
 assert(Math.max(u,a)<x-w/2||Math.min(u,a)>x+w/2||Math.max(v,b)<y-h/2||Math.min(v,b)>y+h/2);
}
const z='g: zone "Line" {\n  a: box "A"\n  b: box "B"\n}';
for(const src of [z.replace('"Line"',''),z.replace('"Line"','"Line" layout=blob'),z.replace('"Line"','"Line" pad=1'),z+'\ng -> a',
  ...['a -> b bundle=x','a -> b bundle=x\na -> b bundle=x','a -> b bundle=x\nb -> c bundle=x','a -> b "noise" bundle=x\na -> c bundle=x',
   'a -> b bundle=x color=blue\na -> c bundle=x color=mint','a -> b route=orthooo'].map(s=>plain+s)])assert.throws(()=>D.render(src));
const html=read('dist/Orbfin-Atlas.html');
assert(html.includes('globalThis.Orbfin6=')&&html.includes('globalThis.Orbfin=')&&html.includes('const EXAMPLES='));
assert(!html.includes('/*@RUNTIME@*/')&&!html.includes('/*@DATA@*/'));
proved('LANG-04');console.log('Atlas passed: 40 x 2 inputs, format/JSON/expanded SVG equivalence, containment, crossing order, obstacle detours, bundle sharing and fallback, structural annotations, invalid inputs.');
