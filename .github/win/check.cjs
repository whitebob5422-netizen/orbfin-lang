const {_electron}=require('playwright'),fs=require('fs'),path=require('path'),{execFileSync,spawn}=require('child_process');
const T=process.env.ORBFIN_CODE,W=path.join(T,'メモ 帳'),shots=path.resolve('shots');fs.mkdirSync(shots,{recursive:true});fs.mkdirSync(W,{recursive:true});
const ps=s=>execFileSync('powershell',['-NoProfile','-STA','-Command',s],{encoding:'utf8'});
const png=path.join(T,'pick me.png'),jpg=path.join(T,'photo.jpg');
ps(`Add-Type -A System.Drawing;$b=New-Object Drawing.Bitmap 640,400;$g=[Drawing.Graphics]::FromImage($b);$g.Clear('Orange');$b.Save('${png}');$b.Save('${jpg}',[Drawing.Imaging.ImageFormat]::Jpeg)`);
const clip={
  bitmap:()=>ps(`Add-Type -A System.Windows.Forms,System.Drawing;[Windows.Forms.Clipboard]::SetImage([Drawing.Image]::FromFile('${png}'))`),
  screen:()=>ps(`Add-Type -A System.Windows.Forms;[Windows.Forms.SendKeys]::SendWait('{PRTSC}');Start-Sleep -m 700`),
  file:()=>ps(`Set-Clipboard -Path '${jpg}'`),
  electron:app=>app.evaluate(({clipboard,nativeImage},f)=>{clipboard.clear();clipboard.writeImage(nativeImage.createFromPath(f))},png)
};
const body='# 題\r\n\r\n本文です。\r\n',shape='# 題\r\n\r\n```orbfin\r\nfigure layout "図"\r\nslide size=[600,300]\r\ns1: box "箱" at=[300,150] size=[140,70] color=blue\r\n```\r\n\r\n後\r\n';
(async()=>{
  fs.mkdirSync(path.join(T,'ud','User'),{recursive:true});
  fs.writeFileSync(path.join(T,'ud','User','settings.json'),JSON.stringify({'telemetry.telemetryLevel':'off','update.mode':'none','workbench.startupEditor':'none','security.workspace.trust.enabled':false,'orbfin.language':'ja'}));
  const env={...process.env};delete env.ELECTRON_RUN_AS_NODE;
  const app=await _electron.launch({executablePath:path.join(T,'code','Code.exe'),args:['--user-data-dir='+path.join(T,'ud'),'--extensions-dir='+path.join(T,'ext'),'--skip-welcome','--skip-release-notes',W],env,timeout:90000});
  const p=await app.firstWindow();p.setDefaultTimeout(8000);await p.waitForSelector('.monaco-workbench',{timeout:90000});await p.waitForTimeout(6000);
  console.log('VS Code',await app.evaluate(({app})=>app.getVersion()));let n=0;
  const run=async(name,text,act)=>{
    const N='n'+String(n++).padStart(2,'0')+'.md',F=path.join(W,N);fs.writeFileSync(F,text);let r;
    try{
      await p.waitForTimeout(900);await p.keyboard.press('Control+p');await p.waitForTimeout(400);await p.keyboard.type(N);await p.waitForTimeout(800);await p.keyboard.press('Enter');await p.waitForTimeout(1200);
      await p.keyboard.press('Control+Alt+o');await p.waitForTimeout(1800);
      let f;for(let i=0;i<40&&!f;i++){for(const y of p.frames())try{if(await y.locator('.orbfin-note').count()&&await y.locator('main').isVisible())f=y}catch{}if(!f)await p.waitForTimeout(200)}
      if(!f)throw Error('no editor');
      await act(f);await p.waitForTimeout(3000);
      const shown=await f.locator('.orbfin-stage image').count();await p.screenshot({path:path.join(shots,N+'.png')});
      await p.keyboard.press('Control+s');await p.waitForTimeout(900);const t=fs.readFileSync(F,'utf8');
      r=(shown&&/image src/.test(t)?'ok':'NG')+' shown='+shown+' '+(t.match(/.*image src.*/)?.[0].trim()??'no line');
    }catch(e){r='NG '+e.message.split('\n')[0];await p.screenshot({path:path.join(shots,N+'.png')}).catch(()=>{})}
    console.log('=>',N,name,r);
  };
  const line=f=>f.locator('.cm-line',{hasText:'本文'}),menu=async(f,...l)=>{for(const x of l)await f.locator('.orbfin-menu button',{hasText:x}).first().click()};
  // The dialog of Windows itself, without any help. p.on('filechooser') is off here.
  const dialog=async(f,file)=>{
    await p.waitForTimeout(2500);
    ps(`Add-Type -A System.Windows.Forms,System.Drawing;$s=[Windows.Forms.Screen]::PrimaryScreen.Bounds;$b=New-Object Drawing.Bitmap $s.Width,$s.Height;[Drawing.Graphics]::FromImage($b).CopyFromScreen(0,0,0,0,$b.Size);$b.Save('${path.join(shots,'dialog'+n+'.png')}');$e=New-Object Drawing.Bitmap $b,([int]($s.Width*0.6)),([int]($s.Height*0.6));$m=New-Object IO.MemoryStream;$e.Save($m,[Drawing.Imaging.ImageFormat]::Jpeg);[IO.File]::WriteAllText('${path.join(T,'shot.txt')}',[Convert]::ToBase64String($m.ToArray()));Set-Clipboard '${file}';[Windows.Forms.SendKeys]::SendWait('^v');Start-Sleep -m 500;[Windows.Forms.SendKeys]::SendWait('{ENTER}')`);
    console.log('SHOT '+n+' '+fs.readFileSync(path.join(T,'shot.txt'),'utf8'));
    console.log('WINDOWS',ps(`Get-Process|?{$_.MainWindowTitle}|%{$_.Name+': '+$_.MainWindowTitle}`).trim().replace(/\r?\n/g,' | '));
  };
  await run('real dialog, note',body,async f=>{await line(f).click({button:'right'});await menu(f,'図を挿入','自分の画像に注釈');await dialog(f,jpg)});
  await run('real dialog, figure',shape,async f=>{await f.locator('.orbfin-stage svg').first().click({button:'right',position:{x:30,y:30}});await menu(f,'画像…');await dialog(f,jpg)});
  if(!process.env.ONLY_DIALOG){
  for(const [k,c] of Object.entries(clip)){
    await run('Ctrl+V '+k,body,async f=>{await c(app);await line(f).click();await p.keyboard.press('Control+v')});
    await run('menu paste '+k,body,async f=>{await c(app);await line(f).click({button:'right'});await menu(f,'貼り付け')});
    await run('Ctrl+V on a figure '+k,shape,async f=>{await c(app);await f.locator('.orbfin-stage svg').first().click({position:{x:30,y:30}});await p.keyboard.press('Control+v')});
  }
  await run('Ctrl+V in an empty file','',async f=>{await clip.bitmap();await f.locator('.cm-content').click();await p.keyboard.press('Control+v')});
  const choose=async act=>{const [c]=await Promise.all([p.waitForEvent('filechooser'),act()]);await c.setFiles(png)};
  await run('menu picture',body,async f=>{await line(f).click({button:'right'});await menu(f,'図を挿入');await choose(()=>menu(f,'自分の画像に注釈'))});
  await run('figure menu picture',shape,async f=>{await f.locator('.orbfin-stage svg').first().click({button:'right',position:{x:30,y:30}});await choose(()=>menu(f,'画像…'))});
  }
  await app.evaluate(({app})=>app.exit(0)).catch(()=>{});
})().catch(e=>{console.error(e);process.exit(1)});
