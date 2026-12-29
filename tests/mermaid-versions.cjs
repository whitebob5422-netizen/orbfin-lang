// Packages from npm for the browser tests, cached in node_modules/.cache.
'use strict';
const {execFileSync}=require('node:child_process'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..');
const known=['11.17.2','12.4.1','13.0.0'];
const npm=(...args)=>execFileSync('npm',args,{encoding:'utf8',shell:process.platform==='win32'});
function install(spec) {
  if(!/^[\w.^~-]+$/.test(spec))throw Error('Expected a version or a tag: '+spec);
  const listed=JSON.parse(npm('view','mermaid@'+spec,'version','--json'));
  const version=Array.isArray(listed)?listed.at(-1):listed;
  const dir=path.join(root,'node_modules/.cache/orbfin-mermaid',version),file=path.join(dir,'node_modules/mermaid/dist/mermaid.min.js');
  if(!fs.existsSync(file)){
    fs.mkdirSync(dir,{recursive:true});
    fs.writeFileSync(path.join(dir,'package.json'),'{"private":true}');
    npm('install','--prefix',dir,'--ignore-scripts','--no-audit','--no-fund','--no-save','mermaid@'+version);
  }
  return {version,file};
}
// CodeMirror as plain modules: the files and an import map for a page.
function codeMirror(base) {
  const dir=path.join(root,'node_modules/.cache/orbfin-codemirror'),modules=path.join(dir,'node_modules'),imports={};
  if(!fs.existsSync(path.join(modules,'@codemirror/view'))){
    fs.mkdirSync(dir,{recursive:true});
    fs.writeFileSync(path.join(dir,'package.json'),'{"private":true}');
    npm('install','--prefix',dir,'--ignore-scripts','--no-audit','--no-fund','--no-save','@codemirror/state@6','@codemirror/view@6','@codemirror/commands@6');
  }
  for(const a of fs.readdirSync(modules).filter(n=>n[0]!=='.'))for(const name of a[0]==='@'?fs.readdirSync(path.join(modules,a)).map(b=>a+'/'+b):[a]){
    const p=JSON.parse(fs.readFileSync(path.join(modules,name,'package.json'),'utf8')),e=p.exports?.import??p.exports?.['.']?.import??p.module??p.main;
    imports[name]=base+path.posix.join(name,typeof e==='string'?e:e.default);
  }
  return {modules,imports};
}
// What the VS Code extension bundles: its packages, without the packaging tool.
function noteModules() {
  const wanted=Object.entries(require('../integrations/vscode/package.json').devDependencies).filter(([n])=>!/vsce|^mermaid$/.test(n)).map(([n,v])=>n+'@'+v);
  // Packages already installed in the extension are the ones that ship. Beside a second copy, CodeMirror fails.
  const own=path.join(root,'integrations/vscode/node_modules');
  if(wanted.every(w=>{const at=w.lastIndexOf('@'),f=path.join(own,w.slice(0,at),'package.json');return fs.existsSync(f)&&JSON.parse(fs.readFileSync(f,'utf8')).version===w.slice(at+1)}))return own;
  const dir=path.join(root,'node_modules/.cache/orbfin-note'),mark=path.join(dir,'installed.txt');
  if(!fs.existsSync(mark)||fs.readFileSync(mark,'utf8')!==wanted.join('\n')){
    fs.mkdirSync(dir,{recursive:true});
    fs.writeFileSync(path.join(dir,'package.json'),'{"private":true}');
    npm('install','--prefix',dir,'--ignore-scripts','--no-audit','--no-fund','--no-save',...wanted);
    fs.writeFileSync(mark,wanted.join('\n'));
  }
  return path.join(dir,'node_modules');
}
module.exports={known,install,codeMirror,noteModules};
