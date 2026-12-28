const fs=require('node:fs'), vm=require('node:vm'),assert=require('node:assert/strict');
const plan=vm.runInNewContext(fs.readFileSync(__dirname+'/../src/polar.inc.js','utf8')+';polarPlan');
let seed=33;
const rnd=()=>((seed=seed*16807%2147483647)-1)/2147483646;
let testCount=0;
function run(type,sizes,gap) {
 const n={id:'test',type,gap};
 const {slots,w,h}=plan(n,sizes),shift=plan(n,sizes,{x:31,y:70,w:1,h:1});
 assert(slots.length===sizes.length);
 assert(w>0&&h>0&&Number.isFinite(w)&&Number.isFinite(h));
 const minGap=gap??(type==='radial'?32:type==='cluster'?14:20);
 for(let i=0;i<slots.length;i++){
   const p=slots[i];
   assert(Math.abs(p.x+31-shift.slots[i].x)<1e-7);
   assert(Math.abs(p.y+70-shift.slots[i].y)<1e-7);
   assert(Math.abs(p.x)+p.w/2<=w/2+1e-7);
   assert(Math.abs(p.y)+p.h/2<=h/2+1e-7);
   for(let j=0;j<i;j++){
     const q=slots[j];
     assert(Math.abs(p.x-q.x)>=(p.w+q.w)/2+minGap-1e-7 || Math.abs(p.y-q.y)>=(p.h+q.h)/2+minGap-1e-7);
   }
   if(type==='radial'&&i>0)for(let j=1;j<slots.length;j++)if(j!==i){
     const q=slots[j],hub=slots[0];
     const dx=p.x-hub.x,dy=p.y-hub.y;
     let lo=0,hi=1;
     for(const [d,o,r] of [[dx,q.x-hub.x,q.w/2+4.9],[dy,q.y-hub.y,q.h/2+4.9]]){
       if(Math.abs(d)<1e-9){if(Math.abs(o)>r)lo=2;continue}
       lo=Math.max(lo,Math.min((o-r)/d,(o+r)/d));
       hi=Math.min(hi,Math.max((o-r)/d,(o+r)/d));
     }
     assert(lo>hi,'spoke hits a label');
   }
 }
 testCount++;return {w,h,slots};
}
for(const [type,k] of [['cluster',1],['orbit',2],['radial',3]]){
 for(let count=0;count<k;count++)assert.throws(()=>plan({type},Array.from({length:count},()=>({w:10,h:5}))));
 for(let count=k;count<=18;count++){
  const {w,h,slots}=run(type,Array.from({length:count},(_,i)=>i===0&&type==='radial'?{w:135,h:135}:{w:144,h:66}));
  for(let k=0;k<20;k++){
   run(type,Array.from({length:count},()=>({w:rnd()*220+36,h:rnd()*100+20})),rnd()*36);
  }
 }
 for(const count of [25,50,130,500])run(type,Array.from({length:count},()=>({w:100,h:60})),22);
}
console.log(testCount,'passed');
