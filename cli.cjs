#!/usr/bin/env node
'use strict';
const fs=require('node:fs'),path=require('node:path');
const positional=[],extensions=[];
let core=false;
for(let i=2;i<process.argv.length;i++){
  const opt=process.argv[i];
  if(opt==='--core')core=true;
  else if(opt==='--extension'){
    const file=process.argv[++i];
    if(!file||file.startsWith('--'))throw Error('Expected a path after --extension.');
    extensions.push(file);
  }else if(opt.startsWith('--'))throw Error('Unknown option '+opt);
  else positional.push(opt);
}
let D=core?require('./dist/orbfin-core.cjs'):require('./dist/orbfin.cjs');
const [input,destination,assetFile]=positional;
const load=file=>JSON.parse(fs.readFileSync(file,'utf8'));
if(!input||!destination||positional.length>3){
  console.error('Usage: node cli.cjs INPUT.orbfin|FILE.orbfinpack.json NEW_OUTPUT_DIRECTORY [assets.json] [--core] [--extension FILE.json]');
  process.exitCode=2;
}else{
  let source,assets;
  if(/\.(?:orbfinpack|drawpack)\.json$/i.test(input)){
    if(assetFile)throw Error('An Orbfin pack already contains its assets.');
    if(fs.statSync(input).size>56000000)throw Error('The maximum Orbfin pack size is 56 MB.');
    const pack=load(input);
    if(!['orbfinpack','drawpack'].includes(pack?.format)||pack.version!==1||typeof pack.source!=='string'||D.pages(pack.source).length!==1||
      !pack.assets||typeof pack.assets!=='object'||Array.isArray(pack.assets)||Object.keys(pack.assets).length>500||
      !Object.values(pack.assets).every(D.assetOK)||!Object.hasOwn(pack,'extension'))throw Error('Invalid Orbfin pack.');
    assets=pack.assets;source=pack.source;
    if(pack.extension!==null)D=D.use(pack.extension);
  }else{
    const assetPath=assetFile||path.join(path.dirname(input),'assets.json');
    assets=assetFile||fs.existsSync(assetPath)?load(assetPath):{};
    source=fs.readFileSync(input,'utf8');
  }
  for(const file of extensions)D=D.use(load(file));
  const pages=D.pages(source);
  const results=pages.map((s,i)=>{
    try{
      if(!s)throw Error('Empty page');
      const report=D.describe(s,assets);
      for(const warning of report.warnings)console.warn('Page '+(i+1)+': '+warning);
      return {svg:D.render(s,assets),json:JSON.stringify(report,null,2)+'\n',orbfin:D.expand(s,assets)+'\n'};
    }catch(e){throw new Error('Page '+(i+1)+': '+e.message)}
  });
  fs.mkdirSync(destination);
  for(const [i,result] of results.entries()){
    for(const [ext,data] of Object.entries(result))fs.writeFileSync(path.join(destination,'page-'+String(i+1).padStart(2,'0')+'.'+ext),data,{flag:'wx'});
  }
  console.log(results.length+' pages rendered to '+destination);
}
