// Bundle the note editor for a page, with the licenses of what goes into it.
'use strict';
const fs=require('node:fs'),path=require('node:path');
module.exports=({modules,entries,out,globalName})=>{
  const {metafile}=require(path.join(modules,'esbuild')).buildSync({metafile:true,absWorkingDir:modules,entryPoints:entries,outdir:path.resolve(out),bundle:true,minify:true,format:'iife',globalName,target:'es2022',nodePaths:[modules],legalComments:'none',logLevel:'warning'});
  const inside=new Set(Object.keys(metafile.inputs).map(f=>f.match(/^((?:@[^/]+\/)?[^/.][^/]*)\//)?.[1]).filter(Boolean));
  fs.writeFileSync(path.join(out,'note-LICENSES.txt'),[...inside].sort().map(name=>{
    const at=path.join(modules,name),p=require(path.join(at,'package.json')),file=fs.readdirSync(at).find(f=>/^licen[sc]e/i.test(f));
    return p.name+' '+p.version+' ('+p.license+')\n'+(file?fs.readFileSync(path.join(at,file),'utf8').trim():'');
  }).join('\n\n----\n')+'\n');
};
