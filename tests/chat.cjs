// The tool that shows figures in an AI chat: the real server over stdio, and
// its page in a frame that a chat with MCP Apps would give it.
'use strict';
const proved=require('./proof.cjs');
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),{execFileSync,spawn}=require('node:child_process'),{fileURLToPath}=require('node:url');
const {chromium}=require('playwright'),{install,noteModules}=require('./mermaid-versions.cjs');
const root=path.resolve(__dirname,'..'),modules=noteModules(),temp=fs.mkdtempSync(path.join(os.tmpdir(),'orbfin-chat-'));
// Another test may be building the extension at the same time, so this one builds into a folder of its own.
execFileSync(process.execPath,[path.join(root,'integrations/vscode/build.cjs')],{env:{...process.env,NOTE_MODULES:modules,MERMAID_FILE:install('13.0.0').file,ORBFIN_LIB:temp}});
const host=require(path.join(modules,'esbuild')).buildSync({stdin:{resolveDir:root,contents:`
  import {AppBridge,PostMessageTransport} from '@modelcontextprotocol/ext-apps/app-bridge';
  window.mount=(html,input,result,theme)=>{
    const frame=document.createElement('iframe');frame.setAttribute('sandbox','allow-scripts');frame.style.cssText='width:700px;height:40px;border:0';document.body.replaceChildren(frame);
    const bridge=new AppBridge(null,{name:'test',version:'1'},{updateModelContext:{text:{}}},{hostContext:{theme}});window.told=[];
    bridge.onsizechange=({height})=>{if(height)frame.style.height=height+'px'};
    bridge.onupdatemodelcontext=async p=>{told.push(p.content[0].text);return {}};
    bridge.oninitialized=async()=>{await bridge.sendToolInput({arguments:input});await bridge.sendToolResult(result)};
    bridge.connect(new PostMessageTransport(frame.contentWindow,frame.contentWindow));frame.srcdoc=html;
  }`},bundle:true,write:false,format:'iife',absWorkingDir:modules,nodePaths:[modules],logLevel:'warning'}).outputFiles[0].text;

const running=[];let browser;
async function connect(ui) {
  const child=spawn(process.execPath,[path.join(temp,'mcp/server.mjs')],{stdio:['pipe','pipe','inherit'],env:{...process.env,TMPDIR:temp,TEMP:temp,TMP:temp}}),waiting=new Map();let rest='',serial=0;running.push(child);
  child.stdout.on('data',d=>{rest+=d;const lines=rest.split('\n');rest=lines.pop();for(const l of lines){const m=JSON.parse(l);waiting.get(m.id)?.(m)}});
  const send=m=>child.stdin.write(JSON.stringify({jsonrpc:'2.0',...m})+'\n');
  const ask=(method,params)=>new Promise((done,fail)=>{const id=++serial;waiting.set(id,m=>m.error?fail(Error(m.error.message)):done(m.result));send({id,method,params})});
  await ask('initialize',{protocolVersion:'2025-11-25',clientInfo:{name:'test',version:'1'},capabilities:ui?{extensions:{'io.modelcontextprotocol/ui':{mimeTypes:['text/html;profile=mcp-app']}}}:{}});
  send({method:'notifications/initialized'});
  return {ask,show:args=>ask('tools/call',{name:'show_figure',arguments:args})};
}
const flow={language:'mermaid',source:'flowchart LR\n  a[申請] --> b{在庫あり?}\n  b --> c[予約待ち]\n%% orbfin a icon=user\n%% orbfin n1: note "入荷したら連絡" labels c color=red'};
const photo={language:'orbfin',folder:path.join(root,'integrations/vscode/sample'),source:'figure annotation "カメラ"\nphoto: image src="camera.jpg" alt="カメラ" size=[900,600]\nn1: note "均等に締める" labels photo at=[74%,48%]'};

(async()=>{
  const chat=await connect(true),{tools}=await chat.ask('tools/list'),uri=tools[0]._meta.ui.resourceUri;
  assert.deepEqual(tools.map(t=>[t.name,t.annotations.readOnlyHint]),[['show_figure',true]]);
  const {contents:[page]}=await chat.ask('resources/read',{uri});
  assert.equal(page.mimeType,'text/html;profile=mcp-app');

  browser=await chromium.launch();
  const tab=await browser.newPage({viewport:{width:760,height:700}}),errors=[];
  tab.on('pageerror',e=>errors.push(e.message));await tab.setContent('<body></body>');await tab.addScriptTag({content:host});
  const mount=async(args,theme='light')=>{
    const result=await chat.show(args);assert.ok(!result.isError,result.content[0].text);
    await tab.evaluate(a=>mount(...a),[page.text,args,result,theme]);
    const frame=await (await tab.waitForSelector('iframe')).contentFrame();await frame.waitForSelector('main[data-drawn]');
    return {frame,result,words:await frame.locator('main svg').first().textContent()};
  };
  const a=await mount(flow,'dark');
  assert.match(a.words,/申請/);assert.match(a.words,/入荷したら連絡/);assert.match(a.result.content[0].text,/The user sees the figure/);
  assert.equal(await a.frame.locator('html').getAttribute('data-theme'),'dark');
  // The frame grows to the figure, and a click shows the figure at its own size.
  await tab.waitForFunction(()=>document.querySelector('iframe').clientHeight>80);
  await a.frame.locator('main svg').first().click({position:{x:4,y:4}});assert.equal(await a.frame.locator('main.large').count(),1);
  const b=await mount(photo);
  assert.match(b.words,/均等に締める/);assert.match(await b.frame.locator('main svg image').first().getAttribute('xlink:href'),/^data:image\/jpeg/);
  // The model reads content and structuredContent. The picture is in neither.
  assert.ok(JSON.stringify({...b.result,_meta:null}).length<1000);
  // A note to a part that is not there only shows once the diagram is drawn.
  await mount({language:'mermaid',source:'flowchart LR\n  a --> b\n%% orbfin n1: note "x" labels zz'});
  await tab.waitForFunction(()=>told.length);assert.match(await tab.evaluate(()=>told[0]),/Line 3: No part zz/);

  for(const [args,reason] of [[{language:'orbfin',source:'figure x "a"'},/Correct it.+Line 1/],[{...photo,folder:undefined},/absolute path/],[{...photo,folder:'sample'},/absolute path/],[{...photo,folder:path.join(temp,'none')},/does not exist/],
    [{...photo,source:photo.source.replace('camera.jpg','none.jpg')},/none\.jpg: file not found/],[{...photo,source:photo.source.replace('camera.jpg','../package.json')},/outside/]]){
    const r=await chat.show(args);assert.ok(r.isError);assert.match(r.content[0].text,reason);
  }
  assert.match((await chat.show({language:'mermaid',source:'flowchart LR\n  a --> b\n%% orbfin n1: note x labels a'})).content[0].text,/Check these lines: Line 3/);
  proved('AI-02');

  const text=(await (await connect(false)).show({...photo,source:photo.source.replace('均等に締める',()=>'</script>$&')})).content[0].text;
  const file=fileURLToPath(/file:\S+/.exec(text)[0]);assert.ok(fs.realpathSync(file).startsWith(fs.realpathSync(temp)));
  await tab.goto(/file:\S+/.exec(text)[0]);await tab.waitForSelector('main[data-drawn=yes]');
  assert.ok((await tab.locator('main svg').first().textContent()).includes('</script>$&'));
  assert.deepEqual(errors,[]);
  proved('AI-03');console.log('The chat tool passed: a diagram, a photograph, 8 mistakes and the page for other chats.');
})().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{running.forEach(c=>c.kill());await browser?.close();fs.rmSync(temp,{recursive:true,force:true})});
