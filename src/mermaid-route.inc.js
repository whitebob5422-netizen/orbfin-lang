// Redraw connectors after a part has moved. Boxes are {x,y,w,h} with a center.
const sides={e:[1,0],w:[-1,0],s:[0,1],n:[0,-1]};
const fmt=n=>Math.round(n*100)/100;
const segmentBox=(a,b)=>({x:(a[0]+b[0])/2,y:(a[1]+b[1])/2,w:Math.abs(a[0]-b[0]),h:Math.abs(a[1]-b[1])});

// One right-angled path from side sa of a to side sb of b. oa and ob shift the
// ports along their sides. Returns the points and a cost.
function tracePath(e,sa,sb,oa,ob,scene) {
  // Parts that face each other closely leave less room for the first bend.
  const [fx,fy]=sides[sa],facing=sides[sb][0]===-fx&&sides[sb][1]===-fy;
  const room=(fx?fx*(e.b.now.x-e.a.now.x)-(e.a.now.w+e.b.now.w)/2:fy*(e.b.now.y-e.a.now.y)-(e.a.now.h+e.b.now.h)/2)-e.gap[0]-e.gap[1];
  const stub=facing&&room>8?Math.min(18,room/2):18;
  const port=(n,s,o,gap)=>{
    const [u,v]=sides[s];
    let x=n.now.x+u*n.now.w/2+(u?0:o),y=n.now.y+v*n.now.h/2+(u?o:0);
    const near=scene.contour(n,x,y,-u,-v);
    return {end:[near[0]+u*gap,near[1]+v*gap],out:[x+u*(gap+stub),y+v*(gap+stub)]};
  };
  const a=port(e.a,sa,oa,e.gap[0]),b=port(e.b,sb,ob,e.gap[1]),A=a.out,B=b.out;
  const mx=(A[0]+B[0])/2,my=(A[1]+B[1])/2;
  const detours=[];
  if(sa===sb){
    // Leave on the same side and pass clear of whatever stands in between.
    const across=sides[sa][0]?'y':'x',along=across==='x'?'y':'x',size={x:'w',y:'h'},sign=sides[sa][0]||sides[sa][1];
    const lo=Math.min(e.a.now[across],e.b.now[across]),hi=Math.max(e.a.now[across],e.b.now[across]);
    const between=scene.nodes.filter(n=>n.now[across]+n.now[size[across]]/2>lo&&n.now[across]-n.now[size[across]]/2<hi);
    const level=sign*Math.max(...between.map(n=>sign*n.now[along]+n.now[size[along]]/2))+sign*26+oa/2;
    detours.push(across==='x'?[[A[0],level],[B[0],level]]:[[level,A[1]],[level,B[1]]]);
  }
  let best=null;
  for(const via of [...detours,[],[[B[0],A[1]]],[[A[0],B[1]]],[[mx,A[1]],[mx,B[1]]],[[A[0],my],[B[0],my]]]){
    const p=[];let bad=0,cost=0;
    for(const q of [a.end,A,...via,B,b.end]){
      const last=p.at(-1),prev=p.at(-2);
      if(last&&Math.abs(last[0]-q[0])<.5&&Math.abs(last[1]-q[1])<.5)continue;
      if(prev){
        const u=[last[0]-prev[0],last[1]-prev[1]],v=[q[0]-last[0],q[1]-last[1]];
        if(Math.abs(u[0]*v[1]-u[1]*v[0])<.5){if(u[0]*v[0]+u[1]*v[1]<0)bad++;else p.pop()}
      }
      p.push(q);
    }
    for(let i=1;i<p.length;i++){
      const s=segmentBox(p[i-1],p[i]);
      if(s.w>.6&&s.h>.6)bad++;
      cost+=s.w+s.h;
      for(const n of scene.nodes){
        const own=n===e.a||n===e.b,air=own?-4:12;
        if(overlaps({...n.now,w:n.now.w+air,h:n.now.h+air},s))cost+=own?1500:700;
      }
      // Running on top of another connector would hide where each one leads.
      for(const line of scene.lines)for(let k=1;k<line.length;k++){
        const t=segmentBox(line[k-1],line[k]);
        if(s.w>s.h!==t.w>t.h)continue;
        const [near,size]=s.w>s.h?[Math.abs(s.y-t.y),(s.w+t.w)/2-Math.abs(s.x-t.x)]:[Math.abs(s.x-t.x),(s.h+t.h)/2-Math.abs(s.y-t.y)];
        if(near<6&&size>12)cost+=240;
      }
      for(const c of scene.clusters){
        if(c.titleNow&&overlaps(c.titleNow,s,4))cost+=260;
        if(c!==e.a&&c!==e.b&&!c.inner.includes(e.a)&&!c.inner.includes(e.b)&&overlaps(c.now,s))cost+=160;
      }
    }
    cost+=(p.length-2)*34+bad*4000;
    if(!best||cost<best.cost)best={points:p,cost};
  }
  return best;
}

// Choose sides, spread the ports of connectors that share a side, then trace.
function routeEdges(edges,scene) {
  const plans=new Map(),use=new Map();
  for(const e of edges){
    let best=null;
    for(const sa in sides)for(const sb in sides){
      const {cost}=tracePath(e,sa,sb,0,0,scene);
      if(!best||cost<best.cost)best={cost,sa,sb,oa:0,ob:0,na:1,nb:1};
    }
    plans.set(e,best);
    for(const [n,s,other,o,k] of [[e.a,best.sa,e.b,'oa','na'],[e.b,best.sb,e.a,'ob','nb']]){
      if(!use.has(n))use.set(n,{});
      (use.get(n)[s]??=[]).push({plan:best,n,o,k,at:sides[s][0]?other.now.y:other.now.x});
    }
  }
  for(const bySide of use.values())for(const [s,list] of Object.entries(bySide)){
    list.sort((p,q)=>p.at-q.at);
    const n=list[0].n,length=sides[s][0]?n.now.h:n.now.w;
    const step=Math.min(scene.pointed(n)?14:26,length/(list.length+1));
    list.forEach((q,i)=>{q.plan[q.o]=(i-(list.length-1)/2)*step;q.plan[q.k]=list.length});
  }
  const out=new Map();
  for(const [e,p] of plans){
    const [u,v]=sides[p.sa],[x,y]=sides[p.sb];
    if(u===-x&&v===-y){
      // Facing sides with a common span get one straight line.
      const axis=u?'y':'x',size=u?'h':'w',a=e.a.now,b=e.b.now;
      const lo=Math.max(a[axis]-a[size]/2,b[axis]-b[size]/2)+9,hi=Math.min(a[axis]+a[size]/2,b[axis]+b[size]/2)-9;
      const pa=scene.pointed(e.a),pb=scene.pointed(e.b);
      const at=p.na>1&&(!pb||p.nb>1)?a[axis]+p.oa:p.nb>1&&!pa?b[axis]+p.ob:pa&&p.na<2?a[axis]:pb&&p.nb<2?b[axis]:(lo+hi)/2;
      if(at>=lo&&at<=hi&&!(p.na>1&&p.nb>1&&p.oa!==p.ob)){p.oa=at-a[axis];p.ob=at-b[axis]}
    }
    out.set(e,tracePath(e,p.sa,p.sb,p.oa,p.ob,scene).points);
  }
  return out;
}
// The corners of a line that runs straight or at right angles, or null for a
// curve. trace holds points at small steps along the line.
function cornersOf(trace) {
  const [p,q]=[trace[0],trace.at(-1)],l=Math.hypot(q[0]-p[0],q[1]-p[1])||1;
  if(trace.every(t=>Math.abs((q[0]-p[0])*(t[1]-p[1])-(q[1]-p[1])*(t[0]-p[0]))/l<.6))return [p,q];
  const runs=[];
  for(let i=1;i<trace.length;i++){
    const [a,b]=[trace[i-1],trace[i]],dx=Math.abs(b[0]-a[0]),dy=Math.abs(b[1]-a[1]);
    const flat=dy<dx*.02?0:dx<dy*.02?1:-1;
    if(flat<0)continue;
    const at=flat?b[0]:b[1],last=runs.at(-1);
    if(last?.flat===flat&&Math.abs(last.at-at)<.6){last.steps+=1;last.end=i}
    else runs.push({flat,at,steps:1,start:i-1,end:i});
  }
  const kept=runs.filter(r=>r.steps>1);
  // Rounded corners are short. Anything longer in between is a curve.
  if(kept.length<2||kept[0].start>1||kept.at(-1).end<trace.length-2)return null;
  const out=[p];
  for(let i=1;i<kept.length;i++){
    const [a,b]=[kept[i-1],kept[i]],from=trace[a.end],to=trace[b.start];
    if(a.flat===b.flat||Math.hypot(to[0]-from[0],to[1]-from[1])>18)return null;
    out.push(a.flat?[a.at,b.at]:[b.at,a.at]);
  }
  return [...out,q];
}
// Let the corners follow two ends that moved. Every bend stays as it was, or
// the answer is null and the connector needs a new route.
function followCorners(corners,p,q,least) {
  const c=corners.map(v=>[...v]),n=c.length-1,run=(v,i)=>[v[i][0]-v[i-1][0],v[i][1]-v[i-1][1]];
  const upright=i=>{const [x,y]=run(corners,i);return Math.abs(x)<Math.abs(y)};
  c[0]=[...p];c[n]=[...q];
  if(n===1){
    const k=upright(1)?0:1;
    if(Math.abs(p[k]-q[k])>.6){
      // A step in the middle joins two ends that no longer line up.
      const m=(p[1-k]+q[1-k])/2,at=v=>k?[m,v[1]]:[v[0],m];
      c.splice(1,0,at(p),at(q));
      if(Math.abs(p[k]-q[k])<4||Math.abs(m-p[1-k])<least)return null;
    }
    return Math.sign(q[1-k]-p[1-k])===Math.sign(run(corners,1)[1-k])&&Math.abs(q[1-k]-p[1-k])>=least?c:null;
  }
  c[1][upright(1)?0:1]=p[upright(1)?0:1];
  c[n-1][upright(n)?0:1]=q[upright(n)?0:1];
  for(let i=1;i<=n;i++){
    const k=upright(i)?1:0,was=run(corners,i)[k],now=run(c,i)[k];
    if(Math.abs(now)<Math.min(Math.abs(was),i===1||i===n?least:0)-.6||was*now<0&&(i===1||i===n))return null;
  }
  return c;
}
// Round the corners of a polyline.
function pathData(points,radius=8) {
  let d='M'+points[0].map(fmt);
  for(let i=1;i<points.length-1;i++){
    const [a,b,c]=points.slice(i-1,i+2),l=Math.hypot(b[0]-a[0],b[1]-a[1]),m=Math.hypot(c[0]-b[0],c[1]-b[1]),r=Math.min(radius,l/2,m/2);
    d+='L'+[b[0]-(b[0]-a[0])/l*r,b[1]-(b[1]-a[1])/l*r].map(fmt)+'Q'+b.map(fmt)+' '+[b[0]+(c[0]-b[0])/m*r,b[1]+(c[1]-b[1])/m*r].map(fmt);
  }
  return d+'L'+points.at(-1).map(fmt);
}
