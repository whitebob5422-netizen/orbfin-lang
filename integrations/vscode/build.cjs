// Copy the parts of the library that the extension ships.
'use strict';
const fs=require('node:fs'),path=require('node:path');
const from=(...p)=>path.join(__dirname,'../..',...p),to=(...p)=>path.join(process.env.ORBFIN_LIB??path.join(__dirname,'lib'),...p);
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
const {buildSync}=require(path.join(modules,'esbuild')),options={absWorkingDir:modules,bundle:true,minify:true,nodePaths:[modules],legalComments:'none',logLevel:'warning',metafile:true};
const {metafile}=buildSync({metafile:true,absWorkingDir:modules,entryPoints:['note','block'].map(f=>path.join(__dirname,'src',f+'.js')),outdir:to(),bundle:true,minify:true,format:'iife',target:'es2022',nodePaths:[modules],legalComments:'none',logLevel:'warning'});
// The figures in an AI chat: the tool, and one page with everything that it draws with.
const tool=buildSync({...options,entryPoints:[from('integrations/mcp/server.mjs')],outfile:to('mcp/server.mjs'),format:'esm',platform:'node',target:'node20',banner:{js:"import{createRequire as orbfinRequire}from'node:module';import{dirname as orbfinFolder}from'node:path';import{fileURLToPath as orbfinPath}from'node:url';const require=orbfinRequire(import.meta.url),__dirname=orbfinFolder(orbfinPath(import.meta.url));"}});
const view=buildSync({...options,entryPoints:[from('integrations/mcp/view.mjs')],write:false,outdir:to('mcp'),format:'esm',target:'es2022'});
const script=(code,type='')=>'<script'+type+'>'+code.replace(/<\/script/gi,'<\\/script').replace(/<!--/g,'<\\!--')+'</script>\n';
fs.writeFileSync(to('mcp/figure.html'),'<!doctype html>\n<html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Orbfin</title><style>'+fs.readFileSync(from('dist/orbfin-embed.css'),'utf8')+
  'body{margin:0;padding:8px;font-family:system-ui,sans-serif}main{overflow-x:auto}main svg{cursor:zoom-in}main.large svg{cursor:zoom-out}</style></head><body><main></main>\n'+script('window.orbfinFigure=/*FIGURE*/null')+script(fs.readFileSync(mermaid,'utf8'))+script(fs.readFileSync(from('dist/orbfin-embed.js'),'utf8'))+script(view.outputFiles[0].text,' type="module"')+'</body></html>\n');
copy(from('skills/orbfin/SKILL.md'),'skills/orbfin/SKILL.md');
const inside=new Set([metafile,tool.metafile,view.metafile].flatMap(m=>Object.keys(m.inputs)).map(f=>f.match(/^((?:@[^/]+\/)?[^/.][^/]*)\//)?.[1]).filter(Boolean));
fs.writeFileSync(to('note-LICENSES.txt'),[...inside].sort().map(name=>{
  const at=path.join(modules,name),p=require(path.join(at,'package.json')),file=fs.readdirSync(at).find(f=>/^licen[sc]e/i.test(f));
  return p.name+' '+p.version+' ('+p.license+')\n'+(file?fs.readFileSync(path.join(at,file),'utf8').trim():'');
}).join('\n\n----\n')+'\n');
fs.writeFileSync(to('note.css'),fs.readFileSync(from('note/note.css'),'utf8')+fs.readFileSync(path.join(__dirname,'src/note.css'),'utf8'));
const version=require(from('package.json')).version;
if(require('./package.json').version!==version)throw Error('Set the extension version to '+version+'.');
