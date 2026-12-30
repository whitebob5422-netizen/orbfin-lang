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
for(const f of ['index.html','style.css','words.js','examples.js','app.js'])copy(path.join(__dirname,f),f);
for(const f of ['settings.png','social.png'])copy(path.join(__dirname,'images',f),'images/'+f);
copy(path.join(root,'integrations/vscode/media/icon.png'),'images/icon.png');
copy(path.join(root,'dist/orbfin-editor.css'),'orbfin-editor.css');copy(path.join(root,'note/note.css'),'note.css');
bundleNote({modules:noteModules(),entries:[path.join(__dirname,'orbfin-note.js')],out,globalName:'OrbfinNote'});
copy(mermaid,'mermaid.min.js');
copy(path.join(path.dirname(mermaid),'../LICENSE'),'mermaid-LICENSE.txt');

// The Japanese page is its own address with its words in the HTML, and the
// site map names both pages. Search engines find them this way.
const home='https://whitebob5422-netizen.github.io/orbfin-lang/',words=require('node:vm').runInNewContext(fs.readFileSync(path.join(__dirname,'words.js'),'utf8')+';JAPANESE');
const safe=s=>s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/"/g,'&quot;');
let page=fs.readFileSync(path.join(__dirname,'index.html'),'utf8');
const swap=(from,to)=>{const next=page.replace(from,to);if(next===page)throw Error('site/index.html has no '+from);page=next};
const title=page.match(/<title>(.*)<\/title>/)[1];
swap('<html lang="en">',`<html lang="ja" data-title="${title}">`);
swap(/<title>.*<\/title>/,()=>`<title>${safe(words.documentTitle)}</title>`);
for(const [name,text] of [['name="description"',words.description],['property="og:title"',words.title],['property="og:description"',words.description],['property="og:url"',home+'ja/']])swap(RegExp(`(<meta ${name} content=")[^"]*`),(_,start)=>start+safe(text));
swap(`<link rel="canonical" href="${home}">`,`<link rel="canonical" href="${home}ja/">`);
swap(/<a id="language".*?<\/a>/,'<a id="language" href="../?lang=en" lang="en" hreflang="en">English</a>');
page=page.replace(/ data-t="(\w+)">([^<]*)</g,(_,key,text)=>{if(!words[key])throw Error('No Japanese for '+key);return ` data-t="${key}" data-en="${text.replace(/"/g,'&quot;')}">${safe(words[key])}<`});
page=page.replace(/(src|href)="(?!https?:|\.|#)/g,'$1="../');
fs.mkdirSync(path.join(out,'ja'),{recursive:true});fs.writeFileSync(path.join(out,'ja/index.html'),page);
fs.writeFileSync(path.join(out,'sitemap.xml'),`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${['','ja/'].map(p=>`<url><loc>${home}${p}</loc></url>\n`).join('')}</urlset>\n`);
