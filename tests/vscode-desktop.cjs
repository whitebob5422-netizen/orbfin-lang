// The extension in the real desktop VS Code, with the real clipboard: every way
// to put a picture into a note. Not part of npm test, because it needs a VS Code.
//   ORBFIN_CODE=<Code.exe or code> ORBFIN_VSIX=<orbfin-x.y.z.vsix> node tests/vscode-desktop.cjs
// On Linux without a screen, start it with xvfb-run.
'use strict';
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),{execFileSync}=require('node:child_process'),{_electron}=require('playwright');
const code=process.env.ORBFIN_CODE,vsix=process.env.ORBFIN_VSIX,windows=process.platform==='win32';
if(!code||!vsix)throw Error('Set ORBFIN_CODE and ORBFIN_VSIX.');
const temp=fs.mkdtempSync(path.join(os.tmpdir(),'orbfin-desktop-')),notes=path.join(temp,'メモ 帳'),shots=process.env.ORBFIN_SHOTS;
fs.mkdirSync(notes);fs.mkdirSync(path.join(temp,'user','User'),{recursive:true});if(shots)fs.mkdirSync(shots,{recursive:true});
fs.writeFileSync(path.join(temp,'user','User','settings.json'),JSON.stringify({'telemetry.telemetryLevel':'off','update.mode':'none','workbench.startupEditor':'none','security.workspace.trust.enabled':false,
  // Menus and questions that a test can press.
  'window.menuStyle':'custom','window.dialogStyle':'custom','files.autoSave':'afterDelay','files.autoSaveDelay':100,'orbfin.language':'en','workbench.secondarySideBar.defaultVisibility':'hidden'}));
const env={...process.env};delete env.ELECTRON_RUN_AS_NODE;
const places=['--user-data-dir='+path.join(temp,'user'),'--extensions-dir='+path.join(temp,'extensions'),...(process.platform==='linux'?['--no-sandbox','--disable-gpu']:[])];
{
  // The command line of VS Code. Its folder has the name of the version in some builds.
  const root=path.dirname(code),cli=[root,...fs.readdirSync(root).map(d=>path.join(root,d))].map(d=>path.join(d,'resources','app','out','cli.js')).find(f=>fs.existsSync(f));
  execFileSync(code,[cli,...places,'--install-extension',path.resolve(vsix)],{env:{...env,ELECTRON_RUN_AS_NODE:'1'},stdio:'inherit'});
}
const icon=path.join(__dirname,'../integrations/vscode/media/icon.png'),png=path.join(temp,'my picture.png'),gif=path.join(temp,'moving.gif');
fs.copyFileSync(icon,png);fs.writeFileSync(gif,Buffer.from('R0lGODlhAQABAIAAAP8AAP///yH5BAAAAAAALAAAAAABAAEAAAICRAEAOw==','base64'));
const text='# One\n\ntext\n\nlast\n',fence='```',shape='# One\n\n'+fence+'orbfin\nfigure layout "F"\nslide size=[600,300]\ns1: box "Box" at=[300,150] size=[140,70]\n'+fence+'\n\nlast\n',flow='# One\n\n'+fence+'mermaid\nflowchart LR\n  a[One] --> b[Two]\n'+fence+'\n\nlast\n';
// ORBFIN_PART=2/3 runs every third case, from the second on.
const [part,parts]=(process.env.ORBFIN_PART??'1/1').split('/').map(Number);
let failed=0,serial=0,count=0;
setTimeout(()=>{console.error('FAILED: stopped after 5 minutes.');process.exit(1)},300000).unref();
(async()=>{
  const app=await _electron.launch({executablePath:code,args:[...places,'--skip-welcome','--skip-release-notes','--disable-workspace-trust',notes],env,timeout:90000});
  const page=await app.firstWindow();page.setDefaultTimeout(8000);await page.waitForSelector('.monaco-workbench',{timeout:90000});await page.waitForTimeout(5000);
  // The dialog of the system stops everything until a person answers. Here the answer is always the same file.
  await app.evaluate(({dialog},f)=>{dialog.showOpenDialog=async()=>({canceled:false,filePaths:[f]})},png);
  console.log('VS Code '+await app.evaluate(({app})=>app.getVersion())+' on '+process.platform);
  const copyPicture=()=>app.evaluate(({clipboard,nativeImage},f)=>{clipboard.clear();clipboard.writeImage(nativeImage.createFromPath(f))},png);
  const copyText=()=>app.evaluate(({clipboard})=>{clipboard.clear();clipboard.writeText('pasted words')});
  const copyFile=f=>windows?execFileSync('powershell',['-NoProfile','-STA','-Command',"Set-Clipboard -Path '"+f+"'"]):app.evaluate(({clipboard},f)=>{clipboard.clear();clipboard.writeBuffer('text/uri-list',Buffer.from('file://'+encodeURI(f)+'\r\n'))},f);
  const until=async(test,what)=>{for(let i=0;i<60;i++){const r=await test();if(r)return r;await page.waitForTimeout(100)}throw Error(what)};
  // Pages of tabs behind stay alive, and only their outer frame is hidden.
  const inSight=async f=>{for(;f.parentFrame();f=f.parentFrame())if(!await (await f.frameElement()).isVisible())return false;return true};
  const frame=selector=>until(async()=>{for(const f of page.frames())try{const l=f.locator(selector).first();if(await l.count()&&await l.isVisible()&&await inSight(f))return f}catch{}},'no page with '+selector);
  const run=async(name,start,act,check)=>{
    if(count++%parts!==part-1)return;
    const file='n'+String(serial++).padStart(2,'0')+'.md',at=path.join(notes,file);fs.writeFileSync(at,start);let problem='';
    try{
      await page.waitForTimeout(700);await page.keyboard.press('Control+p');await page.waitForTimeout(300);await page.keyboard.type(file);
      await page.locator('.quick-input-list .monaco-list-row',{hasText:file}).first().waitFor();await page.waitForTimeout(200);await page.keyboard.press('Enter');
      await page.locator('.tab.active',{hasText:file}).waitFor();await page.waitForTimeout(500);
      await act({file,note:async()=>{await page.keyboard.press('Control+Alt+o');return frame('.orbfin-note')},preview:async()=>{await page.keyboard.press('Control+k');await page.waitForTimeout(100);await page.keyboard.press('v');const f=await frame('.markdown-body');await page.waitForTimeout(800);return f}});
      let now='';
      await until(async()=>{
        now=fs.readFileSync(at,'utf8');return check(now);
      },'').catch(()=>{throw Error('the note is\n'+now)});
      for(const [,name] of now.matchAll(/src="([^"]+)"/g))if(!(fs.statSync(path.join(notes,name)).size>50))throw Error(name+' is empty');
    }catch(e){problem=e.message;failed++}
    if(shots)await page.screenshot({path:path.join(shots,file+'.png')}).catch(()=>{});
    console.log((problem?'FAILED ':'ok     ')+name+(problem?': '+problem:''));
    await page.keyboard.press('Escape');await page.waitForTimeout(300);
    for(let i=0;i<4&&await page.locator('.tab').count();i++){
      // The page that has the keys may close before it answers this one.
      await Promise.race([page.keyboard.press('Control+F4').catch(()=>{}),new Promise(done=>setTimeout(done,2000))]);await page.waitForTimeout(250);
    }
  };
  const line=(f,words='text')=>f.locator('.cm-line',{hasText:words}).first(),press=async(f,...labels)=>{for(const l of labels)await f.locator('.orbfin-menu button',{hasText:l}).first().click()};
  const stage=f=>f.locator('.orbfin-stage svg').first(),corner={position:{x:20,y:20}},figures=s=>s.match(/```(orbfin|mermaid)/g)?.length??0,picture=s=>/image src="images\/[^"]+"/.test(s);
  const below=s=>picture(s)&&s.indexOf('image src')>s.indexOf('text')&&s.indexOf('image src')<s.indexOf('last');
  // The Orbfin editor.
  await run('Ctrl+V in the text',text,async o=>{await copyPicture();const f=await o.note();await line(f).click();await page.keyboard.press('Control+v')},below);
  await run('Paste in the menu, picture',text,async o=>{await copyPicture();const f=await o.note();await line(f).click({button:'right'});await press(f,'Paste')},below);
  await run('Paste in the menu, copied file',text,async o=>{await copyFile(png);const f=await o.note();await line(f).click({button:'right'});await press(f,'Paste')},s=>below(s)&&/my-picture/.test(s));
  await run('Paste in the menu, GIF file',text,async o=>{await copyFile(gif);const f=await o.note();await line(f).click({button:'right'});await press(f,'Paste')},s=>below(s)&&/moving[^"]*\.png/.test(s));
  await run('Paste in the menu, text',text,async o=>{await copyText();const f=await o.note();await line(f).click();await page.keyboard.press('End');await line(f).click({button:'right'});await press(f,'Paste')},s=>/pasted words/.test(s)&&!picture(s));
  await run('Ctrl+V, text',text,async o=>{await copyText();const f=await o.note();await line(f).click();await page.keyboard.press('Control+v')},s=>s.split('pasted words').length===2);
  await run('Paste in the menu, empty clipboard says so',text,async o=>{await app.evaluate(({clipboard})=>clipboard.clear());const f=await o.note();await line(f).click({button:'right'});await press(f,'Paste');await page.locator('.notification-list-item-message',{hasText:'no text or picture'}).waitFor()},s=>s===text);
  await run('Annotated picture in the menu',text,async o=>{const f=await o.note();await line(f).click({button:'right'});await press(f,'Insert figure');const [c]=await Promise.all([page.waitForEvent('filechooser'),press(f,'Annotated picture')]);await c.setFiles(png)},below);
  await run('Ctrl+V on a figure',shape,async o=>{await copyPicture();const f=await o.note();await stage(f).click(corner);await page.keyboard.press('Control+v')},s=>picture(s)&&figures(s)===1);
  await run('Ctrl+V on a Mermaid part',flow,async o=>{await copyPicture();const f=await o.note();await f.locator('.orbfin-stage .node').first().click();await page.keyboard.press('Control+v')},s=>picture(s)&&figures(s)===1&&/shows a\b/.test(s));
  await run('Ctrl+V beside the parts of a Mermaid figure',flow,async o=>{await copyPicture();const f=await o.note();await stage(f).click({position:{x:3,y:3}});await page.keyboard.press('Control+v')},s=>picture(s)&&figures(s)===2);
  // The panel beside the text.
  const panel=async()=>{await page.locator('.codelens-decoration a',{hasText:'Edit with the mouse'}).first().click();const f=await frame('#hint');await stage(f).waitFor();await page.waitForTimeout(400);return f};
  await run('Panel: Ctrl+V on a figure',shape,async()=>{await copyPicture();const f=await panel();await stage(f).click(corner);await page.keyboard.press('Control+v')},s=>picture(s)&&figures(s)===1);
  await run('Panel: Ctrl+V on a Mermaid part',flow,async()=>{await copyPicture();const f=await panel();await f.locator('.orbfin-stage .node').first().click();await page.keyboard.press('Control+v')},s=>picture(s)&&figures(s)===1&&/shows a\b/.test(s));
  // The Markdown preview.
  const menu=(...labels)=>(async()=>{for(const l of labels){const i=page.locator('.monaco-menu .action-item',{hasText:l}).first();await i.waitFor();await page.waitForTimeout(400);await i.hover();await page.waitForTimeout(150);await page.keyboard.press('Enter')}})();
  await run('Preview: Paste a Picture in the menu',text,async o=>{await copyPicture();const f=await o.preview();await f.locator('p',{hasText:'text'}).click({button:'right'});await menu('Paste a Picture');await frame('.orbfin-note')},below);
  await run('Preview: Ctrl+V',text,async o=>{await copyPicture();const f=await o.preview();await f.locator('p',{hasText:'text'}).click();await page.keyboard.press('Control+v');await frame('.orbfin-note')},picture);
  await run('Preview beside the Orbfin editor: Ctrl+V',text,async o=>{await copyPicture();const e=await o.note();await line(e).click();await page.locator('.editor-actions a.codicon-open-preview').first().click();const f=await frame('.markdown-body');await page.waitForTimeout(800);await f.locator('p',{hasText:'text'}).click();await page.keyboard.press('Control+v')},below);
  await run('Preview: Insert a Picture in the menu',text,async o=>{const f=await o.preview();await f.locator('p',{hasText:'text'}).click({button:'right'});await menu('Insert a Picture');await f.locator('svg image').first().waitFor({state:'attached'})},below);
  await run('Preview: Copy in the menu',text,async o=>{
    await app.evaluate(({clipboard})=>clipboard.clear());const f=await o.preview();await f.locator('p',{hasText:'text'}).dblclick({position:{x:8,y:8}});await f.locator('p',{hasText:'text'}).click({button:'right',position:{x:8,y:8}});await menu('Copy');
    await until(async()=>await app.evaluate(({clipboard})=>clipboard.readText())==='text','nothing was copied');
  },s=>s===text);
  await app.evaluate(({app})=>app.exit(0)).catch(()=>{});
  console.log(failed?failed+' of '+serial+' failed.':'Desktop VS Code passed: '+serial+' ways to use the clipboard and pictures.');process.exitCode=failed?1:0;
})().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>{try{fs.rmSync(temp,{recursive:true,force:true})}catch{}});
