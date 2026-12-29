// The Obsidian plugin without Obsidian: bundle it as for a release and start it
// against a small stand-in. Drawing and editing are those of tests/editor-note.cjs.
'use strict';
const proved=require('./proof.cjs');
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),Module=require('node:module');
const {execFileSync}=require('node:child_process'),{install,noteModules}=require('./mermaid-versions.cjs');
const dir=path.join(__dirname,'../integrations/obsidian'),out=fs.mkdtempSync(path.join(os.tmpdir(),'orbfin-obsidian-'));
const wanted=require(path.join(dir,'package.json')).dependencies.mermaid,modules=noteModules();
const mermaid=path.resolve(path.dirname(install(wanted).file),'../..');
(async()=>{
  execFileSync(process.execPath,[path.join(dir,'build.cjs'),out],{env:{...process.env,NODE_PATH:[modules,mermaid].join(path.delimiter)},stdio:['ignore','ignore','inherit']});
  assert.deepEqual(fs.readdirSync(out).sort(),['main.js','manifest.json','styles.css']);
  assert.equal(JSON.parse(fs.readFileSync(path.join(out,'manifest.json'),'utf8')).id,'orbfin');
  const got={commands:[],blocks:[],events:[],processors:0,editor:0,tabs:0};
  class Plugin {
    app={workspace:{on:name=>name}};
    async loadData(){return null}
    addCommand(c){got.commands.push(c.id)}
    registerMarkdownCodeBlockProcessor(name){got.blocks.push(name)}
    registerMarkdownPostProcessor(){got.processors++}
    registerEditorExtension(e){assert.ok(e.length,'nothing for the editor');got.editor++}
    registerEvent(name){got.events.push(name)}
    registerDomEvent(){} addSettingTab(){got.tabs++}
  }
  const obsidian={Plugin,PluginSettingTab:class{},Setting:class{},Notice:class{},MarkdownRenderChild:class{},getLanguage:()=>'ja',normalizePath:s=>s,editorInfoField:{},editorLivePreviewField:{}};
  const load=Module._load;
  Module._load=(name,...rest)=>name==='obsidian'?obsidian:/^@codemirror\/(state|view|commands)$/.test(name)?load(path.join(modules,name),...rest):load(name,...rest);
  const Main=require(path.join(out,'main.js')).default;
  globalThis.document={body:{classList:{contains:()=>false}}};
  const plugin=new Main();await plugin.onload();
  assert.deepEqual(got,{commands:['insert-figure','annotate-picture'],blocks:['orbfin'],events:['editor-menu','file-menu','css-change'],processors:1,editor:1,tabs:1});
  proved('OBSIDIAN-01');
  console.log('Obsidian plugin passed: bundle, commands, menus, blocks and settings.');
})().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>fs.rmSync(out,{recursive:true,force:true}));
