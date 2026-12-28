// Port assignment and layered wiring. Work in rendered coordinates so the
// compact, expanded and JSON representations can share exactly the same pass.
function route(all,edges){
  if(!edges.length)return;
  // Annotations sit on top of a finished drawing and never divert its wires.
  const shapes=all.filter(s=>!s.mark);
  const byId=new Map(shapes.map(s=>[s.id,s])),ports=new Map(),jobs=[];
  const rect=(x,y,w,h,air=0)=>[x-w/2-air,y-h/2-air,x+w/2+air,y+h/2+air];
  const obstacles=shapes.map(s=>{
    const a=(s.rotate||0)*Math.PI/180,c=Math.abs(Math.cos(a)),d=Math.abs(Math.sin(a));
    return rect(s.x,s.y,s.w*c+s.h*d,s.w*d+s.h*c,5);
  });
  const frames=shapes.filter(s=>s.frameFor);
  const indexFrame=new Map(frames.map(s=>[s.frameFor,s]));
  const barriers=(a,b)=>obstacles.filter((o,i)=>{
    const id=shapes[i].frameFor;
    return !id||(!a.zones?.includes(id)&&!b.zones?.includes(id));
  });
  function inside(r,o){return r[0]>=o[0]&&r[1]>=o[1]&&r[2]<=o[2]&&r[3]<=o[3]}
  const boxes=new Map(shapes.map((s,i)=>[s,obstacles[i]]));
  // A bundle may use its parent's outgoing side even if another edge
  // needs to cross a different layer. Distinct target IDs remain intact.
  const along=(s,k)=>k?s.y:s.x;
  const span=(s,k)=>{
    if(!s.rotate)return k?s.h:s.w;
    const a=s.rotate*Math.PI/180,c=Math.abs(Math.cos(a)),d=Math.abs(Math.sin(a));
    return k?s.w*d+s.h*c:s.w*c+s.h*d;
  };
  // How far a turned shape reaches along an axis, beside its center line.
  function edgeOf(s,k,side,shift){
    const most=span(s,k)/2;
    for(let d=most;d>-most;d-=.5){
      const p=k?[shift,side*d]:[side*d,shift],r=Math.hypot(...p);
      if(r<.5||r<=distance(s,p[0]/r,p[1]/r))return d;
    }
    return most;
  }
  const abs=Math.abs,min=Math.min,max=Math.max;
  for(const [i,e] of edges.entries()){
    const a=byId.get(e.from),b=byId.get(e.to);
    if(!a||!b||e.route==='direct'||['focus','zoom'].includes(a.type)||['focus','zoom'].includes(b.type))continue;
    const gaps=[0,1].map(k=>abs(along(a,k)-along(b,k))-(span(a,k)+span(b,k))/2);
    let axis=e.route==='horizontal'?0:e.route==='vertical'?1:+(gaps[1]>gaps[0]);
    if(gaps[axis]<12&&gaps[1-axis]>gaps[axis])axis=1-axis;
    if(gaps[axis]<7)continue;
    const sign=along(a,axis)<along(b,axis)?1:-1;
    const job={i,e,a,b,axis,sign,gap:gaps[axis]};
    for(const [j,s] of [a,b].entries()){
      const side=j?-sign:sign, key=[s.id,axis,side].join(':');
      if(!ports.has(key))ports.set(key,[]);
      ports.get(key).push({s,side,j,job,target:along(j?a:b,1-axis)});
    }
    jobs.push(job);
  }
  // Every wire has an independent port. Preserve author order on ties,
  // even for arrows that run in opposite directions between a pair.
  for(const list of ports.values()){
    list.sort((a,b)=>a.target-b.target||a.job.i-b.job.i);
    list.forEach(({s,side,j,job},i)=>{
      const k=job.axis,half=span(s,1-k)/2;
      const space=min(k?84:42,max(0,(s.rotate?half:2*half)-30)/max(1,list.length-1));
      const shift=(i-(list.length-1)/2)*space;
      let d=span(s,k)/2;
      if(s.rotate)d=edgeOf(s,k,side,shift);
      else if(['circle','ellipse','ring','pin'].includes(s.type))d*=Math.sqrt(max(0,1-(shift/half)**2));
      else if(s.type==='diamond')d*=1-abs(shift/half);
      else if(s.type==='cylinder'&&k)d-=s.h*.16*(1-Math.sqrt(max(0,1-(shift/half)**2)));
      job[j]=[along(s,k)+side*(d+3.5),along(s,1-k)+shift];
    });
  }
  for(const j of jobs)j.crossed=jobs.some(o=>o!==j&&o.axis===j.axis&&j.sign===o.sign&&
    Math.abs(j[0][0]-o[0][0])<2&&Math.abs(j[1][0]-o[1][0])<2&&
    (j[0][1]-o[0][1])*(j[1][1]-o[1][1])<0);
  // Segment against an axis-aligned obstacle. Also used for diagonal runs.
  function hit([x,y],[u,v],r){
    let lo=0,hi=1;
    if(max(x,u)<r[0]||min(x,u)>r[2]||max(y,v)<r[1]||min(y,v)>r[3])return false;
    if(u!==x){const a=(r[0]-x)/(u-x),b=(r[2]-x)/(u-x);lo=max(lo,min(a,b));hi=min(hi,max(a,b))}
    if(v!==y){const a=(r[1]-y)/(v-y),b=(r[3]-y)/(v-y);lo=max(lo,min(a,b));hi=min(hi,max(a,b))}
    return hi>=lo;
  }
  const overlap=(a,b)=>a[0]<b[2]&&b[0]<a[2]&&a[1]<b[3]&&b[1]<a[3];
  const lines=[],labels=[];
  function cost(p,q){
    let penalty=0;
    const dx=q[0]-p[0],dy=q[1]-p[1];
    for(const [a,b] of lines){
      const ux=b[0]-a[0],uy=b[1]-a[1],det=dx*uy-dy*ux;
      const x=a[0]-p[0],y=a[1]-p[1];
      if(abs(det)<.001){
        if(abs(x*dy-y*dx)<5*Math.hypot(dx,dy)){
          const k=abs(dx)>abs(dy)?0:1;
          if(min(max(p[k],q[k]),max(a[k],b[k]))-max(min(p[k],q[k]),min(a[k],b[k]))>2)penalty+=4600;
        }
      }else{
        const s=(x*uy-y*ux)/det,t=(x*dy-y*dx)/det;
        if(s>=0&&s<=1&&t>=0&&t<=1)penalty+=s<.02||s>.98||t<.02||t>.98?120:40;
      }
    }
    // Avoid tracing a boundary as if it were part of the connector.
    // A perpendicular crossing into or out of an endpoint zone is fine.
    if(frames.length&&(abs(dx)<.01||abs(dy)<.01)){
      const k=abs(dx)<.01?0:1, other=1-k;
      for(const z of frames){
        const u=along(z,k),r=span(z,k)/2;
        if(abs(abs(p[k]-u)-r)>6)continue;
        const v=along(z,other),s=span(z,other)/2;
        if(min(max(p[other],q[other]),v+s)-max(min(p[other],q[other]),v-s)>5)penalty+=4800;
      }
    }
    for(const l of labels)if(hit(p,q,l))penalty+=6000;
    return penalty;
  }
  const unique=arr=>arr.filter(([x,y],j)=>!j||abs(x-arr[j-1][0])+abs(y-arr[j-1][1])>.001);
  function record(pts){for(let i=1;i<pts.length;i++)lines.push([pts[i-1],pts[i]])}
  const families=new Map();
  for(const e of edges)if(e.bundle){
    if(!families.has(e.bundle))families.set(e.bundle,[]);
    families.get(e.bundle).push(e);
  }
  for(const [id,group] of families){
    const branches=jobs.filter(j=>j.e.bundle===id);
    if(branches.length!==group.length||branches.length<2)continue;
    const first=branches[0],k=first.axis,s=first.sign;
    if(branches.some(j=>j.axis!==k||j.sign!==s))continue;
    const root=branches.every(j=>j.a===first.a)?0:1;
    const common=root?first.b:first.a;
    const dir=root?-s:s;
    const swap=([u,v])=>k?[v,u]:[u,v];
    const central=branches.slice().sort((p,q)=>p[root][1]-q[root][1])[Math.floor((branches.length-1)/2)];
    const port=central[root].slice();
    if(common.type==='box')port[1]=branches.reduce((v,j)=>v+j[root][1],0)/branches.length;
    let begin=port[0]*dir,finish=min(...branches.map(j=>j[1-root][0]*dir));
    // Prefer a spine in the gap between groups over one on a border.
    let low=begin,high=finish;
    for(const z of frames){
      const ends=branches.map(j=>root?j.a:j.b);
      const here=common.zones?.includes(z.frameFor);
      if(here&&!ends.some(n=>n.zones?.includes(z.frameFor)))low=max(low,along(z,k)*dir+span(z,k)/2);
      if(!here&&ends.some(n=>n.zones?.includes(z.frameFor)))high=min(high,along(z,k)*dir-span(z,k)/2);
    }
    if(high-low<32){low=begin;high=finish}
    let best=null;
    for(const t of [.5,.36,.64,.24,.76]){
      const rail=(low+t*(high-low))*dir;
      const paths=[];
      let penalty=abs(t-.5)*100;
      for(const j of branches){
        const dest=j[1-root];
        const pts=unique([port,[rail,port[1]],[rail,dest[1]],dest].map(swap));
        if(root)pts.reverse();
        const other=barriers(j.a,j.b).filter(o=>o!==boxes.get(j.a)&&o!==boxes.get(j.b));
        for(let i=1;i<pts.length;i++){
          if(other.some(o=>hit(pts[i-1],pts[i],o)))penalty+=1e6;
          penalty+=cost(pts[i-1],pts[i]);
        }
        paths.push(pts);
      }
      if(!best||penalty<best.penalty)best={penalty,paths,rail};
    }
    if(best.penalty>=4500)continue;
    const cross=branches.map(j=>j[1-root][1]).concat(port[1]);
    for(const [i,j] of branches.entries()){
      j.e.joined=true;
      j.e.points=best.paths[i];record(j.e.points);
      const t=j[1-root][1];
      j.e.junctions=[t,port[1]].filter(u=>u>min(...cross)&&u<max(...cross)).map(u=>swap([best.rail,u]));
    }
  }
  // Give short connections the first choice of channels. Long skip-links
  // can take an outer lane if an intervening layer blocks the direct path.
  jobs.sort((p,q)=>p.gap-q.gap||p.i-q.i);
  for(const job of jobs){
    const {a,b,e,axis:k,sign}=job;
    if(e.joined)continue;
    const wall=barriers(a,b);
    const shared=(a.zones||[]).filter(id=>b.zones?.includes(id)).map(id=>boxes.get(indexFrame.get(id)));
    const orth=e.route==='ortho';
    const [u,v]=job[0],[x,y]=job[1],dist=abs(x-u);
    const lead=min(20,dist*.21),p=u+lead*sign,q=x-lead*sign;
    const swap=([a,b])=>k?[b,a]:[a,b];
    const clean=arr=>arr.filter(([x,y],j)=>!j||abs(x-arr[j-1][0])+abs(y-arr[j-1][1])>.001);
    const candidates=[];
    const add=(penalty,...stops)=>candidates.push({penalty,pts:clean([job[0],...stops,job[1]]).map(swap)});
    const horizontal=abs(v-y)<.01;
    if(horizontal)add(0);
    else{
      if(!orth)add(e.text||job.crossed?0:12,[p,v],[q,y]);
      for(const t of [.50,.32,.68,.21,.79]){
        const bend=u+(x-u)*t;
        add((e.text||job.crossed?25:0)+abs(.5-t)*20,[bend,v],[bend,y]);
      }
    }
    const other=wall.filter(o=>o!==boxes.get(a)&&o!==boxes.get(b));
    const rows=e.text?e.text.split('\n'):[];
    const w=max(0,...rows.map(r=>measure(r,15)))+15,h=rows.length*21+3;
    let best;
    function assess({pts,penalty}){
      let collisions=0;
      const segs=[];
      for(let j=1;j<pts.length;j++){
        const A=pts[j-1],B=pts[j];
        const d=Math.hypot(B[0]-A[0],B[1]-A[1]);
        segs.push([A,B,d]);
        penalty+=cost(A,B)+d*.017;
        for(const o of other)if(hit(A,B,o))collisions++;
      }
      penalty+=collisions*1e6;
      if(shared.some(r=>pts.some(([x,y])=>x<r[0]+9||x>r[2]-9||y<r[1]+9||y>r[3]-9)))penalty+=7000;
      if(best&&penalty>=best.penalty)return;
      let label=null,crowded=false;
      if(rows.length){
        let bestLabel=Infinity;
        for(const [A,B,d] of segs){
          const vertical=abs(B[0]-A[0])<.01;
          for(const t of [.5,.35,.65,.21,.79]){
            const cx=A[0]+(B[0]-A[0])*t,cy=A[1]+(B[1]-A[1])*t;
            for(const offset of vertical?[0,1,-1]:[0]){
              const x=cx+offset*(w/2+7),y=cy,r=rect(x,y,w,h,2);
              let value=abs(t-.5)*25+abs(offset)*6+(d*min(t,1-t)<(vertical?h:w)/2+6?65:0);
              if(wall.some(o=>overlap(r,o)))value+=50000;
              if(frames.some(f=>{
                const o=boxes.get(f);
                return overlap(r,o)&&!inside(r,[o[0]+10,o[1]+10,o[2]-10,o[3]-10]);
              }))value+=450;
              if(frames.length&&[...(a.zones||[]),...(b.zones||[])].some(id=>
                 !(a.zones?.includes(id)&&b.zones?.includes(id))&&inside(r,boxes.get(indexFrame.get(id)))))value+=40;
              if(labels.some(o=>overlap(r,o)))value+=50000;
              if(lines.some(([a,b])=>hit(a,b,r)))value+=8000;
              if(value<bestLabel){bestLabel=value;label={x,y,w,h}}
            }
          }
        }
        crowded=bestLabel>=8000;
        penalty+=bestLabel;
      }
      if(!best||penalty<best.penalty)best={pts,penalty,label,collisions,crowded};
    }
    candidates.forEach(assess);
    if(best.penalty>=4500||(!horizontal&&best.penalty>90)){
      const bounds=other.filter(o=>o[k]<max(u,x)&&o[k+2]>min(u,x));
      const around=new Set();
      for(const o of bounds){around.add(o[1-k]-18);around.add(o[3-k]+18)}
      around.add(min(v,y)-45);around.add(max(v,y)+45);
      const lanes=Array.from(around).sort((a,b)=>abs(a-v)+abs(a-y)-abs(b-v)-abs(b-y));
      const shortlist=new Set([...lanes.slice(0,12),min(...lanes),max(...lanes)]);
      for(const z of shortlist){
        if(abs(v-z)<9||abs(y-z)<9)continue;
        const r=min(38,dist*.36);
        for(const run of [lead,r]){
          const g=u+run*sign,f=x-run*sign;
          add(44+run*.25,[g,v],[g,z],[f,z],[f,y]);
          assess(candidates.pop());
        }
      }
    }
    if(best.penalty>=4200){
      // Local elbows can fail around several offset obstacles. Search a
      // compressed visibility grid only when the cheap candidates failed.
      for(const escape of [min(17,dist*.31),min(8,dist*.32)]){
        const path=orthogonalPath(swap([u+escape*sign,v]),swap([x-escape*sign,y]),wall,lines,{startAxis:k,endAxis:k});
        if(!path)continue;
        const pts=unique([swap(job[0]),...path,swap(job[1])]);
        const simple=[];
        for(const z of pts){
          const l=simple.at(-1),f=simple.at(-2);
          if(f&&((f[0]===l[0]&&l[0]===z[0])||(f[1]===l[1]&&l[1]===z[1])))simple.pop();
          simple.push(z);
        }
        assess({pts:simple,penalty:simple.length*4});
        if(best.penalty<4200)break;
      }
    }
    e.points=best.pts;
    if(best.label){
      e.caption=best.label;
      const {x,y,w,h}=best.label;
      labels.push(rect(x,y,w,h,3));
    }
    if(best.collisions)e.obstructed=true;
    if(best.crowded)e.crowded=true;
    record(best.pts);
  }
}
function wireSVG(e,include){
  const col=colors(e.color)[1],width=e.stroke||2.25,pts=e.points.map(p=>p.slice());
  const pos=p=>p.map(round).join(',');
  for(const [x,y] of pts)include(x,y,width+10,width+10);
  function head(i,j){
    const [x,y]=pts[i],[a,b]=pts[j],d=Math.hypot(a-x,b-y);
    if(!d)return '';
    const h=Math.min(10,d*.76,Math.max(4,Math.hypot(...pts[0].map((v,k)=>v-pts.at(-1)[k]))*.38));
    const dx=(a-x)/d*h,dy=(b-y)/d*h;
    pts[i]=[x+dx*.75,y+dy*.75];
    return '<polygon fill="'+col+'" points="'+[[x,y],[x+dx-dy*.49,y+dy+dx*.49],[x+dx+dy*.49,y+dy-dx*.49]].map(pos).join(' ')+'"/>';
  }
  let heads=e.kind==='<->'?head(0,1):'';
  if(e.kind!=='--')heads+=head(pts.length-1,pts.length-2);
  const d='M'+pts.map(pos).join(' L');
  const wire='<path d="'+d+'" fill="none" stroke-linejoin="round" ';
  let out=(e.joined?'':wire+'stroke="white" stroke-width="'+(width+4.5)+'"/>')+
    wire+'stroke="'+col+'" stroke-width="'+width+'"'+(e.dashed?' stroke-dasharray="6 5"':'')+'/>'+heads;
  if(e.junctions)for(const [x,y] of e.junctions)
    out+='<circle cx="'+round(x)+'" cy="'+round(y)+'" r="'+Math.max(3.4,width*1.4)+'" fill="'+col+'"/>';
  if(e.caption){
    const {x,y,w,h}=e.caption;
    include(x,y,w,h);
    out+='<rect x="'+round(x-w/2)+'" y="'+round(y-h/2)+'" width="'+w+'" height="'+h+'" rx="6" fill="white"/>'+
      textAt(e.text,x,y,15,colors(e.color)[2],650);
  }
  return out;
}
