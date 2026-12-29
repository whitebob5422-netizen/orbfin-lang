'use strict';
const proved=require('./proof.cjs');
const assert=require('node:assert/strict');
const D=require('../dist/orbfin.cjs'), assets=require('../examples/assets.json');
const source='figure structure "Inspection"\ncell: network {\n  capture: zone "Capture" {\n    cam: box "Camera" src="camera" alt="Machine vision camera" color=mint bold\n  }\n  pc: box "PC"\n  result: box "Two rings" src="parts" alt="Rings on slate" color=navy solid\n}\ncam -> pc "image"\npc -> result "review"';
const report=D.describe(source,assets), scene=D.parse(source,assets);
assert.deepEqual(report.warnings,[]);
assert.deepEqual(report.unverifiedImages,['cam','result']);
assert.deepEqual(report.zones[0].members,['cam']);
assert.deepEqual(report.edges[0].boundaries.exit,['capture']);
assert.equal(report.edges[0].fromNode,'cam');
assert.equal(report.edges[1].toNode,'result');
assert.equal(report.nodes.length,3);
assert(!JSON.stringify(report).includes('data:image'));
assert(!report.nodes.some(n=>n.type==='image'));
const photo=report.nodes.find(n=>n.id==='cam');
assert.equal(photo.type,'box');
assert.equal(photo.asset,'camera');
assert.equal(photo.text,'Camera');
assert.equal(photo.alt,'Machine vision camera');
assert.equal(photo.fit,'contain');
assert.equal(photo.imageBounds.length,4);
const shape=scene.shapes.find(n=>n.id==='cam');
assert.equal(shape.asset,'camera');
assert.equal(shape.missing,false);
assert.equal(shape.attachment.iw/shape.attachment.ih,assets.camera.w/assets.camera.h);
assert(shape.attachment.y+shape.attachment.h/2<shape.y+shape.captionY-shape.fs*.68);
assert(scene.edges[0].points[0][0]>=shape.x+shape.w/2);
assert(scene.edges.every(e=>!e.obstructed));
function roundTrip(input){
  const normalize=svg=>svg.replace(/od\d+_/g,'od_');
  const svg=normalize(D.render(input,assets));
  const doc=D.toJSON(input);
  assert.deepEqual(D.toJSON(D.format(doc)),doc);
  for(const alternate of [doc,JSON.stringify(doc),D.format(input),D.expand(input,assets)])
    assert(normalize(D.render(alternate,assets))===svg,'Round trip failed for '+input.slice(0,90));
  return svg;
}
assert.match(roundTrip(source),/<title>Machine vision camera<\/title>/);
const plain='x: box "A\\nB" src="camera" alt="test" fit=cover highlight=yellow';
for(const input of [
  plain,plain+' rotate=15 at=[0,0]',plain+' size=[120,110]',plain+' in=left',
  'q: box src="camera" alt="Camera"', 'q: box "青色" src="parts" fit=contain',
  'r: radial {\n  '+plain+'\n  a: box "Left"\n  b: box "Right"\n}',
  'c: compare {\n  '+plain+'\n  b: box "Before" src="parts"\n}'
])roundTrip(input.includes('in=left')?'slide 16:9\n'+input:input);
const repeated=roundTrip('r: row {\n  '+plain+'\n  y: image src="camera"\n  z: box src="camera"\n}');
assert.equal((repeated.match(/<image /g)||[]).length,1);
assert.equal((repeated.match(/<use /g)||[]).length,3);
assert.equal(new Set([...repeated.matchAll(/<clipPath id="([^"]+)"/g)].map(m=>m[1])).size,3);
for(const fit of ['cover','contain']){
  const s=D.parse('x: box "A" src="parts" size=[145,155] fit='+fit,assets).shapes[0];
  const a=s.attachment;
  assert(Math.abs(a.iw/a.ih-assets.parts.w/assets.parts.h)<1e-8);
  if(fit==='cover')assert(a.iw>a.w&&Math.abs(a.ih-a.h)<1e-8);
  else assert(a.ih<a.h&&Math.abs(a.iw-a.w)<1e-8);
}
const src='x: box "A" src="camera"';
const portrait=D.parse(src,{camera:{...assets.camera,w:300,h:900}}).shapes[0];
assert(portrait.w<shape.w&&portrait.attachment.iw<portrait.attachment.ih);
for(const fake of [{},Object.create(assets),{camera:{w:11,h:22,url:'https://example.invalid/photo.png'}}]){
  const out=D.render(src,fake),warnings=D.describe(src,fake).warnings;
  assert(out.includes('Missing image')&&!out.includes('https://example.invalid'));
  assert(warnings.some(s=>s.includes('unknown'))&&warnings.some(s=>s.includes('placeholder')));
}
const escaped=D.render('x: box "<script>" src="camera" alt="<path> & \\"quoted\\""',assets);
assert(escaped.includes('&lt;path&gt; &amp; &quot;quoted&quot;')&&!escaped.includes('<script>'));
for(const bad of [
  'x: box src=""','x: box fit=cover','x: box src="a" fit=stretch',
  'x: box src=camera','x: box "No space" src="camera" size=[80,14]',
  'x: image "caption" src="camera"','x: text "x" src="camera"'
])assert.throws(()=>D.render(bad,assets),undefined,bad);
proved('LANG-06');console.log('Photo boxes passed: geometry, captions, routing, semantic metadata, image sharing, placeholders, escaping and round trips.');
