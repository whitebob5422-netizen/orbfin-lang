// Put the page where people try Orbfin into a folder.
//   node site/build.cjs FOLDER [mermaid.min.js]
'use strict';
const fs=require('node:fs'),path=require('node:path');
const [out,file]=process.argv.slice(2);
if(!out){console.error('Usage: node site/build.cjs FOLDER [mermaid.min.js]');process.exit(2)}
const {install,known,noteModules}=require('../tests/mermaid-versions.cjs');
const bundleNote=require('../integrations/bundle-note.cjs');
const mermaid=file??install(known.at(-1)).file,root=path.join(__dirname,'..');
fs.mkdirSync(path.join(out,'images'),{recursive:true});
const copy=(from,to)=>fs.copyFileSync(from,path.join(out,to));
for(const f of ['index.html','style.css','examples.js','app.js'])copy(path.join(__dirname,f),f);
for(const f of ['settings.png','social.png'])copy(path.join(__dirname,'images',f),'images/'+f);
copy(path.join(root,'integrations/vscode/media/icon.png'),'images/icon.png');
copy(path.join(root,'dist/orbfin-editor.css'),'orbfin-editor.css');copy(path.join(root,'note/note.css'),'note.css');
bundleNote({modules:noteModules(),entries:[path.join(__dirname,'orbfin-note.js')],out,globalName:'OrbfinNote'});
copy(mermaid,'mermaid.min.js');
copy(path.join(path.dirname(mermaid),'../LICENSE'),'mermaid-LICENSE.txt');
