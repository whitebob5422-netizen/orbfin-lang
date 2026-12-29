// Every kind of diagram in the insert menu: select each part, use each tool on
// it, and expect a figure that still draws.
//   node tests/editor-kinds.cjs            the newest version known to work
//   node tests/editor-kinds.cjs 11.17.2    another version
'use strict';
const proved=require('./proof.cjs');
const assert=require('node:assert/strict'),path=require('node:path');
const {install,known}=require('./mermaid-versions.cjs');
const {chromium}=require('playwright');
const pages=4;
// Refusals that are right: nothing beyond the end, a branch still in use, or,
// in Mermaid 11, a second line between two services.
const refused=/ (重なり>|上へ|下へ|左へ|右へ|逆向き)|^gitgraph .*develop 削除|second element with ID/;
const run=async([k,n])=>{
  mermaid.initialize({startOnLoad:false});
  const {samples,insertItems,createEditor}=OrbfinEditor,problems=[],kinds=[];let count=0,said=[];
  const known=s=>{try{return s.language==='orbfin'||!!mermaid.detectType(s.source)}catch{return false}};
  const offered=insertItems({mermaid,onInsert(){}}).flatMap(g=>g.items??[]).length;
  if(offered!==samples.filter(known).length)problems.push('The menu offers '+offered);
  for(const s of samples.filter(known).filter((_,i)=>i%n===k)){
    const ed=createEditor(document.body,{...s,mermaid,onMessage:t=>said.push(t)});await ed.ready;
    const base=ed.source,keys=ed.hits.map(h=>h.key);kinds.push(s.id);
    // The English words describe the same figure.
    if(s.en){await ed.setSource(s.en);if(ed.failed||ed.hits.length!==keys.length)problems.push(s.id+' differs in English: '+ed.hits.length+' of '+keys.length+' parts');await ed.setSource(base)}
    if(!keys.length)problems.push(s.id+' offers nothing to select');
    // One color and one icon stand for all of them.
    const flat=(items,name='')=>items.flatMap(t=>t.items?flat(t.grid||t.icon==='color'?t.items.slice(1,2):t.items,name+t.label+'>'):t.run?[[name+t.label,t.run]]:[]);
    const reset=async key=>{ed.endRename?.(false);await ed.setSource(base);said=[];ed.select(key??null)};
    const act=async(name,change,expect)=>{
      count++;await ed.act(change);
      const text=said.join(' '),where=s.id+' '+name;
      if(/変えませんでした|できません|使えないこと/.test(text)||expect&&ed.source===base)problems.push(where+': '+(text||'no change'));
      if(ed.failed||/undefined|NaN|\[object/.test(ed.source))problems.push(where+': '+ed.source);
      // The margins belong to the page, not to a part.
      if(expect&&!ed.hit()&&!name.startsWith('+余白'))problems.push(where+': nothing is selected');
    };
    for(const [name,change] of flat(ed.adapter.adds(ed.model,base,ed))){await reset();await act('+'+name,change,!name.startsWith('揃え'))}
    for(const key of keys){
      await reset(key);
      if(!ed.hit()){problems.push(s.id+' lost '+JSON.stringify(key));continue}
      const id=ed.hit().target,tools=ed.adapter.tools(ed.model,key,base,ed);
      for(const [name,change] of flat(tools)){await reset(key);await act(id+' '+name,change,/追加/.test(name))}
      await reset(key);
      const [handle]=ed.adapter.handles(ed.model,key,ed.hit());
      if(handle)await act(id+' handle',handle.run);
      if(tools.some(t=>t.rename)){
        await reset(key);const M=ed.model;await act(id+' rename',q=>({select:key,...ed.adapter.rename(q,key,'Abc',M)}),key.k!=='member'&&key.k!=='value');
      }
    }
    await reset();
    const ends=ed.hits.filter(h=>!h.note&&h.node&&ed.adapter.joins(h.key,h));
    for(const a of ends.slice(0,3))for(const b of ends.slice(0,4))if(a.target!==b.target){await reset();const M=ed.model;await act('connect '+a.target+' '+b.target,q=>ed.adapter.connect(q,a.key,b.key,a.target,b.target,M),false)}
    // Move a part, then add to the diagram. The part must stay.
    if(ed.view?.movable){
      await reset();const h=ed.hits.find(h=>h.node&&ed.adapter.movable(h,ed.view));
      if(!h)problems.push(s.id+' has nothing to move');
      else{ed.select(h.key);const x=ed.hit().node.now.x;ed.nudge(37,0);await ed.idle();const d=ed.hit().node.now.x-x;if(Math.abs(d-37)>1)problems.push(s.id+' moved by '+d)}
    }
    ed.destroy();
  }
  return {problems,count,kinds};
};
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined});
  try{for(const v of process.argv.slice(2).length?process.argv.slice(2):known.slice(-1)){
    const {version,file}=install(v),all=await Promise.all(Array.from({length:pages},async(_,k)=>{
      const page=await browser.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.stack));page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
      await page.setContent('<!doctype html><html lang="ja"><body></body></html>');
      await page.addStyleTag({path:path.join(__dirname,'../dist/orbfin-editor.css')});
      await page.addScriptTag({path:file});await page.addScriptTag({path:path.join(__dirname,'../dist/orbfin-editor.js')});
      const r=await page.evaluate(run,[k,pages]);await page.close();return {...r,errors};
    }));
    assert.deepEqual(all.flatMap(r=>[...r.problems.filter(p=>!refused.test(p)),...r.errors]),[],'Mermaid '+version);
    proved('FIGURE-16');console.log(`Editor kinds on Mermaid ${version} passed: ${all.reduce((n,r)=>n+r.count,0)} actions on ${all.flatMap(r=>r.kinds).length} kinds of figure.`);
  }}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
