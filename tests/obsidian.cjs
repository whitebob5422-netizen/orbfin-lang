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
    registerDomEvent(){} addSettingTab(t){got.tabs++;Object.defineProperty(got,'tab',{value:t,configurable:true})}
  }
  const icons={},obsidian={Plugin,PluginSettingTab:class{constructor(app){this.app=app}},Setting:class{},Notice:class{},MarkdownRenderChild:class{},addIcon:(id,svg)=>{icons[id]=svg},getLanguage:()=>'ja',normalizePath:s=>s,editorInfoField:{},editorLivePreviewField:{}};
  const load=Module._load;
  Module._load=(name,...rest)=>name==='obsidian'?obsidian:/^@codemirror\/(state|view|commands|language)$/.test(name)?load(path.join(modules,name),...rest):load(name,...rest);
  const Main=require(path.join(out,'main.js')).default;
  globalThis.activeDocument={body:{classList:{contains:()=>false}}};
  const plugin=new Main();await plugin.onload();
  assert.deepEqual(got,{commands:['insert-figure','annotate-picture'],blocks:['orbfin'],events:['editor-menu','window-open','file-menu','css-change'],processors:1,editor:1,tabs:1});
  // Obsidian 1.13 and later ask for the settings as a list.
  const tab=got.tab,set=[];plugin.setMermaid=async on=>{set.push(on)};
  assert.deepEqual(tab.getSettingDefinitions().map(d=>[typeof d.name,d.control.type,d.control.key]),[['string','toggle','mermaid']]);
  await tab.setControlValue('mermaid',false);assert.deepEqual(set,[false]);delete got.tab;
  proved('OBSIDIAN-01');
  // The menu of a link to a video.
  const {EditorState}=require(path.join(modules,'@codemirror/state')),address='https://youtu.be/abcdefghijk';
  class Menu {
    items=[];addSeparator(){}
    addItem(f){const i={setTitle:t=>(i.title=t,i),setIcon:name=>(i.icon=name,i),setSection:()=>i,setChecked:on=>(i.on=on,i),onClick:run=>(i.run=run,i),setSubmenu:()=>i.sub=new Menu()};f(i);this.items.push(i)}
  }
  plugin.pictureAt=()=>null;plugin.insertOptions=()=>({locale:'ja'});
  const cm={state:EditorState.create({doc:address}),focus(){},dispatch(t){this.state=this.state.update(t).state}},menu=new Menu();
  plugin.fillMenu(menu,{cm});const looks=menu.items.find(i=>i.title==='動画の表示').sub.items;
  assert.deepEqual(looks.map(i=>[i.title,!!i.on]),[['リンクとサムネイル',false],['サムネイルだけ',false],['リンクだけ',true]]);
  assert.match(icons[menu.items.find(i=>i.title==='図を挿入').icon]??'',/^<path fill="currentColor" stroke="none" d="M[^"]+Z"\/>$/);
  proved('OBSIDIAN-04');
  looks[1].run();assert.match(cm.state.doc.toString(),/^\[!\[.*\]\(https:\/\/i\.ytimg\.com\/vi\/abcdefghijk\/mqdefault\.jpg\)\]\(https:\/\/youtu\.be\/abcdefghijk\)$/);
  assert.match(fs.readFileSync(path.join(out,'styles.css'),'utf8'),/\.note-grip-se\{/);
  const other=new Menu();plugin.fillMenu(other,{cm:{state:EditorState.create({doc:'文'})}});assert.ok(!other.items.some(i=>i.title==='動画の表示'));
  proved('OBSIDIAN-03');
  // The same plugin as a repository of its own, with Orbfin from a package.
  const own=path.join(out,'own'),built=path.join(out,'built');
  execFileSync(process.execPath,[path.join(dir,'standalone.cjs'),own],{stdio:'ignore'});
  fs.mkdirSync(path.join(own,'node_modules'));fs.symlinkSync(path.join(__dirname,'..'),path.join(own,'node_modules/orbfin'),'junction');
  execFileSync(process.execPath,[path.join(own,'build.cjs'),built],{env:{...process.env,NODE_PATH:[modules,mermaid].join(path.delimiter)},stdio:['ignore','ignore','inherit']});
  for(const f of ['manifest.json','styles.css'])assert.equal(fs.readFileSync(path.join(built,f),'utf8'),fs.readFileSync(path.join(out,f),'utf8'));
  assert.equal(typeof require(path.join(built,'main.js')).default,'function');
  const {version}=require('../package.json');assert.equal(require(path.join(own,'package.json')).dependencies.orbfin,version);assert.ok(require(path.join(own,'versions.json'))[version]);
  proved('OBSIDIAN-02');
  console.log('Obsidian plugin passed: bundle, commands, menus, blocks and settings.');
})().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>fs.rmSync(out,{recursive:true,force:true}));
