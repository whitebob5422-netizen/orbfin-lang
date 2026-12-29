// Copy the parts of the library that the extension ships.
'use strict';
const fs=require('node:fs'),path=require('node:path');
const from=(...p)=>path.join(__dirname,'../..',...p),to=(...p)=>path.join(__dirname,'lib',...p);
// Tests keep the packages in a folder of their own and name it here.
const modules=process.env.NOTE_MODULES??path.join(__dirname,'node_modules');
const mermaid=process.env.MERMAID_FILE??path.join(path.dirname(require.resolve('mermaid/package.json',{paths:[__dirname]})),'dist/mermaid.min.js');
fs.rmSync(to(),{recursive:true,force:true});
const copy=(a,b)=>{fs.mkdirSync(path.dirname(to(b)),{recursive:true});fs.copyFileSync(a,to(b))};
for(const f of ['dist/orbfin-embed.cjs','dist/orbfin-embed.css','dist/orbfin-editor.cjs','dist/orbfin-editor.js','dist/orbfin-editor.css','node/assets.cjs'])copy(from(f),f);
for(const f of ['panel.js','panel.css','block.css'])copy(path.join(__dirname,'src',f),f);
copy(mermaid,'mermaid.min.js');
copy(path.join(path.dirname(mermaid),'../LICENSE'),'mermaid-LICENSE.txt');
// The preview loads scripts asynchronously. One file keeps their order.
fs.writeFileSync(to('preview.js'),fs.readFileSync(from('dist/orbfin-embed.js'),'utf8')+fs.readFileSync(path.join(__dirname,'src/preview.js'),'utf8'));
const {metafile}=require(path.join(modules,'esbuild')).buildSync({metafile:true,absWorkingDir:modules,entryPoints:['note','block'].map(f=>path.join(__dirname,'src',f+'.js')),outdir:to(),bundle:true,minify:true,format:'iife',target:'es2022',nodePaths:[modules],legalComments:'none',logLevel:'warning'});
const inside=new Set(Object.keys(metafile.inputs).map(f=>f.match(/^((?:@[^/]+\/)?[^/.][^/]*)\//)?.[1]).filter(Boolean));
fs.writeFileSync(to('note-LICENSES.txt'),[...inside].sort().map(name=>{
  const at=path.join(modules,name),p=require(path.join(at,'package.json')),file=fs.readdirSync(at).find(f=>/^licen[sc]e/i.test(f));
  return p.name+' '+p.version+' ('+p.license+')\n'+(file?fs.readFileSync(path.join(at,file),'utf8').trim():'');
}).join('\n\n----\n')+'\n');
fs.writeFileSync(to('note.css'),fs.readFileSync(from('note/note.css'),'utf8')+fs.readFileSync(path.join(__dirname,'src/note.css'),'utf8'));
const version=require(from('package.json')).version;
if(require('./package.json').version!==version)throw Error('Set the extension version to '+version+'.');
