// Watch that annotations stay attached when Mermaid changes its SVG.
//   node tests/mermaid-browser.cjs                  versions known to work
//   node tests/mermaid-browser.cjs latest next      any npm version or tag
// Needs Playwright with Chromium, and npm access the first time a version is
// used. Packages are cached in node_modules/.cache and never enter the build.
'use strict';
const proved=require('./proof.cjs');
const assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const known=['11.17.2','12.4.1','13.0.0'];
const wanted=process.argv.slice(2).length?process.argv.slice(2):known;
const {camera}=require('../examples/assets.json');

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

const figures=require('./mermaid-figures.cjs');
const major=version=>+version.split('.')[0];

// YAML has its own comments.
const mark=f=>(/^yaml/.test(f.source)?'# ':'')+'%% orbfin ';
// Notes, a number, a frame, a picture and an icon on different kinds of parts.
function annotated(f) {
  if(f.source.includes('%% orbfin'))return f;
  const n=f.nodes,last=n.at(-1),q=[`${n[0]} icon=camera`,`note1: note "最初の部品" labels ${n[0]}`,`num1: badge "1" labels ${n[1]??n[0]}`,
    `mark1: frame labels ${last} color=amber`,`img1: image src="camera" shows ${last}`];
  if(f.groups.length)q.push(`note2: note "まとまり" labels ${f.groups[0]} color=blue`);
  if(f.edges.length)q.push(`note3: note "つながり" labels ${f.edges.at(-1)}`,`num2: badge "2" labels ${f.edges[0]}`);
  return {...f,source:f.source+'\n'+q.map(l=>mark(f)+l).join('\n')};
}

async function check(page,name,f) {
  const got=await page.evaluate(async ({name,f,camera,mark})=>{
    const M=OrbfinMermaid,host=document.body.appendChild(document.createElement('div'));
    const options={id:'watch-'+name.replace(/ /g,'-'),assets:{camera},icons:{camera:'<path d="M3 8h4l2-3h6l2 3h4v11H3z"/>'}};
    const view=await M.render(mermaid,host,f.source,options),svg=host.querySelector('svg');
    const out={kind:view.kind,movable:view.movable,problems:view.problems,targets:view.targets()};
    const shape=()=>{const c=svg.cloneNode(true);c.querySelector('.orbfin-annotations').replaceChildren();return c.outerHTML};
    const page=el=>{const b=el.getBoundingClientRect();return [b.left,b.top,b.right,b.bottom]};
    out.marks=[...svg.querySelectorAll('[data-orbfin-id]')].map(g=>({id:g.dataset.orbfinId,to:g.dataset.orbfinTarget}));
    out.looks=svg.querySelectorAll('[data-orbfin-look]').length;
    // Every mark lies inside the drawing, and nothing is cut off.
    const frame=page(svg);
    out.cut=[...svg.querySelectorAll('[data-orbfin-id]')].filter(g=>{const b=page(g);return b[0]<frame[0]-1||b[1]<frame[1]-1||b[2]>frame[2]+1||b[3]>frame[3]+1}).map(g=>g.dataset.orbfinId);
    // The leader of a note ends at its target.
    out.off=[...svg.querySelectorAll('[data-orbfin-id] > circle')].map(c=>{
      const g=c.parentNode,to=g.dataset.orbfinTarget,t=view.targets().find(q=>q.target===to);
      if(!t)return null;
      const x=+c.getAttribute('cx'),y=+c.getAttribute('cy'),b=t.box;
      return {id:g.dataset.orbfinId,d:Math.hypot(Math.max(0,Math.abs(x-b.x)-b.w/2),Math.max(0,Math.abs(y-b.y)-b.h/2))};
    }).filter(Boolean);
    const bare=M.strip(f.source);
    view.update(bare);const original=shape();
    view.update(f.source);view.update(bare);out.stable=shape()===original;

    if(f.move){
      const at=t=>view.targets().find(q=>q.target===t),line=t=>view.scene.edges.find(e=>e.target===t);
      const before=at(f.move).box,still=f.still&&line(f.still).path.getAttribute('d');
      const moved=view.move(f.move,70,55,bare);out.line=moved.split('\n').at(-1);
      view.update(moved);
      const after=at(f.move).box;
      out.shift=[after.x-before.x,after.y-before.y];out.still=!f.still||line(f.still).path.getAttribute('d')===still;
      // The arrow of every connector still reaches both of its shapes.
      const reach=()=>view.scene.edges.map(e=>{
        const n=e.path.getTotalLength(),ends=[view.along(e.path,0),view.along(e.path,n)];
        const heads=e.markers.map(m=>view.measure(m));
        return {edge:e.target,gap:[e.a,e.b].map((q,i)=>Math.hypot(Math.max(0,Math.abs(ends[i][0]-q.now.x)-q.now.w/2),Math.max(0,Math.abs(ends[i][1]-q.now.y)-q.now.h/2))),
          head:heads.map(h=>Math.min(...ends.map(p=>Math.hypot(p[0]-h.x,p[1]-h.y)))),
          label:e.labels.length?Math.min(...Array.from({length:101},(_,i)=>{const p=view.along(e.path,n*i/100),b=view.boxOf(e);return Math.hypot(Math.max(0,Math.abs(p[0]-b.x)-b.w/2),Math.max(0,Math.abs(p[1]-b.y)-b.h/2))})):0};
      });
      out.reach=reach();view.update(bare);
      // Some markers and captions stand further away in the first place.
      out.base=Object.fromEntries(reach().map(r=>[r.edge,r]));view.update(moved);
      if(f.group){
        const members=view.scene.clusters.find(c=>c.target===f.group).inner.map(n=>n.target),old=Object.fromEntries(view.targets().map(t=>[t.target,t.box]));
        view.update(view.move(f.group,-40,90,moved));out.reach.push(...reach());
        out.carried=[f.group,...members].map(t=>[at(t).box.x-old[t].x,at(t).box.y-old[t].y]);out.members=members.length;
      }
      view.update(bare);out.restored=shape()===original;
      // Pointer helpers, as a note editor would call them.
      const m=svg.getScreenCTM(),b=at(f.move).box,hit=view.targetAt(b.x*m.a+m.e,b.y*m.d+m.f);
      out.hit=hit?.target;out.percent=view.percentAt(f.move,b.x*m.a+m.e,b.y*m.d+m.f);
    }else{
      view.update(bare+'\n'+mark+f.nodes[0]+' move=[10,10]');out.fixed=view.problems.map(p=>p.code);
    }
    view.update([bare,'nobody move=[1,1]','extra1: note "a" labels gone','extra2: note "b" labels extra1','extra3: image src="none" shows '+f.nodes[0]].join('\n'+mark));
    out.reported=view.problems.map(p=>p.code+':'+p.line);
    try{view.update(bare+'\n  extra line');out.guard=false}catch{out.guard=true}
    // Unknown output must be reported, never ignored.
    const odd=host.cloneNode(true),s=odd.querySelector('svg');document.body.append(odd);
    s.querySelector('.orbfin-annotations').remove();
    for(const e of s.querySelectorAll('*'))for(const a of ['class','data-id','data-ast','data-et'])e.removeAttribute(a);
    out.unreadable=M.apply(s,f.source,options).problems.map(p=>p.code);
    odd.remove();host.remove();
    return out;
  },{name,f,camera,mark:mark(f)});
  const names=type=>got.targets.filter(t=>t.type===type).map(t=>t.target).sort();
  assert.deepEqual(names('node'),[...f.nodes].sort(),name+': nodes');
  assert.deepEqual(names('group'),[...f.groups].sort(),name+': groups');
  assert.deepEqual(names('edge'),[...f.edges].sort(),name+': connectors');
  assert.equal(got.kind,name.split(' ')[0]);assert.equal(got.movable,!!f.move,name+': movable');
  assert.deepEqual(got.problems,[],name+': problems');
  const lines=f.source.split('\n').filter(s=>s.includes('%% orbfin'));
  assert.deepEqual(got.marks.map(m=>m.id).sort(),lines.map(s=>s.match(/orbfin (\w+): /)?.[1]).filter(Boolean).sort(),name+': annotations');
  assert.equal(got.looks,lines.filter(s=>/ (icon|image)=/.test(s)&&!/orbfin \w+: /.test(s)).length,name+': icons');
  assert.deepEqual(got.cut,[],name+': cut off');
  for(const o of got.off)assert.ok(o.d<9,name+': '+o.id+' ends '+o.d.toFixed(1)+' away from its target');
  assert.ok(got.stable,name+': update must be repeatable');
  if(f.move){
    assert.ok(Math.hypot(got.shift[0]-70,got.shift[1]-55)<.5,name+': moved by '+got.shift);
    assert.equal(got.line,'%% orbfin '+f.move+' move=[70,55]');
    assert.ok(got.still,name+': an unrelated connector changed');
    for(const r of got.reach){
      assert.ok(Math.max(...r.gap)<24,name+': '+r.edge+' stops '+r.gap.map(v=>v.toFixed(1)));
      assert.ok(r.head.every((d,i)=>d<Math.max(16,got.base[r.edge].head[i]+1)),name+': arrowhead of '+r.edge+' is '+r.head.map(v=>v.toFixed(1))+' away');
      assert.ok(r.label<Math.max(6,got.base[r.edge].label+1),name+': caption of '+r.edge+' is '+r.label.toFixed(1)+' away');
    }
    if(f.group)assert.ok(got.members>0,name+': the group has no members');
    for(const [x,y] of got.carried??[])assert.ok(Math.hypot(x+40,y-90)<.5,name+': group carried a member by '+[x,y]);
    assert.ok(got.restored,name+': moving back must restore the drawing');
    assert.equal(got.hit,f.move);assert.deepEqual(got.percent.map(v=>Math.round(parseFloat(v))),[50,50]);
  }else assert.deepEqual(got.fixed,['immovable']);
  const n=f.source.split('\n').filter(s=>!s.includes('%% orbfin')).length;
  assert.deepEqual(got.reported.sort(),['missing-asset:'+(n+4),'missing-target:'+(n+1),'missing-target:'+(n+2),'missing-target:'+(n+3)].sort(),name+': reports');
  assert.ok(got.guard);
  // C4 has shapes that can be told apart without a name. Their lines are reported.
  if(name==='c4')assert.ok(got.unreadable.length&&got.unreadable.every(c=>/^missing-target$|^unreadable-diagram$/.test(c)),name+': unknown output');
  else assert.deepEqual(got.unreadable,['unreadable-diagram'],name+': unknown output');
}

(async()=>{
  let chromium;
  try{({chromium}=require('playwright'))}
  catch(cause){throw Error('Install Playwright first: npm install --no-save playwright',{cause})}
  const browser=await chromium.launch(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{});
  const failures=[];
  try{
    for(const spec of wanted){
      const {version,file}=install(spec);
      const page=await browser.newPage({viewport:{width:1600,height:1200}});
      await page.setContent('<!doctype html><body></body>');
      await page.addScriptTag({path:file});
      await page.addScriptTag({path:path.join(root,'dist/orbfin-mermaid.js')});
      await page.evaluate(()=>mermaid.initialize({startOnLoad:false,securityLevel:'strict'}));
      const covered=new Set(Object.keys(figures).map(name=>name.split(' ')[0]));
      assert.deepEqual((await page.evaluate(()=>[...OrbfinMermaid.kinds])).filter(k=>!covered.has(k)),[],'Diagram types without a figure');
      for(const [name,figure] of Object.entries(figures)){
        if(major(version)<figure.since)continue;
        const f=annotated(figure);
        try{await check(page,name,f);console.log('ok    Mermaid '+version+' '+name)}
        catch(e){failures.push(version+' '+name);console.error('FAIL  Mermaid '+version+' '+name+'\n      '+e.message.split('\n').slice(0,14).join('\n      '))}
      }
      // A short move leaves a straight connector straight.
      const bends=await page.evaluate(async()=>{
        const h=document.body.appendChild(document.createElement('div')),s='flowchart TB\n  a[A] --> b[B]';
        const view=await OrbfinMermaid.render(mermaid,h,s+'\n%% orbfin b move=[0,-20]'),p=view.scene.edges[0].path,n=p.getTotalLength();
        const x=Array.from({length:21},(_,i)=>view.along(p,n*i/20)[0]);h.remove();
        return Math.max(...x)-Math.min(...x);
      });
      assert.ok(bends<1,'A short move bent a straight connector by '+bends);
      // A type which this version of Orbfin does not know still offers its words.
      const words=await page.evaluate(async()=>{
        const h=document.body.appendChild(document.createElement('div')),s='pie\n  "A" : 1';
        const {svg}=await mermaid.render('unknown-type',s);h.innerHTML=svg;h.firstElementChild.setAttribute('aria-roledescription','later');
        const view=OrbfinMermaid.apply(h.firstElementChild,s+'\n%% orbfin n: note "a" labels "A"\n%% orbfin "A" move=[1,1]');
        return [view.kind,view.problems.map(p=>p.code),h.querySelectorAll('[data-orbfin-id]').length];
      });
      assert.deepEqual(words,[null,['immovable'],1]);
      const at={13:['NOTATION-02','NOTATION-05','NOTATION-06'],12:['NOTATION-03'],11:['NOTATION-04']}[major(version)];
      if(at&&!failures.some(f=>f.startsWith(version+' ')))proved(...at);
      await page.close();
    }
  }finally{await browser.close()}
  if(failures.length){console.error('Annotations came loose: '+failures.join(', ')+'. See src/mermaid-scan.inc.js and src/mermaid-kinds.inc.js.');process.exitCode=1}
  else console.log('Mermaid annotations stay attached in '+wanted.join(', ')+'.');
})().catch(e=>{console.error(e);process.exitCode=1});
