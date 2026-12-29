// Run every test, compare the results with requirements/requirements.json, and
// write a report for people. Fails when a requirement is not shown to work, or
// when one disappeared since the base commit without a recorded decision.
//   node tests/verify.cjs                    everything
//   node tests/verify.cjs --base HEAD^1      compare with another commit (default: origin/main)
//   node tests/verify.cjs --write            only renew requirements/README.md and surface.json
// The report goes to requirements/report/: report.md, checklist.md, result.json.
'use strict';
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),{execFileSync,spawn}=require('node:child_process');
const root=path.resolve(__dirname,'..'),at=(...p)=>path.join(root,...p),read=f=>fs.readFileSync(at(f),'utf8'),json=f=>JSON.parse(read(f));
const args=process.argv.slice(2),option=name=>{const i=args.indexOf(name);return i<0?null:args[i+1]};
const git=(...a)=>execFileSync('git',a,{cwd:root,encoding:'utf8',stdio:['ignore','pipe','pipe'],maxBuffer:1e8}).trim();
const {areas,requirements,retired,removed}=json('requirements/requirements.json');
const version=json('package.json').version,problems=[],notes=[];

// ---- What the packages offer ----
// Taken from the sources, so that something nobody wrote a requirement for
// cannot disappear unnoticed either.
function surface() {
  const {contributes:c}=json('integrations/vscode/package.json'),list=[],put=(kind,all)=>list.push(...[...all].map(n=>kind+': '+n));
  put('VS Code のコマンド',c.commands.map(x=>x.command));
  put('VS Code の設定',Object.keys(c.configuration.properties));
  put('VS Code のキー',c.keybindings.map(x=>x.key+' '+x.command));
  for(const [menu,items] of Object.entries(c.menus))if(menu!=='commandPalette')put('VS Code のメニュー '+menu,items.map(x=>x.command??x.submenu));
  put('VS Code の画面',c.customEditors.map(x=>x.viewType));put('VS Code の色分け',c.grammars.map(x=>x.scopeName));
  put('VS Code の標準エディタ',c['markdown.codeBlockEditorProviders'].map(x=>x.id));
  put('AI のチャットの道具',(c.mcpServerDefinitionProviders??[]).map(x=>x.id));put('AI に渡す手引き',(c.chatSkills??[]).map(x=>path.basename(path.dirname(x.path))));
  put('Obsidian のコマンド',[...read('integrations/obsidian/src/main.js').matchAll(/addCommand\(\{id:'([^']+)'/g)].map(m=>m[1]));
  for(const [name,e] of Object.entries(json('package.json').exports)){
    put('npm の入口',['orbfin'+name.slice(1)]);
    const file=e.require??e.default;
    if(/\.cjs$/.test(file??''))put('npm の関数 orbfin'+name.slice(1),Object.keys(require(at(file))));
  }
  put('npm の関数 orbfin/note',[...read('types/note.d.ts').matchAll(/export declare (?:const|function) (\w+)/g)].map(m=>m[1]));
  const Orbfin=require('../dist/orbfin.cjs'),Editor=require('../dist/orbfin-editor.cjs'),Mermaid=require('../dist/orbfin-mermaid.cjs');
  put('図形と配置',Orbfin.types);put('注釈できる Mermaid の図',Mermaid.kinds);put('挿入できる図',Editor.samples.map(s=>s.id));
  return [...new Set(list)].sort();
}

// ---- The list for people ----
const kindOf=r=>r.human?'human':r.open?'open':'auto';
const cell=s=>String(s).replace(/\|/g,'\\|');
function overview() {
  const n=k=>requirements.filter(r=>kindOf(r)===k).length;
  return `# 機能要件の一覧

更新しても失ってはいけない機能の一覧です。原本は [requirements.json](requirements.json) で、このページは \`npm run verify -- --write\` が作ります。使い方は [守り方](GUIDE.md) にあります。

自動で確かめる要件が${n('auto')}件、人が確かめる要件が${n('human')}件、まだ対応していない要件が${n('open')}件あります。

`+Object.entries(areas).map(([id,title])=>`## ${title}\n\n| 番号 | 機能 | 版 | 確かめ方 |\n|---|---|---|---|\n`+requirements.filter(r=>r.id.startsWith(id+'-')).map(r=>`| ${r.id} | ${cell(r.text)} | ${r.since} | ${{auto:'自動',human:'人: '+cell(r.human??''),open:'未対応: '+cell(r.open??'')}[kindOf(r)]} |`).join('\n')).join('\n\n')+
  (retired.length?'\n\n## やめた機能\n\n'+retired.map(r=>`- ${r.id} ${r.text??''}: ${r.reason}(${r.approved})`).join('\n'):'')+'\n';
}

// ---- The list itself ----
const sources=fs.readdirSync(__dirname).filter(f=>f.endsWith('.cjs')&&!/^(proof|verify)\.cjs$/.test(f)).map(f=>[f,read('tests/'+f)]);
// A test names its requirements in full, inside quotes.
const testOf=id=>sources.filter(([,s])=>s.includes("'"+id+"'")).map(([f])=>f);
function checkList() {
  const seen=new Set();
  for(const r of requirements){
    if(seen.has(r.id))problems.push(`${r.id}: 番号が重なっています。`);seen.add(r.id);
    if(!areas[r.id.replace(/-\d+$/,'')]||!r.text||!r.since)problems.push(`${r.id}: 書き方が正しくありません。`);
    if(r.human&&r.open)problems.push(`${r.id}: human と open は一方だけにしてください。`);
    if(kindOf(r)==='auto'&&!testOf(r.id).length)problems.push(`${r.id}: 確かめる試験がありません。試験に proved('${r.id}') を足してください。`);
    if(kindOf(r)!=='auto'&&testOf(r.id).length)problems.push(`${r.id}: 試験があるので、open や human を外してください。`);
  }
  for(const r of retired)if(!r.reason||!r.approved)problems.push(`${r.id}: やめた理由(reason)と、だれがいつ決めたか(approved)が要ります。`);
  for(const r of removed)if(!r.item||!r.reason||!r.approved)problems.push(`removed の「${r.item}」: 理由(reason)と、だれがいつ決めたか(approved)が要ります。`);
}
function checkBase(now) {
  let base=option('--base'),old,items;
  if(args.includes('--base')&&!base)throw Error('--base needs a commit.');
  if(!base)try{git('rev-parse','--verify','origin/main^{commit}');base='origin/main'}catch{notes.push('比べる相手の版がないため、前の版との比較をしていません。');return}
  const commit=git('rev-parse','--short',base+'^{commit}'),has=f=>git('ls-tree','--name-only',base,f)!=='';
  if(!has('requirements/requirements.json')){notes.push(`比べる相手(${commit})に一覧がないため、今回が最初の記録です。`);return}
  old=JSON.parse(git('show',base+':requirements/requirements.json'));items=JSON.parse(git('show',base+':requirements/surface.json'));
  notes.push(`${commit} と比べました。`);
  for(const o of old.requirements){
    const r=requirements.find(q=>q.id===o.id);
    if(!r){if(!retired.some(q=>q.id===o.id))problems.push(`${o.id}「${o.text}」が一覧から消えています。`);continue}
    if(kindOf(o)==='auto'&&kindOf(r)!=='auto'&&!r.approved)problems.push(`${o.id}「${o.text}」が自動の確認から外れています。`);
    if(o.text!==r.text)notes.push(`${o.id} の文が変わりました: 「${o.text}」→「${r.text}」`);
  }
  for(const o of old.retired)if(!retired.some(q=>q.id===o.id)&&!requirements.some(q=>q.id===o.id))problems.push(`${o.id}: やめた機能の記録が消えています。`);
  const added=requirements.filter(r=>!old.requirements.some(o=>o.id===r.id));
  if(added.length)notes.push('新しい要件: '+added.map(r=>r.id).join('、'));
  for(const i of items)if(!now.includes(i)&&!removed.some(q=>q.item===i))problems.push(`「${i}」がなくなっています。`);
}

// ---- The tests ----
// The scripts in package.json name the tests, so a new test takes part by itself.
function jobs() {
  const {scripts}=json('package.json'),files=['test','test:browser','test:mermaid'].flatMap(n=>[...scripts[n].matchAll(/node (tests\/[\w-]+\.cjs)/g)].map(m=>m[1]));
  // vscode-desktop.cjs needs a VS Code. desktop.yml runs it.
  const idle=sources.map(([f])=>'tests/'+f).filter(f=>!files.includes(f)&&!/(mermaid-(versions|figures)|vscode-desktop)\.cjs$/.test(f));
  if(idle.length)problems.push('どの scripts からも動かない試験があります: '+idle.join('、'));
  const all=files.flatMap(f=>f.endsWith('mermaid-browser.cjs')?require('./mermaid-versions.cjs').known.map(v=>({file:f,args:[v]})):[{file:f,args:[]}]);
  // The longest first, so that none is left over at the end.
  const slow=/editor-kinds|editor-browser|vscode|powerpoint|note|gui-browser|mermaid-browser/;
  return all.sort((a,b)=>slow.test(b.file)-slow.test(a.file)||/kinds/.test(b.file)-/kinds/.test(a.file));
}
async function runAll(list,folder) {
  const results=[],queue=list.map((j,i)=>({...j,i})),limit=8*60e3;
  const one=j=>new Promise(done=>{
    const proofs=path.join(folder,j.i+'.txt'),began=Date.now(),name=[path.basename(j.file),...j.args].join(' ');let out='';
    const p=spawn(process.execPath,[at(j.file),...j.args],{cwd:root,env:{...process.env,ORBFIN_PROOFS:proofs}}),timer=setTimeout(()=>{out+='\n時間切れ';p.kill('SIGKILL')},limit);
    for(const s of [p.stdout,p.stderr])s.on('data',d=>{out=(out+d).slice(-20000)});
    p.on('close',code=>{
      clearTimeout(timer);const seconds=Math.round((Date.now()-began)/1000),ok=code===0;
      console.log(`${ok?'ok  ':'FAIL'} ${name} (${seconds}s)`);if(!ok)console.log(out.trimEnd());
      done({name,file:path.basename(j.file),ok,seconds,out:ok?'':out.trim().split('\n').slice(-25).join('\n'),proofs:fs.existsSync(proofs)?fs.readFileSync(proofs,'utf8').split('\n').filter(Boolean):[]});
    });
  });
  await Promise.all(Array.from({length:Math.max(2,Math.min(4,os.cpus().length))},async()=>{for(let j;(j=queue.shift());)results.push(await one(j))}));
  return results.sort((a,b)=>a.name<b.name?-1:1);
}

// ---- The report ----
function report(results) {
  const proven=new Set(results.flatMap(r=>r.proofs)),known=new Set(requirements.map(r=>r.id));
  for(const id of proven)if(!known.has(id))problems.push(`${id}: 試験が示した番号が一覧にありません。`);
  const state=r=>kindOf(r)!=='auto'?kindOf(r):proven.has(r.id)?'ok':'failed';
  for(const r of requirements)if(state(r)==='failed'&&testOf(r.id).length)problems.push(`${r.id}「${r.text}」を確かめられませんでした(${testOf(r.id).join('、')})。`);
  for(const r of results)if(!r.ok)problems.push(`試験 ${r.name} が失敗しました。`);
  const n=k=>requirements.filter(r=>state(r)===k).length,ok=!problems.length;
  const time=new Intl.DateTimeFormat('ja-JP',{timeZone:'Asia/Tokyo',dateStyle:'medium',timeStyle:'short'}).format(new Date());
  let commit='';try{commit=git('rev-parse','--short','HEAD')+(git('status','--porcelain','--untracked-files=no')?'(未保存の変更あり)':'')}catch{}
  const auto=requirements.filter(r=>kindOf(r)==='auto').length;
  const summary=`**${ok?'✅ 合格':'❌ 不合格'}**　自動で確かめる要件 ${n('ok')}/${auto} 件、試験 ${results.filter(r=>r.ok).length}/${results.length} 本。版 ${version}、コミット ${commit}、${time}`;
  const mark={ok:'✅',failed:'❌',open:'⚠️ 未対応',human:'👤 人が確認'};
  const wrong=problems.length?'\n\n### 直すところ\n\n'+problems.map(p=>'- '+p).join('\n'):'';
  const table=Object.entries(areas).map(([id,title])=>`#### ${title}\n\n| 結果 | 番号 | 機能 |\n|---|---|---|\n`+requirements.filter(r=>r.id.startsWith(id+'-')).map(r=>`| ${mark[state(r)]} | ${r.id} | ${cell(r.text)}${r.open?' ('+cell(r.open)+')':''} |`).join('\n')).join('\n\n');
  const extra='\n\n### 前の版との比較\n\n'+notes.map(s=>'- '+s).join('\n');
  const tests='\n\n<details><summary>動かした試験</summary>\n\n| 結果 | 試験 | 秒 |\n|---|---|---|\n'+results.map(r=>`| ${r.ok?'✅':'❌'} | ${r.name} | ${r.seconds} |`).join('\n')+'\n\n</details>';
  const failures=results.filter(r=>!r.ok).map(r=>`\n\n<details><summary>${r.name} の出力</summary>\n\n~~~~text\n${r.out}\n~~~~\n\n</details>`).join('');
  const full=`# 機能要件の確認 ${version}\n\n${summary}${wrong}${extra}\n\n### 要件ごとの結果\n\n${table}${tests}${failures}\n`;
  const people=Object.entries(areas).map(([id,title])=>[title,requirements.filter(r=>r.id.startsWith(id+'-')&&r.human)]).filter(([,l])=>l.length)
    .map(([title,l])=>`### ${title}\n\n`+l.map(r=>`- [ ] **${r.text}**(${r.id})\n  ${r.human}`).join('\n')).join('\n\n');
  const gaps=requirements.filter(r=>r.open);
  const checklist=`## 自動の確認\n\n${summary}${wrong}\n\n## 人の確認\n\nパソコンで確かめ、できたら四角を押してください。うまくいかないときは、そのまま下にコメントを書いてください。公開しないものは飛ばして構いません。\n\n${people}\n`+
    (gaps.length?`\n## まだ対応していないこと\n\n${gaps.map(r=>`- ${r.text}(${r.id})。${r.open}`).join('\n')}\n`:'')+`\n<details><summary>自動で確かめた要件の一覧</summary>\n\n${table}\n\n</details>\n`;
  const out=at('requirements/report');fs.mkdirSync(out,{recursive:true});
  for(const [f,s] of [['report.md',full],['checklist.md',checklist],['summary.md',summary+wrong+'\n'],['result.json',JSON.stringify({version,commit,date:new Date().toISOString(),ok,problems,notes,requirements:Object.fromEntries(requirements.map(r=>[r.id,state(r)])),tests:results.map(({name,ok,seconds})=>({name,ok,seconds}))},null,1)+'\n']])fs.writeFileSync(path.join(out,f),s);
  if(process.env.GITHUB_STEP_SUMMARY)fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY,full);
  console.log('\n'+summary.replaceAll('**','')+(problems.length?'\n'+problems.map(p=>'- '+p).join('\n'):'')+'\n'+path.relative(process.cwd(),path.join(out,'report.md')));
  return ok;
}

(async()=>{
  // The surface comes from dist/, so build first. A failed build ends here.
  execFileSync(process.execPath,[at('build.cjs')],{cwd:root,stdio:['ignore','ignore','inherit']});
  const now=surface(),listed=JSON.stringify(now,null,1)+'\n';
  if(args.includes('--write')){
    fs.writeFileSync(at('requirements/surface.json'),listed);fs.writeFileSync(at('requirements/README.md'),overview());
    return console.log('requirements/README.md と requirements/surface.json を作り直しました。');
  }
  checkList();checkBase(now);
  for(const [f,want] of [['requirements/surface.json',listed],['requirements/README.md',overview()]])if(!fs.existsSync(at(f))||read(f)!==want)problems.push(f+' が古いままです。npm run verify -- --write を実行してください。');
  // Packages from npm are fetched once, before the tests run side by side.
  const {known,install,codeMirror,noteModules}=require('./mermaid-versions.cjs');known.forEach(install);codeMirror('/');noteModules();
  const folder=fs.mkdtempSync(path.join(os.tmpdir(),'orbfin-verify-'));
  try{if(!report(await runAll(jobs(),folder)))process.exitCode=1}
  finally{fs.rmSync(folder,{recursive:true,force:true})}
})().catch(e=>{console.error(e);process.exitCode=1});
