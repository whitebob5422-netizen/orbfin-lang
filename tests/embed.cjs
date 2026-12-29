// The entry for host applications: images from a folder, the markdown-it
// plugin, and what the npm package holds.
'use strict';
const proved=require('./proof.cjs');
const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const root=path.resolve(__dirname,'..'),pkg=require('../package.json');
const E=require('orbfin/embed'),{loadAssets}=require('orbfin/node');
const {camera}=require('../examples/assets.json');

const dir=fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(),'orbfin-')));
try{
  const notes=path.join(dir,'notes'),write=(name,b)=>{const f=path.join(dir,name);fs.mkdirSync(path.dirname(f),{recursive:true});fs.writeFileSync(f,b)};
  const photo=Buffer.from(camera.url.split(',')[1],'base64');
  const png=Buffer.alloc(33);Buffer.from([137,80,78,71,13,10,26,10]).copy(png);png.writeUInt32BE(7,16);png.writeUInt32BE(5,20);
  const exif=Buffer.from('ffd8ffe1001e457869660000'+'4d4d002a00000008'+'0001'+'011200030000000100060000'+'ffc0000b080014000a01011100','hex');
  exif.writeUInt16BE(exif.indexOf(Buffer.from('ffc0','hex'))-4,4);
  const riff=(kind,body)=>Buffer.concat([Buffer.from('RIFF\0\0\0\0WEBP'+kind,'latin1'),Buffer.from(body,'hex'),Buffer.alloc(12)]);
  write('notes/写真 1.jpg',photo);write('notes/a.png',png);write('notes/turned.jpg',exif);write('shared/b.png',png);
  write('notes/x.webp',riff('VP8X','0a000000'+'00000000'+'630000'+'310000'));
  write('notes/text.png',Buffer.from('not an image'));
  const box=names=>names.map((n,i)=>'i'+i+': image src='+JSON.stringify(n)+' alt="x"').join('\n');
  const got=loadAssets(box(['写真 1.jpg','a.png','turned.jpg','x.webp']),{dir:notes});
  assert.deepEqual(got.problems,[]);
  assert.deepEqual(Object.values(got.assets).map(a=>[a.w,a.h]),[[camera.w,camera.h],[7,5],[20,10],[100,50]]);
  assert.ok(Object.values(got.assets).every(E.Orbfin.assetOK));
  assert.equal(got.assets['写真 1.jpg'].url,camera.url);
  assert.ok(E.Orbfin.render(box(['写真 1.jpg']),got.assets).includes(camera.url));
  // Nothing outside root is read, also not through a link.
  fs.symlinkSync(path.join(dir,'shared/b.png'),path.join(notes,'link.png'));
  const bad=loadAssets(box(['../shared/b.png',path.join(dir,'shared/b.png'),'link.png','https://example.com/a.png','file:///etc/hosts','none.png','text.png','.']),{dir:notes});
  assert.deepEqual(bad.assets,{});
  assert.equal(bad.problems.length,8);
  assert.equal(Object.keys(loadAssets(box(['../shared/b.png','link.png']),{dir:notes,root:dir}).assets).length,2);
  const flow='flowchart LR\n a --> b\n%% orbfin a image="a.png"\n%% orbfin p: image src="写真 1.jpg" shows b';
  assert.deepEqual(Object.keys(loadAssets(flow,{dir:notes,language:'mermaid'}).assets),['a.png','写真 1.jpg']);
}finally{fs.rmSync(dir,{recursive:true,force:true})}
proved('EMBED-03');

// The plugin replaces one renderer rule and leaves other languages alone.
const token=(info,content,attrs=null)=>({info,content,attrs,attrGet(k){return this.attrs?.find(a=>a[0]===k)?.[1]??null}});
const md={renderer:{rules:{fence:()=>'other'}}},asked=[];
E.markdownIt(md,{assets:(source,env)=>{asked.push(env.file);return {}}});
const draw=t=>md.renderer.rules.fence([t],0,{},{file:'n.md'},{});
assert.equal(draw(token('js','1')),'other');
assert.equal(draw(token('orbfinx','1')),'other');
const html=draw(token('orbfin','a: box "A"\n---\nb: box "B"',[['class','code-line'],['data-line','3']]));
assert.match(html,/^<div class="orbfin-figure code-line" data-line="3"><svg /);
assert.equal(html.match(/<svg /g).length,2);
assert.deepEqual(asked,['n.md']);
for(const [align,margin] of [['left','0 auto 0 0'],['center','0 auto'],['right','0 0 0 auto']])
  assert.match(draw(token('orbfin','slide size=[200,100] align='+align+'\na: box "A"')),new RegExp('<svg style="[^"]*;margin:'+margin+'" data-align="'+align+'" '));
assert.doesNotMatch(html,/margin:|data-align/);
assert.throws(()=>E.Orbfin.render('slide size=[200,100] align=top\na: box "A"'),/align=left/);
proved('EMBED-07');
const wrong=draw(token('orbfin','a: nothing "<img onerror=1>"'));
assert.match(wrong,/^<pre class="orbfin-error">/);
assert.ok(!wrong.includes('<img'));
assert.ok(E.annotated('flowchart LR\n  %% orbfin a icon=x')&&!E.annotated('flowchart LR\n%% orbfinx a'));

proved('EMBED-02');

// Every exported file is in the package and has types. Examples stay out.
const listed=f=>pkg.files.some(p=>path.matchesGlob?path.matchesGlob(f,p)||f.startsWith(p+'/'):true);
for(const [name,e] of Object.entries(pkg.exports))for(const f of typeof e==='string'?[e]:Object.values(e)){
  assert.ok(fs.existsSync(path.join(root,f)),name+' '+f);
  assert.ok(f==='./package.json'||listed(f.slice(2)),f+' is not in the package');
}
(async()=>{
  for(const [name,file] of [['orbfin','orbfin'],['orbfin/mermaid','mermaid'],['orbfin/embed','embed'],['orbfin/editor','editor'],['orbfin/node','node']]){
    const m=await import(name),d=fs.readFileSync(path.join(root,'types',file+'.d.ts'),'utf8');
    for(const k of Object.keys(m).filter(k=>k!=='default'&&k!=='module.exports'))
      assert.match(d,new RegExp('export declare (?:const|function) '+k+'\\b'),name+' has no type for '+k);
  }
  assert.equal(require('../integrations/vscode/package.json').version,pkg.version);
  proved('EMBED-04');
  console.log('Embedding passed: images from folders, markdown-it, package files and types.');
})().catch(e=>{console.error(e);process.exitCode=1});
