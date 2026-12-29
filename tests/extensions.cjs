'use strict';
const proved=require('./proof.cjs');
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const read=k=>fs.readFileSync(path.join(__dirname,'..',k),'utf8');
const D=require('..'),C=require('../dist/orbfin-core.cjs'),S=require('../dist/orbfin-standard.cjs');
const plain=C.use(S),factory=require('../extensions/factory.json'), F=plain.use(factory), raw=C.use(factory);
const assets=require('../examples/assets.json'), cases=require('../examples/image-cases.json');
const norm=s=>s.replace(/od\d+_/g,'od_');
assert.deepEqual(C.packages,[]);
assert.deepEqual(plain.packages,D.packages);
assert.equal(S.name,'standard');
assert.equal(Object.keys(S.concepts).length,7);
assert(!C.types.includes('compare')&&!plain.types.includes('inspectionLine'));
assert(F.types.includes('inspectionLine')&&F.types.includes('compare'));
assert(raw.types.includes('inspectionLine')&&!raw.types.includes('compare'));
assert.throws(()=>C.render(cases[2].source,assets),/register/);
assert.throws(()=>D.render(cases[0].source,assets),/register/);
assert.deepEqual(plain.types,D.types);
assert.throws(()=>D.use(S),/already registered/);
assert.throws(()=>F.use(factory),/already registered/);
const snap=structuredClone(factory),engine=D.use(snap);
snap.concepts.inspectionLine.min=20;
assert.equal(engine.describe(cases[0].source,assets).edges.length,2);
assert.equal(F.describe(cases[0].source,assets).relations[1].kind,'movesTo');
assert.equal(F.describe(cases[3].source,assets).relations[0].kind,'changesTo');
assert.deepEqual(F.describe(cases[0].source,assets).hierarchy[0].provider,{name:'factory',version:'1.0.0'});
assert.equal(F.describe(cases[0].source+'\ncamera -> pc "custom"',assets).edges.length,2);
assert(Object.isFrozen(engine.packages[1].concepts));
const rules=concepts=>({api:1,name:'demo',version:'1.0.0',concepts});
for(const invalid of [null,{}, {...factory,api:2},{...factory,version:'invalid'},
  rules({row:{layout:'row'}}), rules({compare:{layout:'row'}}), rules({bad:{layout:'row',min:6,max:1}}),
  rules({bad:{layout:'row',connect:'x'}}),rules({bad:{layout:'row',relation:'unsupported'}}),
  rules({bad:{layout:'grid',cols:0}}),rules({bad:{layout:'stack',equal:true}}),
  rules({bad:{layout:'row',script:'alert(1)'}}),rules({bad:{measure:'code',compose:'code'}}),
  rules(JSON.parse('{"__proto__":{"layout":"stack"}}')),rules({constructor:{layout:'row'}})])
 assert.throws(()=>D.use(invalid),/Orbfin extension/);
assert.throws(()=>F.render('s: inspectionLine {\n a: box "one"\n}'),/children/);
const variants=rules({tiles:{layout:'grid',cols:2},vertical:{layout:'stack',connect:'->',relation:'movesTo'}});
const B=C.use(variants),bodies='\n a: box "one"\n b: box "two"\n c: box "three"\n}';
const stack=B.parse('s: vertical {'+bodies),grid=B.parse('s: tiles {'+bodies);
assert.equal(stack.edges.length,2);
assert(stack.shapes[2].y>stack.shapes[1].y);
assert.equal(grid.shapes[1].y,grid.shapes[0].y);
assert.equal(grid.shapes[2].x,grid.shapes[0].x);
assert.equal(B.describe('s: tiles {'+bodies).hierarchy[0].cols,2);
const host=C.use(require('../extensions/staircase.cjs')),hostsrc=read('examples/staircase.orbfin');
assert.equal(host.describe(hostsrc).relations.length,3);
assert.equal(host.describe(hostsrc).hierarchy[0].order,'ascending');
assert.equal(norm(C.render(host.expand(hostsrc))),norm(host.render(hostsrc)));
const pages=F.pages(read('examples/images.orbfin'));
assert.equal(pages.length,cases.length);
for(const [i,e] of cases.entries()){
  assert.equal(e.source.trim(),pages[i].trim());
  const active=e.extension?F:e.category==='基本'?C:D, src=e.source, doc=active.toJSON(src), cap=active.describe(src,assets);
  assert(!/\b(?:at|size|offset|gap|weights|pad|font)\s*=/.test(src));
  assert(cap.nodes.some(x=>x.asset&&x.alt));
  assert.equal(cap.unverifiedImages.length,cap.nodes.filter(n=>n.asset).length);
  assert(!JSON.stringify(cap).includes('data:image/'));
  assert.deepEqual(cap.warnings,[]);
  const svg=norm(active.render(src,assets));
  assert(svg.includes('<image '));
  for(const input of [doc, active.format(src),active.expand(src,assets)])assert(svg===norm(F.render(input,assets)),e.id);
  assert(norm(C.render(active.expand(src,assets),assets))===svg,'flat core '+e.id);
  const noPictures=active.describe(src,{});
  assert(noPictures.warnings.some(t=>t.includes('placeholder')));
}
const browser={};
vm.runInNewContext(read('dist/orbfin-core.js'),browser);
vm.runInNewContext(read('dist/orbfin-standard.js'),browser);
assert(browser.OrbfinCore.use(browser.OrbfinStandard).use(factory).render(pages[0],assets).includes('<image'));
const old=vm.runInNewContext(read('baseline/orbfin-0.7.0.js'));
let count=0;
for(const k of ['intro','gallery','auto','references','atlas'])for(const src of D.pages(read('examples/'+k+'.orbfin'))){
  assert(norm(old.render(src,assets))===norm(D.render(src,assets)),'0.7 regression '+k+' '+src.split('\n')[0]);count++;
}
Promise.all([import('orbfin/core'),import('orbfin/standard'),import('orbfin')]).then(([c,s,all])=>{
 assert.equal(c.use(s.default).use(factory).describe(pages[0],assets).edges.length,2);
 assert.equal(all.default.version,'0.10.1');
 proved('LANG-07');console.log('Extensions passed: isolated registries, JSON rules, custom compiler, browser, ESM, CommonJS, '+pages.length+' photo examples and '+count+' unchanged v0.7 displays.');
}).catch(e=>{console.error(e);process.exitCode=1});
