// Intrinsic sizing is independent of a DOM, device pixel ratio and available fonts.
// It deliberately leaves a little room for cross-platform text metrics.
const polarTypes=new Set(['radial','orbit','cluster']);
const squareTypes=new Set(['circle','ring','pin','star','burst','line']);
const locations=['at','in','ref','left','right','above','below'];
const positioned=n=>locations.some(k=>own(n,k));
const sum=a=>a.reduce((t,x)=>t+x,0);
const maxOf=(a,k)=>Math.max(0,...a.map(v=>v[k]));
const digit=x=>Math.round(x*10000)/10000;
function advance(c){
  if(/[\u0300-\u036f\ufe0e\ufe0f\u200d]/u.test(c))return 0;
  if(/[MW@%]/.test(c))return 1.04;
  if(/[A-Z]/.test(c))return .81;
  return c.charCodeAt(0)<128 ? .66 : 1.06;
}
function textInfo(text,fs,limit=Infinity){
  const lines=[];
  for(const line of String(text??'').split('\n')){
    let row='',width=0;
    for(const token of line.match(/[A-Za-z0-9_.-]+|./gu)||[]){
      const chars=Array.from(token);
      const units=sum(chars.map(advance))*fs;
      if(units<=limit){
        if(row && width+units>limit){lines.push(row.trimEnd());width=0;row=''}
        if(!row&&token===' '&&lines.length)continue;
        row+=token;width+=units;
      }else for(const ch of chars){
        const cw=advance(ch)*fs;
        if(row&&width+cw>limit){lines.push(row);width=0;row=''}
        row+=ch;width+=cw;
      }
    }
    lines.push(row);
  }
  const value=lines.join('\n');
  return {display:value.length<=500?value:String(text??''),w:Math.ceil(Math.max(...lines.map(t=>sum(Array.from(t).map(advance))))*fs),
    h:Math.ceil(lines.length*fs*1.35)};
}
function intrinsicLeaf(n,assets,excerpt){
  const fs=n.font??(n.type==='code'?16:18);
  const txt=n.type==='code'?excerpt(n):n.text;
  const limit=({code:Infinity,text:540,box:310})[n.type]??210;
  const paragraph=n.type==='text'&&(n.rich||n.wrap!==undefined||n.leading!==undefined);
  const m=paragraph?paragraphInfo(txt??'',fs,n):textInfo(txt,fs,limit);
  let tw=m.w+(n.highlight?fs*.46:0),th=m.h;
  let w=Math.max(128,tw+42),h=Math.max(60,th+28);
  switch(n.type){
    case 'box': if(n.src)({w,h}=Core.photoBoxSize(own(assets,n.src)?assets[n.src]:null,tw,txt?th:0)); break;
    case 'image':{
      const a=assets[n.src??n.id], [iw,ih]=Core.assetOK(a)?[a.w,a.h]:[600,400];
      const k=Math.min(500/iw,320/ih);
      w=Math.max(1,iw*k);h=Math.max(1,ih*k);break;
    }
    case 'zoom': w=h=184;break;
    case 'pin': w=h=Math.max(34,tw+13);break;
    case 'text':case 'code': w=tw+8;h=th+4;break;
    case 'circle':case 'ring': w=h=Math.max(92,Math.hypot(tw,th)+34);break;
    case 'star':case 'burst':w=h=Math.max(118,Math.hypot(tw,th)*2.35+22);break;
    case 'pentagon':case 'polygon':case 'octagon':case 'hexagon':
      w=h=Math.max(104,Math.hypot(tw,th)*((n.sides===3)?2.25:1.36)+30);break;
    case 'triangle':w=Math.max(136,tw*2.25+36);h=Math.max(108,th*2.8+24);break;
    case 'diamond':w=Math.max(140,tw*1.95+40);h=Math.max(102,th*2+48);break;
    case 'cylinder':h=Math.max(94,th*1.75+36);break;
    case 'ellipse':case 'cloud':w=Math.max(152,tw*1.4+44);h=Math.max(94,th*1.8+34);break;
    case 'trapezoid':case 'parallelogram':w=Math.max(148,tw*1.5+42);h=Math.max(72,th+34);break;
    case 'doubleArrow':case 'arrow':w=Math.max(168,tw*1.65+44);h=Math.max(88,th*2.5+28);break;
    case 'chevron':w=Math.max(148,tw+82);h=Math.max(68,th+34);break;
    case 'callout':h=Math.max(92,th*1.5+34);break;
    case 'cross':w=h=Math.max(110,tw+38,3.25*th+15);break;
    case 'heart':case 'flag':case 'lightning':case 'corner':w=Math.max(112,tw*1.8+46);h=Math.max(104,th*2+40);break;
  }
  if(pair(n.size))[w,h]=n.size;
  else if(Number.isFinite(n.size))w=h=n.size;
  if(n.type==='line'){w=n.size??160;h=Math.max(1,n.stroke??2)}
  const rot=Math.abs((n.rotate??0)*Math.PI/180),si=Math.abs(Math.sin(rot)),co=Math.abs(Math.cos(rot));
  const ext=Math.max(0,(n.stroke??2)-3)+(n.shadow?12:0);
  return {w:Math.ceil(w*co+h*si+ext),h:Math.ceil(w*si+h*co+ext),bodyW:w,bodyH:h,display:paragraph?txt:m.display};
}
// Balance wrap lines, keeping source order. A final, very short line is costly too.
function wrapPlan(items,limit,gap){
  const count=items.length,best=Array(count+1).fill(Infinity),next=[];
  best[count]=0;
  for(let a=count-1;a>=0;a--){
    let w=0;
    for(let b=a;b<count;b++){
      w+=items[b].w+(b===a?0:gap);
      if(b!==a&&w>limit)break;
      const cost=(limit-w)**2+best[b+1]+limit*limit*.04;
      if(cost<best[a]){best[a]=cost;next[a]=b+1}
    }
  }
  const slots=[];
  let top=0,maxW=0;
  for(let i=0;i<count;i=next[i]){
    const line=items.slice(i,next[i]),w=sum(line.map(s=>s.w))+(line.length-1)*gap,h=maxOf(line,'h');
    let left=-w/2;
    maxW=Math.max(w,maxW);
    for(const it of line){
      slots.push({x:left+it.w/2,y:top+h/2,w:it.w,h:it.h});
      left+=it.w+gap;
    }
    top+=h+gap;
  }
  const height=top-gap;
  for(const s of slots)s.y-=height/2;
  return {w:maxW,h:height,slots};
}
function layoutPlan(n,items,frame=null){
  const k=n.type, count=items.length, gap=n.gap??16;
  if(polarTypes.has(k))return polarPlan(n,items);
  if(k==='wrap')return wrapPlan(items,frame?.w??n.size?.[0]??Math.max(660,maxOf(items,'w')),gap);
  if(k==='overlay'){
    const w=frame?.w??maxOf(items,'w'),h=frame?.h??maxOf(items,'h');
    const slots=items.map((q,i)=>{
      const anchor=n.children[i].anchor??'c';
      if(!/^(c|n|s|e|w|ne|nw|se|sw)$/.test(anchor))throw Error(n.children[i].id+' — Unknown anchor.');
      const dx=anchor.includes('e')?1:anchor.includes('w')?-1:0,dy=anchor.includes('s')?1:anchor.includes('n')?-1:0;
      const x=dx*Math.max(0,(w-q.w)/2-gap),y=dy*Math.max(0,(h-q.h)/2-gap);
      return {x,y,w:q.w,h:q.h};
    });
    return {w,h,slots};
  }
  const cols=k==='grid'?n.cols??2:k==='stack'?1:count,rows=Math.ceil(count/cols);
  const equal=k==='grid'||n.equal===true;
  const maxW=maxOf(items,'w'),maxH=maxOf(items,'h');
  let widths=Array.from({length:cols},(_,i)=>equal||cols===1?maxW:items[i].w);
  let heights=Array.from({length:rows},(_,i)=>equal||rows===1?maxH:items[i].h);
  const fit=(natural,available,weights)=>{
    if(weights){
      const unit=available===undefined?Math.max(...natural.map((x,i)=>x/weights[i])):(available-gap*(weights.length-1))/sum(weights);
      return weights.map(v=>unit*v);
    }
    if(available===undefined)return natural;
    const spare=(available-sum(natural)-gap*(natural.length-1))/natural.length;
    return natural.map(d=>d+spare);
  };
  widths=fit(widths,frame?.w,k==='row'?n.weights:null);
  heights=fit(heights,frame?.h,k==='stack'?n.weights:null);
  const w=sum(widths)+gap*(cols-1),h=sum(heights)+gap*(rows-1);
  const slots=[];
  let y=-h/2;
  for(let row=0;row<rows;row++){
    let x=-w/2;
    for(let col=0;col<cols&&slots.length<count;col++){
      slots.push({x:x+widths[col]/2,y:y+heights[row]/2,w:widths[col],h:heights[row]});
      x+=widths[col]+gap;
    }
    y+=heights[row]+gap;
  }
  return {w,h,slots};
}
