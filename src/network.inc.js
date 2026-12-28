// Layer directed networks without altering the authored nodes or connectors.
// Use u along the flow and v across it. Only the final projection swaps axes.
function networkPlan(n,items,edges=[]) {
  const failPlan=msg=>{throw Error(n.id+' — '+msg)};
  const direction=n.direction??'right', down=direction==='down', gap=n.gap??36;
  if(!down&&direction!=='right')failPlan('direction must be right or down.');
  if(!Number.isFinite(gap)||gap<0)failPlan('Expected a nonnegative gap.');
  if(!items.length||items.length!==n.children.length)failPlan('Expected one measurement per network item.');
  const vertices=items.map(({w,h},i)=>{
    if(![w,h].every(v=>Number.isFinite(v)&&v>0))failPlan('Expected positive item dimensions.');
    if(n.children[i].children)failPlan('Use individual shapes inside a network.');
    return {i,len:down?h:w,span:down?w:h,incoming:0,out:new Set(),near:new Set(),rank:-1};
  });
  const byId=new Map(n.children.map((c,i)=>[c.id,vertices[i]]));
  // Repeated links need space for labels but must not distort graph ordering.
  const links=[];
  for(const e of edges){
    const a=byId.get(e?.fromNode), b=byId.get(e?.toNode);
    if(!a||!b||a===b)continue;
    if(!a.out.has(b)){a.out.add(b);b.incoming++}
    a.near.add(b);b.near.add(a);
    const rows=typeof e.text==='string'&&e.text ? e.text.split('\n') : [];
    const w=Math.max(0,...rows.map(t=>[...t].reduce((u,c)=>u+(c.charCodeAt(0)<128?10:16),0)));
    links.push({a,b,w,h:rows.length*22});
  }

  function component(nodes){
    const layers=[];
    // Kahn ordering, with a deterministic cycle break when no source remains.
    // Back links keep their direction and are left to the edge router.
    const pending=new Set(nodes);
    while(pending.size){
      let x;
      for(const v of pending){
        if(!x||v.incoming<x.incoming)x=v;
        if(x.incoming===0)break;
      }
      pending.delete(x);
      x.rank=1+Math.max(-1,...Array.from(x.near,v=>v.rank));
      (layers[x.rank]??=[]).push(x);
      for(const y of x.out)y.incoming--;
    }
    const pairs=[],members=new Set(nodes);
    for(const a of nodes)for(const b of a.near)if(a.rank<b.rank)pairs.push([a,b]);
    const widths=layers.map(row=>Math.max(...row.map(v=>v.len)));
    const spacing=layers.map(()=>Math.max(gap,down?90:96));
    const annotations=layers.map(()=>[]);
    for(const e of links)if(members.has(e.a)&&e.w){
      const j=Math.min(e.a.rank,e.b.rank);
      annotations[j].push(e);
    }
    annotations.forEach((list,j)=>{
      for(const e of list)spacing[j]=Math.max(spacing[j],
        down ? e.h+72 : e.w+(list.length>1?110:72));
    });

    // Sweep both ways; a later pass may trade one crossing for several others.
    // Preserve the best ordering found, with edge length as the tiebreaker.
    const setOrder=row=>row.forEach((v,i)=>v.order=(i+.5)/row.length);
    layers.forEach(setOrder);
    let best, least=Infinity;
    function save(){
      let score=0;
      for(let i=0;i<pairs.length;i++){
        const [a,b]=pairs[i];
        score+=Math.abs(a.order-b.order)/(pairs.length+1);
        for(let j=0;j<i;j++){
          const [c,d]=pairs[j];
          if(a.rank===c.rank&&b.rank===d.rank&&(a.order-c.order)*(b.order-d.order)<0)score++;
        }
      }
      if(score<least){least=score;best=layers.map(row=>row.slice())}
    }
    save();
    const reverse=layers.slice().reverse();
    for(let pass=0;pass<6&&least>0;pass++){
      const forward=pass%2===0;
      for(const row of forward?layers:reverse){
        for(const v of row){
          let sum=0,weight=0;
          for(const p of v.near)if(forward?p.rank<v.rank:p.rank>v.rank){
            const f=1/Math.abs(v.rank-p.rank);sum+=p.order*f;weight+=f;
          }
          v.key=weight?sum/weight:v.order;
        }
        row.sort((a,b)=>a.key-b.key);
        setOrder(row);
      }
      save();
    }

    // Give parallel chains shared tracks, including where the two ends use
    // unlike shapes. Only the clearance expands, never the drawn boxes.
    for(let i=0;i<best.length;){
      let j=i+1;
      while(j<best.length&&best[i].length===best[j].length&&
        best[j].every((v,k)=>v.near.has(best[j-1][k])))j++;
      if(j>i+1&&best[i].length>1){
        const group=best.slice(i,j);
        for(let k=0;k<best[i].length;k++){
          const lane=Math.max(...group.map(row=>row[k].span));
          for(const row of group)row[k].span=lane;
        }
      }
      i=j;
    }
    const occupied=best.map(row=>row.reduce((t,v)=>t+v.span+gap,-gap));
    const span=Math.max(...occupied);
    let length=0;
    best.forEach((row,j)=>{
      let edge=-span/2;
      for(const v of row){
        v.u=length+widths[j]/2;
        v.base=edge+v.span/2;
        v.v=v.base+(span-occupied[j])/2;
        edge+=v.span+gap;
      }
      length+=widths[j]+(j<best.length-1?spacing[j]:0);
    });
    // Align chains and branches. Increasing offsets from a packed row preserve
    // both order and clearance. Pool adjacent offsets that violate that rule.
    for(let pass=0;pass<20;pass++)for(let r=0;r<best.length;r++){
      const j=pass%2?best.length-1-r:r,row=best[j],slack=span-occupied[j];
      if(slack<=0)continue;
      const pools=[];
      for(const v of row){
        let shift=0,weight=0;
        for(const p of v.near){
          const f=1/Math.abs(v.rank-p.rank);
          shift+=f*(p.v-v.base);weight+=f;
        }
        const cur={shift,weight:weight||1,count:1};
        while(pools.length){
          const last=pools.at(-1);
          if(last.shift*cur.weight<=cur.shift*last.weight)break;
          pools.pop();
          cur.shift+=last.shift;cur.weight+=last.weight;cur.count+=last.count;
        }
        pools.push(cur);
      }
      let i=0;
      for(const block of pools){
        const shift=Math.max(0,Math.min(slack,block.shift/block.weight));
        for(let k=0;k<block.count;k++,i++)row[i].v=row[i].base+shift;
      }
    }
    return {nodes,length,span};
  }

  // Separate weak components. Pack many isolated pieces across several bands.
  const parts=[],seen=new Set();
  for(const v of vertices)if(!seen.has(v)){
    const group=[v];seen.add(v);
    for(const a of group)for(const b of a.near)if(!seen.has(b)){seen.add(b);group.push(b)}
    parts.push(component(group.sort((a,b)=>a.i-b.i)));
  }
  const sep=Math.max(gap,52),area=parts.reduce((s,p)=>s+(p.span+sep)*(p.length+sep),0);
  const target=Math.max(...parts.map(p=>p.length),Math.sqrt(area*(down ? 0.7 : 1.5))-sep);
  const bands=[];
  for(const p of parts){
    let band=bands.at(-1);
    if(!band||band.len+sep+p.length>target){
      band={parts:[],len:0,span:0};bands.push(band);
    }
    band.len+=(band.parts.length?sep:0)+p.length;
    band.span=Math.max(band.span,p.span);band.parts.push(p);
  }
  const length=Math.max(...bands.map(b=>b.len)),span=bands.reduce((s,b)=>s+b.span+sep,-sep);
  let top=-span/2;
  const slots=items.map(()=>null);
  for(const band of bands){
    let left=-band.len/2;
    for(const p of band.parts){
      for(const v of p.nodes){
        const u=v.u+left,t=top+band.span/2+v.v;
        const {w,h}=items[v.i];
        slots[v.i]={x:down?t:u,y:down?u:t,w,h};
      }
      left+=p.length+sep;
    }
    top+=band.span+sep;
  }
  return {w:down?span:length,h:down?length:span,slots};
}
