// One annotation vocabulary for Orbfin figures and for Mermaid diagrams.
// Both readers validate against this table and both renderers use the same
// geometry, so a line means the same thing in either kind of code block.
//   note1: note "Check this" labels judge offset=[120,-60] color=red
const annotationSpec={
  note:  {verb:'labels',text:true, keys:['at','offset','color']},
  badge: {verb:'labels',text:true, keys:['at','offset','color']},
  frame: {verb:'labels',text:false,keys:['at','size','color','dashed']},
  image: {verb:'shows', text:false,keys:['src','alt','at','offset','size','color']}
};
const annotationStyle={
  note:{font:15,limit:210,padX:12,padY:8}, badge:{font:15,size:30},
  frame:{pad:11,region:['30%','30%']}, image:{width:160,height:120}
};
const percentValue=v=>typeof v==='string'&&/^(?:\d+\.?\d*|\.\d+)%$/.test(v)&&parseFloat(v)<=100;
const pairOf=(v,test)=>Array.isArray(v)&&v.length===2&&v.every(test);

// Returns a message for the first problem, or an empty string. onImage says
// whether the target is a picture, the only place where a region has a size.
function annotationError(n,colorOK,onImage) {
  const spec=annotationSpec[n.type];
  if(spec.text?typeof n.text!=='string'||!n.text.trim():n.text!==undefined)
    return spec.text?n.type+' needs quoted text before '+spec.verb+'.':n.type+' does not take text. Add a note instead.';
  if(n.type==='image'&&(typeof n.src!=='string'||!n.src.trim()))return 'An image needs src="asset".';
  if(n.alt!==undefined&&typeof n.alt!=='string')return 'alt must be quoted text.';
  if(n.at!==undefined&&!pairOf(n.at,percentValue))return 'at is a point inside the target, such as at=[40%,50%].';
  if(n.offset!==undefined&&!pairOf(n.offset,Number.isFinite))return 'Use offset=[dx,dy].';
  if(n.color!==undefined&&!(typeof n.color==='string'&&colorOK(n.color)))return 'Unknown color.';
  if(n.dashed!==undefined&&typeof n.dashed!=='boolean')return 'dashed is a flag.';
  if(n.type==='frame'){
    if(!onImage&&(n.at!==undefined||n.size!==undefined))return 'A frame takes at and size only on an image. Elsewhere it surrounds its target.';
    if(n.size!==undefined&&(!pairOf(n.size,percentValue)||n.size.some(v=>parseFloat(v)<=0)))return 'Use size=[width%,height%] for a frame on an image.';
  }else if(n.size!==undefined&&(!pairOf(n.size,Number.isFinite)||n.size.some(v=>v<=0)))return 'Use size=[width,height].';
  return '';
}

// Wrap like the rest of the engine, but never start a line with a closing mark.
function annotationText(text,font,limit) {
  const rows=textInfo(text,font,limit).display.split('\n');
  for(let i=1;i<rows.length;i++){
    const m=rows[i].match(/^[、。，．,.!?！？」』）)\]ー]+/);
    if(m){rows[i-1]+=m[0];rows[i]=rows[i].slice(m[0].length)}
  }
  return textInfo(rows.filter((s,i)=>s||!i||text.includes('\n')).join('\n'),font);
}
const overlaps=(a,b,air=0)=>Math.abs(a.x-b.x)<(a.w+b.w)/2+air&&Math.abs(a.y-b.y)<(a.h+b.h)/2+air;
// The point that at=[x%,y%] selects. Without at, the center.
function annotationPoint(n,target) {
  if(n.at===undefined)return {x:target.x,y:target.y};
  const [u,v]=n.at.map(s=>parseFloat(s)/100);
  return {x:target.x+(u-.5)*target.w,y:target.y+(v-.5)*target.h};
}
// Pick free space near the target. Prefer above, then below, then the corners.
// An obstacle with a weight is a wire or a caption. It costs less to cover.
function annotationSpot(target,w,h,obstacles,area) {
  let best=null;
  const holds=(o,x,y)=>Math.abs(x-o.x)<=o.w/2&&Math.abs(y-o.y)<=o.h/2;
  const inWay=obstacles.filter(o=>!o.weight||o.weight>=500).filter(o=>!holds(o,target.x,target.y));
  // The leader should not run through other shapes or their text either.
  const crossed=q=>inWay.filter(o=>[.2,.3,.4,.5,.6,.7,.8].some(t=>holds(o,target.x+(q.x-target.x)*t,target.y+(q.y-target.y)*t))).length;
  const around=[[0,-1],[0,1],[1,-1],[-1,-1],[1,1],[-1,1],[1,0],[-1,0]].filter(([,v])=>!target.beside||!v);
  for(const gap of [34,70,120,190])
    for(const [u,v] of around){
      const q={x:target.x+u*(target.w/2+w/2+gap),y:target.y+v*(target.h/2+h/2+gap),w,h};
      const outside=area?(Math.abs(q.x-area.x)+w/2>area.w/2?260:0)+(Math.abs(q.y-area.y)+h/2>area.h/2?40:0):0;
      const cost=sum(obstacles.map(o=>overlaps(o,q,o.weight?2:8)?o.weight??900:0))+crossed(q)*300+gap*2+(u&&v?25:0)+outside;
      if(!best||cost<best.cost)best={cost,q};
    }
  return best.q;
}
// Place an annotation. obstacles exclude the target. asset is {w,h} or null.
// around is the shape that a small target sits in, such as a class around a
// member. Automatic placement keeps clear of it.
function annotationBox(n,target,obstacles=[],area=null,asset=null,around=target) {
  const p=annotationPoint(n,target),[dx,dy]=n.offset??[0,0];
  if(n.type==='frame'){
    if(target.image){
      const [w,h]=(n.size??annotationStyle.frame.region).map(v=>parseFloat(v)/100);
      return {x:p.x,y:p.y,w:w*target.w,h:h*target.h};
    }
    const pad=2*annotationStyle.frame.pad;
    return {x:target.x,y:target.y,w:target.w+pad,h:target.h+pad};
  }
  if(n.type==='badge'){
    const {font,size}=annotationStyle.badge,m=textInfo(n.text,font);
    const w=Math.max(size,m.w+16),h=Math.max(size,m.h+8);
    const corner=n.at===undefined&&n.offset===undefined;
    // On a caption, sit beside the text instead of covering its last letter.
    const beside=corner&&target.h<size*1.2&&target.w?w/2:0;
    return {x:p.x+(corner?target.w/2+beside:dx),y:p.y-(corner?target.h/2:-dy),w,h};
  }
  let w,h,display;
  if(n.type==='note'){
    const {font,limit,padX,padY}=annotationStyle.note,m=annotationText(n.text,font,limit);
    w=m.w+2*padX;h=m.h+2*padY;display=m.display;
  }else if(n.size)[w,h]=n.size;
  else{
    const {width,height}=annotationStyle.image,k=asset?Math.min(width/asset.w,height/asset.h):1;
    w=Math.round(asset?asset.w*k:width);h=Math.round(asset?asset.h*k:height);
  }
  const q=n.offset?{x:p.x+dx,y:p.y+dy}:annotationSpot(around,w,h,obstacles,area);
  return {x:q.x,y:q.y,w,h,...(display===undefined?{}:{display})};
}
// The end of a leader. A named point stays exact. Otherwise stop at the edge.
// reach(u,v) is the distance from the target center to its contour.
function annotationTip(n,target,box,reach) {
  const p=annotationPoint(n,target);
  if(n.at!==undefined||!target.w||!target.h)return p;
  const x=box.x-target.x,y=box.y-target.y,l=Math.hypot(x,y);
  if(!l)return p;
  // Leave air around a caption so that the dot does not cover its letters.
  const air=target.caption?12:0,u=x/l,v=y/l;
  const d=Math.min(reach?reach(u,v):1/Math.max(2*Math.abs(u)/(target.w+air),2*Math.abs(v)/(target.h+air)),l);
  return {x:target.x+u*d,y:target.y+v*d};
}
// A leader is needed only when the tip lies outside the annotation.
const annotationLeader=(box,tip)=>Math.abs(tip.x-box.x)>box.w/2+3||Math.abs(tip.y-box.y)>box.h/2+3;
// Visit an annotation after the one it refers to. loop reports a cycle.
function annotationOrder(list,loop) {
  const byId=new Map(list.map(n=>[n.id,n])),done=new Set(),open=new Set(),out=[];
  const visit=n=>{
    if(done.has(n))return;
    if(open.has(n)){loop(n);return}
    open.add(n);
    const parent=byId.get(n[annotationSpec[n.type].verb]);
    if(parent)visit(parent);
    open.delete(n);done.add(n);out.push(n);
  };
  list.forEach(visit);
  return out;
}
