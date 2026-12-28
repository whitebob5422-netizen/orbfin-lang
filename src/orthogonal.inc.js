// A* on obstacle-aligned tracks. Callers supply padded, closed rectangles.
// Screen units, no scale-dependent pixel raster or external routing library.
function orthogonalPath(start,end,obstacles,lines=[],options={}){
  const valid=(a,n)=>Array.isArray(a)&&a.length===n&&a.every(Number.isFinite);
  if(!valid(start,2)||!valid(end,2)||!Array.isArray(obstacles)||obstacles.length>512||
     !Array.isArray(lines)||lines.length>4096||!options)return null;
  for(const line of lines)if(!Array.isArray(line)||!valid(line[0],2)||!valid(line[1],2))return null;
  for(const r of obstacles){
    if(!valid(r,4)||r[0]>r[2]||r[1]>r[3])return null;
    for(const [x,y] of [start,end])if(x>=r[0]&&x<=r[2]&&y>=r[1]&&y<=r[3])return null;
  }
  if(start[0]===end[0]&&start[1]===end[1])return [start.slice()];
  // Put a track just outside each face. In narrow corridors use the
  // midpoint, so even a slit thinner than the usual clearance survives.
  const tracks=[0,1].map(k=>{
    const a=start[k],b=end[k],axis=new Set([a,b,(a+b)/2,a-12,a+12,b-12,b+12]);
    const low=new Set(obstacles.map(r=>r[k])),high=new Set(obstacles.map(r=>r[k+2]));
    const faces=[...new Set([...low,...high])].sort((u,v)=>u-v);
    for(const [i,v] of faces.entries()){
      if(low.has(v))axis.add(i?Math.max(v-10,(faces[i-1]+v)/2):v-10);
      if(high.has(v))axis.add(i+1<faces.length?Math.min(v+10,(faces[i+1]+v)/2):v+10);
    }
    return [...axis].sort((u,v)=>u-v);
  });
  const [xs,ys]=tracks,W=xs.length,N=W*ys.length;
  if(N>128000)return null;
  // Positive edges store the same cost in either traversal direction.
  const cost=[new Float64Array(N),new Float64Array(N)];
  function lower(a,v){
    let l=0,r=a.length;
    while(l<r){const i=(l+r)>>1;if(a[i]<v)l=i+1;else r=i}
    return l;
  }
  for(const k of [0,1]){
    const u=tracks[k],v=tracks[1-k],tab=cost[k];
    const index=(i,j)=>k?i*W+j:j*W+i;
    for(const r of obstacles){
      const from=Math.max(0,lower(u,r[k])-1);
      const hi=lower(u,r[k+2]),last=Math.min(u.length-2,hi-(u[hi]===r[k+2]?0:1));
      for(let j=lower(v,r[1-k]);j<v.length&&v[j]<=r[3-k];j++)
        for(let i=from;i<=last;i++)tab[index(i,j)]=Infinity;
    }
    // Crossing a wire has a modest cost. Sharing its length is expensive.
    for(const [p,q] of lines){
      const s=p[k],t=q[k],a=p[1-k],b=q[1-k];
      if(a===b){
        const lo=Math.min(s,t),hi=Math.max(s,t);
        for(let j=lower(v,a-4);j<v.length&&v[j]<=a+4;j++){
          for(let i=Math.max(0,lower(u,lo)-1);i<u.length-1&&u[i]<hi;i++){
            const len=Math.min(hi,u[i+1])-Math.max(lo,u[i]);
            if(len>0)tab[index(i,j)]+=30*len+80;
          }
        }
      }else{
        for(let j=lower(v,Math.min(a,b));j<v.length&&v[j]<=Math.max(a,b);j++){
          const x=s+(v[j]-a)*(t-s)/(b-a),i=lower(u,x);
          if(x===u[i]){
            if(i>0)tab[index(i-1,j)]+=14;
            if(i<u.length-1)tab[index(i,j)]+=14;
          }else if(i>0&&i<u.length)tab[index(i-1,j)]+=28;
        }
      }
    }
  }
  // Retain both arrival axes per point. Losing one could discard the
  // cheapest continuation at the next turn. Each state is queued at most once
  // concurrently, with decrease-key instead of accumulating stale entries.
  const score=new Float64Array(2*N).fill(Infinity),total=new Float64Array(2*N);
  const parent=new Int32Array(2*N).fill(-1),pos=new Int32Array(2*N).fill(-1);
  const heap=[];
  const before=(a,b)=>total[a]<total[b]||(total[a]===total[b]&&a<b);
  function put(i,id){heap[i]=id;pos[id]=i}
  function enqueue(id,f){
    total[id]=f;
    let i=pos[id]<0?heap.length:pos[id];
    while(i>0){
      const up=(i-1)>>1;
      if(!before(id,heap[up]))break;
      put(i,heap[up]);i=up;
    }
    put(i,id);
  }
  function pop(){
    const top=heap[0],last=heap.pop();
    pos[top]=-2;
    if(heap.length){
      let i=0;
      while(2*i+1<heap.length){
        let child=2*i+1;
        if(child+1<heap.length&&before(heap[child+1],heap[child]))child++;
        if(!before(heap[child],last))break;
        put(i,heap[child]);i=child;
      }
      put(i,last);
    }
    return top;
  }
  const cell=p=>ys.indexOf(p[1])*W+xs.indexOf(p[0]);
  const startCell=cell(start),goal=cell(end),turn=24;
  const mx=(start[0]+end[0])/2,my=(start[1]+end[1])/2;
  for(const k of [0,1]){
    const id=2*startCell+k;
    score[id]=options.startAxis===1-k?turn+1:0;
    enqueue(id,score[id]);
  }
  while(heap.length){
    const id=pop(),here=id>>1,i=here%W,j=(here/W)|0;
    if(here===goal){
      const path=[];
      for(let s=id;s!==-1;s=parent[s]){
        const n=s>>1,x=xs[n%W],y=ys[(n/W)|0];
        const a=path.at(-1),b=path.at(-2);
        if(b&&(x===a[0]&&x===b[0]||y===a[1]&&y===b[1]))path.pop();
        path.push([x,y]);
      }
      return path.reverse();
    }
    const visit=(n,x,y,k)=>{
      const dest=2*n+k;
      if(pos[dest]===-2)return;
      const penalty=cost[k][Math.min(n,here)];
      if(!Number.isFinite(penalty))return;
      let g=score[id]+Math.abs(x-xs[i])+Math.abs(y-ys[j])+penalty;
      if((id&1)!==k)g+=turn+Math.min(.5,(Math.abs(xs[i]-mx)+Math.abs(ys[j]-my))*.0001);
      if(n===goal&&options.endAxis===1-k)g+=turn+1;
      if(g>=score[dest])return;
      score[dest]=g;parent[dest]=id;
      enqueue(dest,g+Math.abs(end[0]-x)+Math.abs(end[1]-y));
    };
    if(i>0)visit(here-1,xs[i-1],ys[j],0);
    if(i+1<W)visit(here+1,xs[i+1],ys[j],0);
    if(j>0)visit(here-W,xs[i],ys[j-1],1);
    if(j+1<ys.length)visit(here+W,xs[i],ys[j+1],1);
  }
  return null;
}
