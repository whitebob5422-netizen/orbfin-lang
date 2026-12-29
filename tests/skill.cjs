// The guide for AI assistants in skills/orbfin. What it teaches has to work.
'use strict';
const proved=require('./proof.cjs');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require('playwright'),{install}=require('./mermaid-versions.cjs');
const root=path.resolve(__dirname,'..'),at=(...p)=>path.join(root,...p),read=f=>fs.readFileSync(at(f),'utf8');
const Orbfin=require('../dist/orbfin.cjs'),{icons}=require('../dist/orbfin-embed.cjs');
const guide=read('skills/orbfin/SKILL.md'),head=/^---\nname: (.+)\ndescription: (.+)\n---\n/.exec(guide);

// The format: agentskills.io. 8,000 characters is the most that an agent in Microsoft 365 Copilot takes.
assert.ok(head,'The front matter');assert.equal(head[1],'orbfin');
assert.ok(head[2].length<=1024&&!/: /.test(head[2]),'The description');
assert.ok(guide.length<=8000,'The guide has '+guide.length+' characters');

// The lists are complete, and nothing in them is made up.
const listed=name=>new RegExp('^- '+name+': `([^`]+)`','m').exec(guide)[1].split(' ').sort();
assert.deepEqual(listed('Icons'),Object.keys(icons).sort());
const palette=[...read('src/palette.inc.js').matchAll(/^ {2}(\w+): /gm)].map(m=>m[1]);
assert.deepEqual(listed('Colors'),palette.sort());
const kinds=/`KIND` is one of ([^.]+)\./.exec(guide)[1].match(/\w+/g);
for(const k of kinds)assert.ok(Orbfin.render('figure '+k+' "x"\na: box "A"',{}),k);
for(const t of /Types include ([^.]+)\./.exec(guide)[1].match(/\w+/g))assert.ok(Orbfin.types.includes(t),t);

const blocks=s=>[...s.matchAll(/^```(mermaid|orbfin)\n([\s\S]*?)^```$/gm)].map(([,language,source])=>({language,source}));
const figures=blocks(guide);
assert.deepEqual(figures.map(f=>f.language),['mermaid','orbfin','orbfin','orbfin']);
for(const f of figures)assert.ok(!/\b(?:offset|move|slide)\b/.test(f.source),'The examples leave the placement out');
// Statements that the guide shows in passing.
const flow='flowchart LR\n  judge --> log\n  judge --> log\n  a[A] --> judge\n';
const photo='figure annotation "x"\nphoto: image src="camera.jpg" alt="x" size=[900,600]\n';
figures.push(...['num1: badge "1" labels judge','mark1: frame labels judge','n: note "x" labels judge->log#2'].map(l=>({language:'mermaid',source:flow+'%% orbfin '+l})),
  {language:'mermaid',source:'mindmap\n  root((Plan))\n    Design\n%% orbfin n: note "x" labels "Design"'},
  {language:'mermaid',source:'gantt\n  dateFormat YYYY-MM-DD\n  Test :tst, 2027-01-05, 7d\n%% orbfin n: note "x" labels tst'},
  {language:'orbfin',source:photo+/`(mark1: frame labels photo [^`]+)`/.exec(guide)[1]},
  {language:'orbfin',source:'figure layout "x"\ng: grid cols=2 {\n  a: box "一"\n  b: cloud "二"\n}\na -> b "次へ"\nn: note "説明" labels a->b'});

(async()=>{
  const browser=await chromium.launch(),page=await browser.newPage();
  await page.setContent('<body></body>');
  await page.addScriptTag({path:install('13.0.0').file});await page.addScriptTag({path:at('dist/orbfin-embed.js')});
  const camera='data:image/jpeg;base64,'+fs.readFileSync(at('integrations/vscode/sample/camera.jpg'),'base64');
  const results=await page.evaluate(async({figures,camera})=>{
    mermaid.initialize({startOnLoad:false});
    for(const f of figures){
      const pre=document.body.appendChild(document.createElement('pre')),code=pre.appendChild(document.createElement('code'));
      code.className='language-'+f.language;code.textContent=f.source;
    }
    const asset=await OrbfinEmbed.imageAsset(camera),drawn=await OrbfinEmbed.embed(document.body,{mermaid,resolve:n=>n==='camera.jpg'?asset:null});
    return drawn.map((r,i)=>{
      const svg=r.element.querySelector('svg'),frame=svg?.getBoundingClientRect();
      // Every note can be read: its words are drawn, and inside the figure.
      const words=[...figures[i].source.matchAll(/\bnote "([^"]+)"/g)].map(m=>m[1].replace(/\s/g,'')),texts=[...svg?.querySelectorAll('text')??[]];
      const inside=t=>{const b=t.getBoundingClientRect();return b.width>0&&b.left>=frame.left-1&&b.top>=frame.top-1&&b.right<=frame.right+1&&b.bottom<=frame.bottom+1};
      // A long note is several lines, each a text element or a tspan.
      const seen=texts.filter(inside).map(t=>t.textContent.replace(/\s/g,'')).join('');
      const hidden=words.filter(w=>!seen.includes(w));
      return {error:r.error?.message??null,problems:r.problems,hidden};
    });
  },{figures,camera});
  await browser.close();
  assert.equal(results.length,figures.length);
  results.forEach((r,i)=>assert.deepEqual(r,{error:null,problems:[],hidden:[]},figures[i].source));
  proved('AI-01');console.log('The guide for AI assistants passed: '+figures.length+' figures, '+guide.length+' characters.');
})().catch(e=>{console.error(e);process.exitCode=1});
