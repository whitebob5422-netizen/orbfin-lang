// Collect the add-in in site/, ready for any static HTTPS host.
//   node build.cjs                          for GitHub Pages of this repository
//   node build.cjs https://localhost:3000   for another address
//   node build.cjs <address> <folder>       into another folder
'use strict';
const fs=require('node:fs'),path=require('node:path');
const base=(process.argv[2]||'https://whitebob5422-netizen.github.io/orbfin-lang/powerpoint').replace(/\/$/,'');
if(!/^https:\/\/[^\s"<>&]+$/.test(base))throw Error('PowerPoint needs an https address: '+base);
const from=(...p)=>path.join(__dirname,...p),site=path.resolve(process.argv[3]??from('site'));
// Only a folder that this script made is emptied.
if(fs.existsSync(site)&&fs.readdirSync(site).length&&!fs.existsSync(path.join(site,'manifest.xml')))throw Error('Not empty: '+site);
fs.rmSync(site,{recursive:true,force:true});fs.mkdirSync(site,{recursive:true});
for(const f of [...fs.readdirSync(from('src')).map(f=>'src/'+f),...fs.readdirSync(from('icons')).filter(f=>f.endsWith('.png')).map(f=>'icons/'+f),'index.html','../../dist/orbfin-editor.js','../../dist/orbfin-editor.css'])
  fs.copyFileSync(from(f),path.join(site,path.basename(f)));
const mermaid=process.env.MERMAID_FILE??path.join(path.dirname(require.resolve('mermaid/package.json',{paths:[__dirname]})),'dist/mermaid.min.js');
fs.copyFileSync(mermaid,path.join(site,'mermaid.min.js'));
const license=path.join(path.dirname(mermaid),'../LICENSE');
if(fs.existsSync(license))fs.copyFileSync(license,path.join(site,'mermaid-LICENSE.txt'));
fs.writeFileSync(path.join(site,'manifest.xml'),fs.readFileSync(from('manifest.xml'),'utf8').replaceAll('{{BASE}}',base).replaceAll('{{ORIGIN}}',new URL(base).origin));
console.log('Built '+site+' for '+base);
