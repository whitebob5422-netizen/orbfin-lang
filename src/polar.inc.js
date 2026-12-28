// Position natural rectangles. The optional frame supplies a center, not a
// scale factor: text stays readable even when the host asks for a small box.
function polarPlan(n, sizes, frame=null) {
  const isHub = n.type==='radial', packed = n.type==='cluster';
  const error = s => { throw new Error(n.id+' — '+s); };
  if(!packed && !isHub && n.type!=='orbit')error('Unknown layout.');
  const count = sizes.length, minimum = packed ? 1 : isHub ? 3 : 2;
  if(count<minimum)error(isHub ? 'radial needs a hub followed by at least two items.' :
    packed ? 'cluster needs at least one item.' : 'orbit needs at least two items.');
  const gap = n.gap ?? (packed ? 14 : isHub ? 32 : 20);
  if(!Number.isFinite(gap) || gap<0)error('gap must be a nonnegative number.');
  if(sizes.some(s=>![s.w,s.h].every(v=>Number.isFinite(v)&&v>0)))error('Expected positive item dimensions.');
  const cx = frame?.x ?? 0, cy = frame?.y ?? 0;
  const avg = k => sizes.reduce((sum,s)=>sum+s[k],0)/count;
  const mw = avg('w'), mh = avg('h');
  let best, cost = Infinity;
  // Center the actual bounds rather than the mathematical hub. Odd numbers
  // of satellites and mixed label lengths need different margins per side.
  function consider(points,preferred,penalty,weight=1) {
    let l=Infinity,t=Infinity,r=-Infinity,b=-Infinity;
    points.forEach(({x,y},i)=>{
      const {w,h}=sizes[i];
      l=Math.min(l,x-w/2); r=Math.max(r,x+w/2);
      t=Math.min(t,y-h/2); b=Math.max(b,y+h/2);
    });
    const w=r-l,h=b-t;
    const score=weight*Math.sqrt(w*h)*Math.exp(penalty*Math.abs(Math.log(w/h/preferred)));
    if(score>=cost)return;
    cost=score;
    best={w,h,slots:points.map(({x,y},i)=>({
      x:cx+x-(l+r)/2,y:cy+y-(t+b)/2,w:sizes[i].w,h:sizes[i].h
    }))};
  }
  if(packed) {
    // Approximate a disk with horizontal rows sampled at their midpoints.
    // Adjacent equal-length rows are staggered to avoid a rectangular grid.
    const expected=Math.sqrt(count*(mw+gap)/(mh+gap)/1.48);
    const low=count<=20 ? 1 : Math.max(1,Math.floor(expected*.6));
    const high=Math.min(count, Math.max(low,Math.ceil(expected*1.5)+1));
    for(let rows=Math.min(low,count);rows<=high;rows++) {
      const chord=Array.from({length:rows},(_,i)=>Math.sqrt(1-((2*i+1)/rows-1)**2));
      const total=chord.reduce((a,b)=>a+b,0);
      const lengths=chord.map(v=>1+(count-rows)*v/total);
      const sizesByRow=lengths.map(Math.floor);
      const remainder=count-sizesByRow.reduce((a,b)=>a+b,0);
      lengths.map((v,i)=>({i,f:v-sizesByRow[i]}))
        .sort((a,b)=>b.f-a.f||a.i-b.i)
        .slice(0,remainder).forEach(({i})=>sizesByRow[i]++);
      // Score a symmetric honeycomb candidate too. With eight items,
      // for example, three, two and three keep both outer rows balanced.
      const variants=[sizesByRow];
      if(count%rows===Math.ceil(rows/2)&&rows%2===1&&rows>1)
        variants.push(Array.from({length:rows},(_,j)=>Math.floor(count/rows)+(j%2===0?1:0)));
      for(const sizesByRow of variants) {
        const positions=[];
        let y=0;
        sizesByRow.forEach((len,j)=>{
          const row=sizes.slice(positions.length,positions.length+len);
          const height=Math.max(...row.map(s=>s.h));
          const width=row.reduce((acc,s)=>acc+s.w,0)+(len-1)*gap;
          const stagger=len===sizesByRow[j-1]||len===sizesByRow[j+1];
          let x=-width/2+(stagger ? (j%2?1:-1)*Math.min((mw+gap)/4,height*.46) : 0);
          for(const item of row) {
            positions.push({x:x+item.w/2,y:y+height/2});
            x+=item.w+gap;
          }
          y+=height+gap;
        });
        const unequal=sizesByRow.reduce((sum,len,j)=>sum+Math.abs(len-sizesByRow[rows-1-j]),0);
        consider(positions,1.56,.43,1+.04*unequal/rows);
      }
    }
    return best;
  }

  const satellites=count-(isHub?1:0);
  const unit=sizes.map((s,i)=>{
    if(isHub&&i===0)return {x:0,y:0};
    const index=i-(isHub?1:0);
    if(satellites===2)return {x:index?1:-1,y:0};
    const theta=index*2*Math.PI/satellites - Math.PI/2;
    const snap=v=>Math.abs(v)<1e-10 ? 0 : v;
    return {x:snap(Math.cos(theta)),y:snap(Math.sin(theta))};
  });
  // For a chosen ellipse ratio, a single scale controls all positions.
  // Each pair contributes a lower bound on that scale. One separated axis
  // suffices. Testing several ratios avoids waste with long horizontal labels.
  const preferred=Math.max(.88,Math.min(2.1,Math.sqrt(mw/mh)*1.12));
  const ratios=count>128||satellites===2 ? [preferred] :
    [1,1.12,1.25,1.4,1.55,1.7,1.85,2,2.2,2.5,2.8,preferred];
  const ratioFor=(d,extent)=>d<1e-10 ? Infinity : extent/d;
  for(const aspect of ratios) {
    const p=unit.map(u=>({x:u.x*aspect,y:u.y}));
    let radius=0;
    for(let i=0;i<count;i++){
      for(let j=0;j<i;j++){
        const xgap=ratioFor(Math.abs(p[i].x-p[j].x),(sizes[i].w+sizes[j].w)/2+gap);
        const ygap=ratioFor(Math.abs(p[i].y-p[j].y),(sizes[i].h+sizes[j].h)/2+gap);
        radius=Math.max(radius,Math.min(xgap,ygap));
      }
    }
    if(isHub){
      // A spoke must also miss every unrelated label. Test separation along
      // X, Y or the normal of the spoke, using a small allowance for ink.
      const span=(u,v)=>Math.max(0,Math.min(0,u)-v,v-Math.max(0,u));
      for(let i=1;i<count;i++){
        const a=p[i];
        for(let j=1;j<count;j++){
          if(j===i)continue;
          const b=p[j], x=sizes[j].w/2+5, y=sizes[j].h/2+5;
          const outside=Math.min(ratioFor(span(a.x,b.x),x),ratioFor(span(a.y,b.y),y),
            ratioFor(Math.abs(a.x*b.y-a.y*b.x),Math.abs(a.y)*x+Math.abs(a.x)*y));
          radius=Math.max(radius,outside);
        }
      }
    }else if(satellites>2){
      // Preserve visible negative space at the middle of an orbit.
      for(let j=0;j<count;j++)radius=Math.max(radius,Math.min(
        ratioFor(Math.abs(p[j].x),sizes[j].w/2+mw*.28+gap/2),
        ratioFor(Math.abs(p[j].y),sizes[j].h/2+mh*.28+gap/2)));
    }
    radius+=.001;
    consider(p.map(v=>({x:v.x*radius,y:v.y*radius})),preferred,.32);
  }
  return best;
}
