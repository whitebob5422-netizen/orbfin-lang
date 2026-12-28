// Read a drawn figure as a flat list of shapes, lines, texts and pictures.
// Everything is in the units of the figure. A shape has a box that stands
// upright and an angle, which is how a slide stores shapes too.
const near=(a,b,d=.6)=>Math.abs(a-b)<=d;
const dist=(p,q)=>Math.hypot(p[0]-q[0],p[1]-q[1]);
export const turn=([x,y],angle,[a,b]=[0,0])=>{const r=angle*Math.PI/180,c=Math.cos(r),s=Math.sin(r);return [a+(x-a)*c-(y-b)*s,b+(x-a)*s+(y-b)*c]};

// ---- Paths: M, L, C and Z only ----
function arc([x1,y1],rx,ry,phi,large,sweep,[x2,y2]) {
  rx=Math.abs(rx);ry=Math.abs(ry);
  if(!rx||!ry||x1===x2&&y1===y2)return [['L',[x2,y2]]];
  const [u,v]=turn([(x1-x2)/2,(y1-y2)/2],-phi),k=Math.sqrt(Math.max(1,u*u/rx/rx+v*v/ry/ry));
  rx*=k;ry*=k;
  const q=Math.sqrt(Math.max(0,(rx*rx*ry*ry-rx*rx*v*v-ry*ry*u*u)/(rx*rx*v*v+ry*ry*u*u)))*(large===sweep?-1:1);
  const cx=q*rx*v/ry,cy=-q*ry*u/rx,[mx,my]=turn([cx,cy],phi),center=[mx+(x1+x2)/2,my+(y1+y2)/2];
  const from=Math.atan2((v-cy)/ry,(u-cx)/rx);let by=Math.atan2((-v-cy)/ry,(-u-cx)/rx)-from;
  if(sweep&&by<0)by+=2*Math.PI;if(!sweep&&by>0)by-=2*Math.PI;
  const n=Math.max(1,Math.ceil(Math.abs(by)/(Math.PI/2)-1e-6)),d=by/n,t=4/3*Math.tan(d/4),out=[];
  const at=(x,y)=>{const p=turn([x*rx,y*ry],phi);return [p[0]+center[0],p[1]+center[1]]};
  for(let i=0;i<n;i++){
    const a=from+i*d,b=a+d,[c,s,C,S]=[Math.cos(a),Math.sin(a),Math.cos(b),Math.sin(b)];
    out.push(['C',at(c-t*s,s+t*c),at(C+t*S,S-t*C),i===n-1?[x2,y2]:at(C,S)]);
  }
  return out;
}
export function parsePath(d) {
  const out=[],tokens=d.match(/[a-z]|[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/gi)??[];
  let i=0,op='',p=[0,0],start=p,ctrl=null,last='';
  // The two flags of an arc may be written without a space.
  const flag=()=>{const t=tokens[i];if(t.length>1&&/^[01]/.test(t)){tokens[i]=t.slice(1);return +t[0]}i++;return +t};
  const num=()=>+tokens[i++];
  while(i<tokens.length){
    if(/[a-z]/i.test(tokens[i]))op=tokens[i++];else if(!op)break;
    const rel=op>='a',up=op.toUpperCase(),xy=()=>{const x=num(),y=num();return rel?[p[0]+x,p[1]+y]:[x,y]};
    if(up==='Z'){out.push(['Z']);p=start;last='Z';op='';continue}
    if(up==='M'){p=start=xy();out.push(['M',p]);op=rel?'l':'L'}
    else if(up==='L'){p=xy();out.push(['L',p])}
    else if(up==='H'){p=[num()+(rel?p[0]:0),p[1]];out.push(['L',p])}
    else if(up==='V'){p=[p[0],num()+(rel?p[1]:0)];out.push(['L',p])}
    else if(up==='C'||up==='S'){
      const a=up==='C'?xy():last==='C'?[2*p[0]-ctrl[0],2*p[1]-ctrl[1]]:p,b=xy(),q=xy();
      out.push(['C',a,b,q]);ctrl=b;p=q;last='C';continue;
    }else if(up==='Q'||up==='T'){
      const c=up==='Q'?xy():last==='Q'?[2*p[0]-ctrl[0],2*p[1]-ctrl[1]]:p,q=xy(),mix=e=>[e[0]+(c[0]-e[0])*2/3,e[1]+(c[1]-e[1])*2/3];
      out.push(['C',mix(p),mix(q),q]);ctrl=c;p=q;last='Q';continue;
    }else if(up==='A'){const rx=num(),ry=num(),phi=num(),l=flag(),s=flag(),q=xy();out.push(...arc(p,rx,ry,phi,l,s,q));p=q}
    else break;
    last=up;
  }
  return out;
}
const mapPath=(path,f)=>path.map(([op,...p])=>[op,...p.map(f)]);
export const pointsOf=path=>path.flatMap(([,...p])=>p);
// Points along a path, close enough to compare two lines.
export function flatten(path,step=12) {
  const out=[];let p,start;
  for(const [op,...q] of path){
    if(op==='M'){p=start=q[0];out.push(p)}
    else if(op==='L'){out.push(p=q[0])}
    else if(op==='C'){for(let i=1;i<=step;i++){const t=i/step,s=1-t;out.push([0,1].map(k=>s*s*s*p[k]+3*s*s*t*q[0][k]+3*s*t*t*q[1][k]+t*t*t*q[2][k]))}p=q[2]}
    else if(start)out.push(p=start);
  }
  return out;
}
function boundsOf(points) {
  const x=points.map(p=>p[0]),y=points.map(p=>p[1]),l=Math.min(...x),t=Math.min(...y);
  return {x:l,y:t,w:Math.max(...x)-l,h:Math.max(...y)-t};
}
const cornersOf=({box:b,angle})=>[[b.x,b.y],[b.x+b.w,b.y],[b.x+b.w,b.y+b.h],[b.x,b.y+b.h]].map(p=>angle?turn(p,angle,[b.x+b.w/2,b.y+b.h/2]):p);

// ---- Colors ----
let pixel;
const colors=new Map();
// Any color that the browser understands, as {hex, alpha}.
export function readColor(value) {
  if(!value||value==='none'||value==='transparent')return null;
  if(!colors.has(value)){
    pixel??=document.createElement('canvas').getContext('2d',{willReadFrequently:true});
    pixel.clearRect(0,0,1,1);pixel.fillStyle='#000';pixel.fillStyle=value;pixel.fillRect(0,0,1,1);
    const [r,g,b,a]=pixel.getImageData(0,0,1,1).data;
    colors.set(value,a?{hex:[r,g,b].map(v=>v.toString(16).padStart(2,'0')).join('').toUpperCase(),alpha:Math.round(a/2.55)/100}:null);
  }
  return colors.get(value);
}
const referred=(svg,value)=>{const id=value?.match(/url\(["']?#([^"')]+)/)?.[1];return id?svg.ownerDocument.getElementById(id):null};
function gradient(el) {
  const stops=[...el.querySelectorAll('stop')].map(s=>{
    const c=getComputedStyle(s),color=readColor(c.stopColor),at=s.getAttribute('offset')??'0';
    return {at:Math.max(0,Math.min(1,/%/.test(at)?parseFloat(at)/100:+at)),color:{hex:color?.hex??'FFFFFF',alpha:(color?.alpha??0)*+c.stopOpacity}};
  });
  if(!stops.length)return null;
  const v=(k,d)=>{const s=el.getAttribute(k);return s==null?d:parseFloat(s)};
  const angle=el.tagName==='linearGradient'?Math.atan2(v('y2',0)-v('y1',0),v('x2',1)-v('x1',0))*180/Math.PI:0;
  return {stops,angle:(angle+360)%360};
}

// ---- Texts ----
// The words of an element, one piece for each line of each text node.
function piecesOf(host,toFigure,scale,angle) {
  const doc=host.ownerDocument,walk=doc.createTreeWalker(host,NodeFilter.SHOW_TEXT),range=doc.createRange(),out=[];
  for(let node;node=walk.nextNode();){
    const el=node.parentElement,style=getComputedStyle(el);
    if(!node.data.trim()||el.closest('title,desc,style')||style.visibility==='hidden'||style.display==='none')continue;
    const add=(from,to)=>{
      range.setStart(node,from);range.setEnd(node,to);
      const r=range.getBoundingClientRect(),text=node.data.slice(from,to);
      if(!r.width||!text.trim())return;
      const size=parseFloat(style.fontSize)*scale,c=turn(toFigure(r.left+r.width/2,r.top+r.height/2),-angle);
      // A turned text only knows the box around it. Ask for its length instead.
      const w=angle?(el.getComputedTextLength?.()??r.width)*scale:toFigure(r.right,0)[0]-toFigure(r.left,0)[0];
      const color=readColor(el instanceof SVGElement?style.fill:style.color);
      out.push({text:text.replace(/\s+/g,' '),u:c[0]-w/2,w,v:c[1],size,color,bold:+style.fontWeight>=600,italic:/italic|oblique/.test(style.fontStyle),
        underline:/underline/.test(style.textDecorationLine),strike:/line-through/.test(style.textDecorationLine),mono:/monospace|courier|consolas|menlo/i.test(style.fontFamily.split(',')[0])});
    };
    range.selectNodeContents(node);
    const tops=new Set([...range.getClientRects()].map(r=>Math.round(r.top)));
    if(angle||tops.size<2){add(0,node.data.length);continue}
    let from=0,top=null;
    for(let i=0;i<node.data.length;i++){
      range.setStart(node,i);range.setEnd(node,i+1);
      const r=range.getBoundingClientRect();
      if(!r.width)continue;
      if(top!==null&&r.top-top>r.height/2){add(from,i);from=i}
      top=r.top;
    }
    add(from,node.data.length);
  }
  return out;
}
function textOf(host,toFigure,scale,angle,alpha) {
  const pieces=piecesOf(host,toFigure,scale,angle).filter(p=>p.color);
  if(!pieces.length)return null;
  const lines=[];
  for(const p of pieces.sort((a,b)=>a.v-b.v)){
    const l=lines.find(l=>Math.abs(l.v-p.v)<.45*Math.max(p.size,l.size));
    if(l){l.runs.push(p);l.size=Math.max(l.size,p.size)}else lines.push({v:p.v,size:p.size,runs:[p]});
  }
  let left=Infinity,right=-Infinity;
  for(const l of lines){
    l.runs.sort((a,b)=>a.u-b.u);
    l.runs[0].text=l.runs[0].text.trimStart();l.runs.at(-1).text=l.runs.at(-1).text.trimEnd();
    l.runs.forEach((r,i)=>{const q=l.runs[i-1];if(q&&r.u-q.u-q.w>.15*r.size&&!/\s$/.test(q.text)&&!/^\s/.test(r.text))r.text=' '+r.text;r.color={...r.color,alpha:r.color.alpha*alpha}});
    left=Math.min(left,l.runs[0].u);right=Math.max(right,l.runs.at(-1).u+l.runs.at(-1).w);
  }
  const size=Math.max(...lines.map(l=>l.size)),gap=lines.length>1?(lines.at(-1).v-lines[0].v)/(lines.length-1):size*1.25;
  const h=gap*lines.length,w=right-left,c=turn([(left+right)/2,(lines[0].v+lines.at(-1).v)/2],angle);
  const style=getComputedStyle(host),anchor=host instanceof SVGElement&&host.tagName!=='foreignObject'?getComputedStyle(host.querySelector('tspan')??host).textAnchor:getComputedStyle(host.firstElementChild??host).textAlign;
  return {type:'text',el:host,box:{x:c[0]-w/2,y:c[1]-h/2,w,h},angle,lines:lines.map(l=>l.runs),gap,size,
    align:/middle|center/.test(anchor)?'center':/end|right/.test(anchor)?'right':'left',style};
}

// ---- The whole figure ----
// links: [{path, a, b}] names the elements at both ends of a connector.
// nodes: the elements that stay together as one part.
export function readScene(svg,{links=[],nodes=[]}={}) {
  const root=svg.getScreenCTM(),inverse=root.inverse(),items=[];
  const toFigure=(x,y)=>{const p=new DOMPoint(x,y).matrixTransform(inverse);return [p.x,p.y]};
  const visit=(el,alpha)=>{
    if(!(el instanceof SVGElement)||/^(?:defs|style|script|title|desc|marker|clipPath|mask|symbol|metadata|linearGradient|radialGradient|pattern|filter)$/.test(el.tagName))return;
    const style=getComputedStyle(el);
    if(style.display==='none')return;
    alpha*=+style.opacity;
    if(!(alpha>0))return;
    if(el.tagName==='switch'){visit(el.querySelector(':scope > foreignObject')??el.firstElementChild,alpha);return}
    const leaf=/^(?:path|rect|circle|ellipse|line|polygon|polyline|text|foreignObject|image|use)$/.test(el.tagName);
    if(!leaf){for(const c of el.children)visit(c,alpha);return}
    if(style.visibility==='hidden')return;
    const ctm=el.getScreenCTM();
    if(!ctm)return;
    const m=inverse.multiply(ctm),sx=Math.hypot(m.a,m.b),sy=(m.a*m.d-m.b*m.c)/(sx||1),skew=Math.abs(m.a*m.c+m.b*m.d)>1e-3*(sx*Math.abs(sy)||1)||sy<=0;
    const angle=skew?0:Math.round(Math.atan2(m.b,m.a)*18000/Math.PI)/100,to=([x,y])=>[m.a*x+m.c*y+m.e,m.b*x+m.d*y+m.f];
    if(!sx||!sy)return;
    if(el.tagName==='text'||el.tagName==='foreignObject'){const t=textOf(el,toFigure,sx,angle,alpha);if(t)items.push(t);return}
    if(el.tagName==='image'||el.tagName==='use'){picture(el,m,alpha);return}
    const n=k=>el[k]?.baseVal?.value??0,paint=(v,o)=>{
      const g=referred(svg,v);
      if(g){const found=/Gradient$/.test(g.tagName)?gradient(g):null;return found&&{gradient:{...found,stops:found.stops.map(s=>({...s,color:{...s.color,alpha:s.color.alpha*o*alpha}}))},alpha:1}}
      const c=readColor(v);return c&&c.alpha*o*alpha>.004?{...c,alpha:c.alpha*o*alpha}:null;
    };
    const fill=el.tagName==='line'?null:paint(style.fill,+style.fillOpacity),width=parseFloat(style.strokeWidth)*Math.sqrt(sx*Math.abs(sy)),stroke=width>0?paint(style.stroke,+style.strokeOpacity):null;
    if(!fill&&!stroke)return;
    let path,preset=null,radius=0;
    if(el.tagName==='rect'){
      const [x,y,w,h]=['x','y','width','height'].map(n);
      if(!w||!h)return;
      let rx=el.hasAttribute('rx')?n('rx'):n('ry');rx=Math.min(rx,w/2,h/2);
      const [r,b,e]=[x+w,y+h,rx];
      path=rx>.5?[['M',[x+e,y]],['L',[r-e,y]],...arc([r-e,y],e,e,0,0,1,[r,y+e]),['L',[r,b-e]],...arc([r,b-e],e,e,0,0,1,[r-e,b]),['L',[x+e,b]],...arc([x+e,b],e,e,0,0,1,[x,b-e]),['L',[x,y+e]],...arc([x,y+e],e,e,0,0,1,[x+e,y]),['Z']]:[['M',[x,y]],['L',[r,y]],['L',[r,b]],['L',[x,b]],['Z']];
      preset=rx>.5?'roundRect':'rect';radius=rx*sx;
      if(skew)preset=null;
    }else if(el.tagName==='circle'||el.tagName==='ellipse'){
      const x=n('cx'),y=n('cy'),a=n('r')||n('rx'),b=n('r')||n('ry');
      if(!a||!b)return;
      path=[['M',[x+a,y]],...arc([x+a,y],a,b,0,0,1,[x-a,y]),...arc([x-a,y],a,b,0,0,1,[x+a,y]),['Z']];preset=skew?null:'ellipse';
    }else if(el.tagName==='line')path=[['M',[n('x1'),n('y1')]],['L',[n('x2'),n('y2')]]];
    else if(el.tagName==='path')path=parsePath(getComputedStyle(el).d?.match(/^path\("(.*)"\)$/)?.[1]??el.getAttribute('d')??'');
    else{const p=[...el.points].map(p=>[p.x,p.y]);if(p.length<2)return;path=[['M',p[0]],...p.slice(1).map(q=>['L',q]),...(el.tagName==='polygon'?[['Z']]:[])]}
    if(path.length<2)return;
    const dash=/none/.test(style.strokeDasharray)?null:style.strokeDasharray.split(',').map(parseFloat).filter(v=>v>=0).map(v=>v*sx);
    const item={type:'shape',el,fill,stroke,width,dash:dash?.length&&dash.some(v=>v>0)?dash:null,round:style.strokeLinecap==='round',preset,radius};
    const subpaths=path.filter(c=>c[0]==='M').length;
    // A line has no inside. Its bends stay where they are on the page.
    if(!fill&&subpaths===1&&path.at(-1)[0]!=='Z'&&!preset){items.push({...item,type:'line',path:mapPath(path,to),angle:0});return}
    if(skew||!angle){path=mapPath(path,to);item.box=boundsOf(flatten(path));item.angle=0}
    else{
      path=mapPath(path,([x,y])=>[x*sx,y*sy]);
      const b=boundsOf(flatten(path)),c=to([(b.x+b.w/2)/sx,(b.y+b.h/2)/sy]),d=[c[0]-b.x-b.w/2,c[1]-b.y-b.h/2];
      path=mapPath(path,([x,y])=>[x+d[0],y+d[1]]);item.box={...b,x:b.x+d[0],y:b.y+d[1]};item.angle=angle;
    }
    items.push({...item,path,preset:item.preset??presetOf(path,item.box)});
  };
  const picture=(el,m,alpha)=>{
    const source=el.tagName==='image'?el:referred(svg,'url('+(el.getAttribute('href')??el.getAttribute('xlink:href'))+')');
    if(source?.tagName!=='image'){if(source)for(const c of source.matches('symbol,g')?source.children:[source])visit(c,alpha);return}
    const url=source.getAttribute('href')??source.getAttribute('xlink:href'),v=(e,k)=>e[k]?.baseVal?.value??0;
    const own=source===el?null:source.transform.baseVal.consolidate()?.matrix,n=DOMMatrix.fromMatrix(m).multiply(new DOMMatrix(source===el?[1,0,0,1,0,0]:[1,0,0,1,v(el,'x'),v(el,'y')])).multiply(own?DOMMatrix.fromMatrix(own):new DOMMatrix()),sx=Math.hypot(n.a,n.b),sy=Math.hypot(n.c,n.d),angle=Math.round(Math.atan2(n.b,n.a)*18000/Math.PI)/100;
    const w=v(source,'width'),h=v(source,'height'),c=new DOMPoint(v(source,'x')+w/2,v(source,'y')+h/2).matrixTransform(n);
    const item={type:'picture',el,url,alpha,box:{x:c.x-w*sx/2,y:c.y-h*sy/2,w:w*sx,h:h*sy},angle,whole:null,
      fit:/^none/.test(source.getAttribute('preserveAspectRatio')??'')?'fill':/slice/.test(source.getAttribute('preserveAspectRatio')??'')?'cover':'contain'};
    if(!url||!(w*sx>0)||!(h*sy>0))return;
    // A clip that does not turn with the picture becomes its crop.
    for(let e=el;e&&e!==svg;e=e.parentElement){
      const clip=referred(svg,e.getAttribute('clip-path')),shape=clip?.querySelector('rect,circle,ellipse');
      if(!shape||/page$/.test(clip.id))continue;
      const k=inverse.multiply(e.getScreenCTM()),tilt=Math.round(Math.atan2(k.b,k.a)*18000/Math.PI)/100;
      if(Math.abs(tilt-angle)>.1)continue;
      const s=Math.hypot(k.a,k.b),r=shape.tagName==='rect',a=v(shape,'r')||v(shape,'rx'),b=v(shape,'r')||v(shape,'ry');
      const cw=(r?v(shape,'width'):2*a)*s,ch=(r?v(shape,'height'):2*b)*s,q=new DOMPoint(r?v(shape,'x')+v(shape,'width')/2:v(shape,'cx'),r?v(shape,'y')+v(shape,'height')/2:v(shape,'cy')).matrixTransform(k);
      const p=turn([q.x,q.y],-angle,[c.x,c.y]);
      item.whole=item.box;
      // Keep what both boxes share.
      const x0=Math.max(p[0]-cw/2,item.box.x),y0=Math.max(p[1]-ch/2,item.box.y),x1=Math.min(p[0]+cw/2,item.box.x+item.box.w),y1=Math.min(p[1]+ch/2,item.box.y+item.box.h);
      if(x1<=x0||y1<=y0)return;
      const mid=turn([(x0+x1)/2,(y0+y1)/2],angle,[c.x,c.y]);
      item.box={x:mid[0]-(x1-x0)/2,y:mid[1]-(y1-y0)/2,w:x1-x0,h:y1-y0};
      item.crop=[(x0-item.whole.x)/item.whole.w,(y0-item.whole.y)/item.whole.h,(item.whole.x+item.whole.w-x1)/item.whole.w,(item.whole.y+item.whole.h-y1)/item.whole.h];
      item.preset=r?(a*s>.5?'roundRect':'rect'):'ellipse';item.radius=r?a*s:0;
      break;
    }
    items.push(item);
  };
  for(const c of svg.children)visit(c,1);
  return arrange(items,{links,nodes});
}
// Shapes that a slide knows by name are easier to edit than free paths.
function presetOf(path,b) {
  const p=pointsOf(path.filter(c=>c[0]!=='Z'));
  if(path.at(-1)[0]!=='Z'||path.filter(c=>c[0]==='M').length>1)return null;
  const d=2,on=(x,y)=>near(x,b.x,d)||near(x,b.x+b.w,d)||near(y,b.y,d)||near(y,b.y+b.h,d);
  if(path.some(c=>c[0]==='C')){
    // A diamond with slightly rounded corners is still a diamond.
    const cx=b.x+b.w/2,cy=b.y+b.h/2,s=flatten(path,4);
    return b.w>20&&b.h>20&&s.every(([x,y])=>Math.abs(Math.abs(x-cx)/(b.w/2)+Math.abs(y-cy)/(b.h/2)-1)<.05)&&s.length>7?'diamond':null;
  }
  const q=p.filter((v,i)=>dist(v,p[(i+1)%p.length])>.3);
  if(q.length!==4)return null;
  if(q.every(([x,y])=>(near(x,b.x)||near(x,b.x+b.w))&&(near(y,b.y)||near(y,b.y+b.h))))return 'rect';
  if(q.every(([x,y])=>on(x,y)&&(near(x,b.x+b.w/2)||near(y,b.y+b.h/2)))&&q.some(([x])=>near(x,b.x+b.w/2)))return 'diamond';
  return null;
}
const sameColor=(a,b)=>a?.hex&&a.hex===b?.hex;
const cross=(o,a,b)=>(a[0]-o[0])*(b[1]-o[1])-(a[1]-o[1])*(b[0]-o[0]);
// Which arrowhead of a slide does a small filled shape stand for?
function headOf(item) {
  const ops=item.path?.map(c=>c[0]).join('');
  if(item.stroke&&!item.fill&&/^(?:MLL|MLML)$/.test(ops)){
    // An open V, in one stroke or two. Its two sides have the same length.
    let p=pointsOf(item.path);
    if(p.length===4){if(dist(p[1],p[2])>.3)return null;p=[p[0],p[1],p[3]]}
    if(item.start||item.end)return null;
    const [a,b]=[dist(p[0],p[1]),dist(p[1],p[2])],c=dist(p[0],p[2]);
    return a<20&&near(a,b,.5)&&c<1.9*a&&c>a*.4?{kind:'arrow',points:p}:null;
  }
  if(item.type!=='shape'||!item.fill?.hex||item.box.w>24||item.box.h>24||item.path.some(c=>c[0]==='C'))return null;
  const p=pointsOf(item.path).filter((v,i,all)=>dist(v,all[(i+1)%all.length])>.3).map(v=>item.angle?turn(v,item.angle,[item.box.x+item.box.w/2,item.box.y+item.box.h/2]):v);
  if(p.length===3)return {kind:'triangle',points:p};
  if(p.length!==4)return null;
  const signs=p.map((v,i)=>Math.sign(cross(v,p[(i+1)%4],p[(i+2)%4])));
  return signs.every(s=>s===signs[0])?null:{kind:'stealth',points:p};
}
// The place on a shape where a connector ends: one of the four middles, or a
// place of its own that is added to the shape.
function siteOf(shape,p) {
  const b=shape.box,c=[b.x+b.w/2,b.y+b.h/2],q=shape.angle?turn(p,-shape.angle,c):p,at=[(q[0]-b.x)/(b.w||1),(q[1]-b.y)/(b.h||1)];
  const middle=[[.5,0],[0,.5],[.5,1],[1,.5]].findIndex(m=>Math.hypot((m[0]-at[0])*b.w,(m[1]-at[1])*b.h)<4.5);
  if(middle>=0)return middle;
  shape.sites??=[];
  const old=shape.sites.findIndex(s=>Math.hypot((s[0]-at[0])*b.w,(s[1]-at[1])*b.h)<1);
  return 4+(old<0?shape.sites.push(at)-1:old);
}
function arrange(items,{links,nodes}) {
  // A wide pale line under a line only keeps it apart from what it crosses.
  items=items.filter((t,i)=>{const n=items[i+1];return !(t.type==='line'&&n?.type==='line'&&t.width>n.width*1.5&&t.stroke?.hex==='FFFFFF'&&JSON.stringify(t.path)===JSON.stringify(n.path))});
  // Arrowheads drawn as shapes become the heads of their lines.
  const heads=new Set();
  items.forEach((t,i)=>{
    const head=headOf(t);
    if(!head)return;
    let best=null;
    for(let j=Math.max(0,i-6);j<Math.min(items.length,i+3);j++){
      const l=items[j];
      if(l===t||l.type!=='line'||!sameColor(l.stroke,head.kind==='arrow'?t.stroke:t.fill)||heads.has(l))continue;
      const all=flatten(l.path),n=all.length;
      if(head.kind==='arrow'&&Math.max(...all.map(p=>dist(p,all[0])))<20)continue;
      for(const end of ['start','end']){
        if(l[end])continue;
        const p=end==='end'?all[n-1]:all[0];let q=p;
        for(let k=1;k<n&&dist(p,q)<1;k++)q=end==='end'?all[n-1-k]:all[k];
        const len=dist(p,q)||1,dir=[(p[0]-q[0])/len,(p[1]-q[1])/len],along=v=>(v[0]-p[0])*dir[0]+(v[1]-p[1])*dir[1],aside=v=>Math.abs((v[0]-p[0])*dir[1]-(v[1]-p[1])*dir[0]);
        const tip=head.points.reduce((a,b)=>along(b)>along(a)?b:a),back=Math.min(...head.points.map(along));
        // The tip lies ahead on the line, and the head touches its end.
        if(aside(tip)>1.5||along(tip)<-1||along(tip)>16||back>3||along(tip)-back<3)continue;
        const wide=Math.max(...head.points.map(aside))*2,d=Math.abs(along(tip));
        if(!best||d<best.d)best={d,l,end,tip,kind:head.kind,long:along(tip)-back,wide};
      }
    }
    if(!best)return;
    const {l,end,tip}=best;heads.add(t);
    l[end]={kind:best.kind,long:best.long,wide:best.wide};
    l.path=l.path.map(c=>[...c]);
    if(end==='end')l.path.at(-1)[l.path.at(-1).length-1]=tip;else l.path[0][1]=tip;
  });
  items=items.filter(t=>!heads.has(t));
  // Words in the middle of a shape belong to it.
  const inside=(s,[x,y])=>{const b=s.box,[u,v]=s.angle?turn([x,y],-s.angle,[b.x+b.w/2,b.y+b.h/2]):[x,y];return u>=b.x&&u<=b.x+b.w&&v>=b.y&&v<=b.y+b.h};
  const gone=new Set();
  items.forEach((t,i)=>{
    if(t.type!=='text')return;
    const b=t.box,c=[b.x+b.w/2,b.y+b.h/2],at=items.slice(0,i).findLast(s=>(s.type==='picture'||s.type==='shape'&&(s.fill||s.stroke))&&!gone.has(s)&&inside(s,c));
    if(at?.type!=='shape'||!at.fill||at.text||Math.abs(at.angle-t.angle)>.1||t.align!=='center')return;
    const s=at.box,off=turn(c,-t.angle,[s.x+s.w/2,s.y+s.h/2]),dx=off[0]-s.x-s.w/2,dy=off[1]-s.y-s.h/2;
    if(Math.abs(dx)>2||Math.abs(dy)>Math.max(3,Math.min(.2*s.h,12))||b.h>s.h*1.1)return;
    // Several texts in one shape are a list, not its name.
    if(items.slice(i+1).some(o=>o.type==='text'&&inside(at,[o.box.x+o.box.w/2,o.box.y+o.box.h/2])&&o.el.closest('g')===t.el.closest('g')))return;
    at.text={...t,shift:dy};gone.add(t);
  });
  items=items.filter(t=>!gone.has(t));
  // Name both ends of each connector.
  const main=el=>{
    const own=items.filter(t=>t.type!=='line'&&t.type!=='text'&&el?.contains(t.el)&&(t.type==='picture'||t.path.at(-1)[0]==='Z'));
    const area=t=>t.box.w*t.box.h,first=own.sort((p,q)=>area(q)-area(p))[0]??null;
    // The frame around a picture takes the line, because sites can be added to it.
    return first?.type==='picture'?own.find(t=>t.type==='shape'&&area(t)>.9*area(first))??first:first;
  };
  for(const {path,a,b} of links){
    const l=items.find(t=>t.type==='line'&&t.el===path);
    // A band, as in a Sankey diagram, is not a connector.
    if(!l||l.width>16)continue;
    l.from=main(a);l.to=main(b);
    for(const [s,p,k] of [[l.from,l.path[0][1],'fromSite'],[l.to,l.path.at(-1).at(-1),'toSite']])if(s)l[k]=siteOf(s,p);
    // A picture only has its four middles.
    if(l.from?.type==='picture'&&l.fromSite>3)l.from=null;
    if(l.to?.type==='picture'&&l.toSite>3)l.to=null;
  }
  for(const n of nodes)for(const t of items)if(!t.part&&n.contains(t.el))t.part=n;
  const all=items.flatMap(t=>t.type==='line'?flatten(t.path):cornersOf(t));
  return {items,box:all.length?boundsOf(all):{x:0,y:0,w:1,h:1}};
}
