'use strict';
const proved=require('./proof.cjs');
const fs=require('node:fs'),assert=require('node:assert/strict');
const route=new Function(fs.readFileSync(__dirname+'/../src/orthogonal.inc.js','utf8')+';return orthogonalPath')();
function clear(a,b,r){
  return Math.max(a[0],b[0])<r[0]||Math.min(a[0],b[0])>r[2]||
         Math.max(a[1],b[1])<r[1]||Math.min(a[1],b[1])>r[3];
}
function test(a,b,boxes=[],lines=[],options={},possible=true){
  const args=[a,b,boxes,lines,options],snapshot=JSON.stringify(args);
  const path=route(...args);
  assert.equal(JSON.stringify(args),snapshot,'input changed');
  assert.deepEqual(route(...args),path,'non-deterministic search');
  if(!possible){assert.equal(path,null);return}
  assert.ok(path,'lost a feasible route');
  assert.deepEqual(path[0],a);assert.deepEqual(path.at(-1),b);
  for(let i=1;i<path.length;i++){
    const p=path[i-1],q=path[i];
    assert.ok((p[0]===q[0])!==(p[1]===q[1]),'zero or diagonal run');
    if(i>1)assert.ok((p[0]===q[0])!==(p[0]===path[i-2][0]),'unsimplified run');
    for(const r of boxes)assert.ok(clear(p,q,r),'a closed obstacle was touched');
  }
  return path;
}
const start=[-60,0],end=[60,0];
assert.equal(test(start,start).length,1);
assert.equal(test(start,end).length,2);
assert.equal(test(start,end,[],[[[0,-100],[0,100]]]).length,2);
assert.ok(test(start,end,[],[[start,end]]).length>2);
for(const k of [0,1]){
  const path=test(start,[60,100],[],[],{startAxis:k,endAxis:k});
  assert.equal(path.length,4);
  assert.equal(path[0][1-k],path[1][1-k]);
  assert.equal(path.at(-1)[1-k],path.at(-2)[1-k]);
}
test(start,end,[[60,-10,80,10]],[],{},false);
test(start,end,[[-70,-10,-68,10],[-52,-10,-50,10],[-68,-10,-52,-8],[-68,8,-52,10]],[],{},false);
test(start,end,[[-10,-100,10,0],[-10,.3,10,100]]);
test(start,end,[[0,0,0,0]]);
const gates=Array.from({length:80},(_,i)=>i%2?[i*9,-10000,i*9+6,5]:[i*9,-5,i*9+6,10000]);
assert.ok(test([-12,0],[732,0],gates).length>=160);
assert.equal(route(start,end,Array(513).fill([0,-30,10,30])),null);
assert.equal(route(start,end,[[1,0,NaN,0]]),null);
assert.equal(route(start,end,[[10,0,0,0]]),null);

// Independent feasibility oracle. For these integer walls a half-unit grid
// contains each possible corridor and one unobstructed outer ring.
function reachable(start,end,walls){
  const W=29,blocked=new Uint8Array(W*W);
  for(const [x,y,u,v] of walls)for(let i=x*2+2;i<=u*2+2;i++)
    for(let j=y*2+2;j<=v*2+2;j++)blocked[j*W+i]=1;
  const id=([x,y])=>(y*2+2)*W+x*2+2;
  const stack=[id(start)],goal=id(end);
  if(blocked[stack[0]]||blocked[goal])return false;
  blocked[stack[0]]=1;
  while(stack.length){
    const x=stack.pop();
    if(x===goal)return true;
    for(const offset of [1,-1,W,-W]){
      const y=x+offset;
      if(y<0||y>=W*W||blocked[y]||Math.abs(y%W-x%W)>1)continue;
      stack.push(y);blocked[y]=1;
    }
  }
  return false;
}
let seed=42;
const rand=n=>Math.floor((seed=seed*16807%2147483647)/2147483647*n),pair=()=>[rand(13),rand(13)];
for(let i=0;i<500;i++){
  const a=pair(),b=pair();
  const walls=Array.from({length:rand(27)},()=>{
    const [x,y]=pair();
    return [x,y,Math.min(12,x+rand(6)),Math.min(12,y+rand(6))];
  }).filter(r=>clear(a,a,r)&&clear(b,b,r));
  const lines=Array.from({length:rand(5)},()=>[pair(),pair()]);
  test(a,b,walls,lines,{startAxis:rand(2),endAxis:rand(2)},reachable(a,b,walls));
}
proved('LANG-03');console.log('Orthogonal routing passed: 500 oracle checks, 80 staggered barriers, closed walls, path simplification and wire costs.');
