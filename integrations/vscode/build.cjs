// Copy the parts of the library that the extension ships.
'use strict';
const fs=require('node:fs'),path=require('node:path');
const from=(...p)=>path.join(__dirname,'../..',...p),to=(...p)=>path.join(__dirname,'lib',...p);
fs.rmSync(to(),{recursive:true,force:true});
for(const [a,b] of [['dist/orbfin-embed.cjs','dist/orbfin-embed.cjs'],['dist/orbfin-embed.css','dist/orbfin-embed.css'],['node/assets.cjs','node/assets.cjs']]){
  fs.mkdirSync(path.dirname(to(b)),{recursive:true});
  fs.copyFileSync(from(a),to(b));
}
// The preview loads scripts asynchronously. One file keeps their order.
fs.writeFileSync(to('preview.js'),fs.readFileSync(from('dist/orbfin-embed.js'),'utf8')+fs.readFileSync(path.join(__dirname,'preview.js'),'utf8'));
const version=require(from('package.json')).version;
if(require('./package.json').version!==version)throw Error('Set the extension version to '+version+'.');
