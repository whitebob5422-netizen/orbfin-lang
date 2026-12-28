'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
const plan=new Function(fs.readFileSync(__dirname+'/../src/network.inc.js','utf8')+';return networkPlan')();
const plain=(n,width=128,height=60)=>Array.from({length:n},()=>({w:width,h:height}));
const id=i=>'id'+i;
let count=0;
function run(items,links,direction='right',acyclic=false,gap=undefined){
 const n={id:'sample',type:'network',direction,gap,children:items.map((d,i)=>({id:id(i),type:'box'}))};
 const edges=links.map(([a,b,text,kind])=>({fromNode:id(a),toNode:id(b),kind:kind||'->',text}));
 const snapshot=JSON.stringify({n,items,edges});
 const out=plan(n,items,edges);
 assert.equal(snapshot,JSON.stringify({n,items,edges}));
 assert.deepEqual(out,plan(n,items,edges),'non-deterministic');
 const {slots,w,h}=out;
 assert.equal(slots.length,items.length);
 assert.ok(w>0&&h>0&&Number.isFinite(w+h));
 const minGap=(gap??36)-1e-7;
 for(let i=0;i<slots.length;i++){
   const a=slots[i];assert.equal(a.w,items[i].w);assert.equal(a.h,items[i].h);
   assert.ok(Math.abs(a.x)+a.w/2<=w/2+1e-7);
   assert.ok(Math.abs(a.y)+a.h/2<=h/2+1e-7);
   for(let j=0;j<i;j++){
     const b=slots[j];
     assert.ok(Math.abs(a.x-b.x)>=(a.w+b.w)/2+minGap||Math.abs(a.y-b.y)>=(a.h+b.h)/2+minGap,'collision '+i+', '+j);
   }
 }
 if(acyclic)for(const [a,b] of links)if(slots[a]&&slots[b]){
   const p=slots[a],q=slots[b];
   assert.ok(direction==='down'?q.y-p.y>=(p.h+q.h)/2+89.9999:q.x-p.x>=(p.w+q.w)/2+95.9999);
 }
 count++;
 return slots;
}
const diamond=[[0,1],[0,2],[1,3],[2,3]];
for(const d of ['right','down']){
 const f=d==='right'?'x':'y',p=f==='x'?'y':'x';
 const r=run(plain(4),diamond,d,true);
 assert.equal(r[0][p],r[3][p]);assert.equal(r[1][f],r[2][f]);
 const x=run(plain(6),[[0,1],[0,2],[1,4],[2,3],[3,5],[4,5]],d,true);
 assert.equal(x[1][p],x[4][p]);assert.equal(x[2][p],x[3][p]);
 const back=run(plain(5),[[0,1],[1,2],[2,3],[3,4],[4,1]],d);
 assert.ok(back[0][f]<back[1][f]&&back[1][f]<back[2][f]&&back[2][f]<back[3][f]&&back[3][f]<back[4][f]);
 run(plain(5),[[1,0],[1,0],[1,2],[3,2],[4,3],[4,3],[0,2],[1,10],[10,1]],d,true);
 run(plain(6),[[0,1],[0,2],[1,4],[2,3],[3,5],[4,5],[1,2],[4,3],[5,1],[4,0]],d);
 run(plain(2),[[1,0,'ラベル','--'],[1,0,'説明','<->']],d,true);
 run(plain(500),[],d,true);
 run(plain(240),Array.from({length:239},(_,i)=>[i,i+1]),d,true);
 run(plain(200),Array.from({length:199},(_,i)=>[0,i+1]),d,true);
}
const label=run(plain(3),[[0,1,'水平距離'],[0,1,'水平距離'],[0,2,'説明']]);
assert.ok(label[1].x-label[0].x-128>=174);
assert.throws(()=>run(plain(3),diamond,'left'));
assert.throws(()=>run([],[]));
assert.throws(()=>run(plain(2,-100),[]));
let seed=23;
const random=()=>((seed=seed*16807%2147483647)-1)/2147483646;
for(let k=0;k<900;k++){
 const n=1+Math.floor(random()*32),weights=Array.from({length:n},()=>({w:18+random()*200,h:18+random()*120}));
 const arcs=[],acyclic=k%2===0;
 for(let j=0;j<n;j++)for(let i=0;i<n;i++)if(i!==j&&(!acyclic||i<j)&&random()<(k%8)/25&&arcs.length<250){
   arcs.push([i,j,random()<.5?'日本語':'','->']);
 }
 run(weights,arcs,k%5===0?'down':'right',acyclic,random()*125);
}
console.log(count,'networks passed: bounds, node separation, layer ordering, label clearance, cycles, reverse, invalid input and determinism');
