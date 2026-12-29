const OrbfinStandard=/* Orbfin 0.10.1 | MIT License */
(()=>{
'use strict';
// Standard concepts use the same public registration contract as third-party
// extensions. The compiler functions live here, outside the Core bundle.
const libraries=new WeakMap();
function library(kit){
  if(libraries.has(kit))return libraries.get(kit);
  const Core=kit,{textInfo,maxOf,sum}=kit;
  // Leave room for the caption and its thumbnail as a single annotation.
// Image aspect is preserved by the ordinary image renderer (fit=contain).
// Horizontal strips are shallow. Narrow regions use stacked photos and captions.
function conceptFootprint(type, child, label) {
  if (child.src === undefined) return label;
  const vertical = type === 'matrix' || type === 'venn' || type === 'pyramid';
  const [iw,ih] = type === 'matrix' ? [204,116] : type === 'venn' ? [130,78] :
    type === 'pyramid' ? [120,72] : [102,68];
  const gap = vertical ? 9 : 14;
  const w = vertical ? Math.max(label.w, iw) : label.w + iw + gap;
  const h = vertical ? label.h + ih + gap : Math.max(label.h, ih);
  return { w, h, iw, ih, gap, vertical };
}
function conceptMeasure(n){
  const text=n.children.map(c=>textInfo(c.text,c.font??n.font??20,n.type==='venn'?168:260));
  const children=n.children.map((c,i)=>({...c,text:text[i].display}));
  const parts=children.map((c,i)=>conceptFootprint(n.type,c,text[i]));
  const fs=n.font??20;
  let w,h;
  if(n.type==='venn'){
    const radius=Math.ceil(Math.max(135,...parts.map((p,i)=>Math.max((p.w+14)/(children[i].type==='set' ? .84 : .76), (p.h+6)/(children[i].type==='set' && children[i].src!==undefined ? .75 : .57)))));
    w=3*radius+2;h=2*radius+2;
  }else if(n.type==='rings'){
    let radius=0;
    for(let j=parts.length-1;j>=0;j--){
      const p=parts[j], extra=j===parts.length-1?0:radius+p.h/2+13;
      radius=Math.ceil(Math.hypot(p.w/2+12,extra+p.h/2+9)+5);
    }
    w=h=2*Math.max(radius,122);
  }else if(n.type==='funnel'){
    h=children.length*Math.max(67,maxOf(parts,'h')+34);
    w=Math.max(370,...parts.map((p,i)=>(p.w+36)/(1-.60*(i+1)/parts.length)));
  }else if(n.type==='matrix'){
    const x=textInfo(n.xLabel,fs), y=textInfo(n.yLabel,fs);
    w=Math.max(380,maxOf(parts,'w')*2.25+76,x.w+32)+(n.yLabel?y.h+20:0);
    h=Math.max(220,maxOf(parts,'h')*2.25+88,y.w+32)+(n.xLabel?x.h+20:0);
  }else{
    const tiers=children.length+1;
    h=tiers*Math.max(68,maxOf(parts,'h')*1.25+26);
    w=Math.max(h*1.44,...parts.map((p,i)=>(p.w+19)*tiers/(i+1)/.94));
  }
  return {w:Math.ceil(w),h:Math.ceil(h),model:{...n,children}};
}

function layoutConcept(n, frame) {
  const { x, y, w, h } = frame;
  const nodes = [], relations = [], items = n.children;
  const navy = '#122D43', teal = '#087E72', mint = '#5EE0C0', blue = '#4176E0', amber = '#F1AB53';
  const error = msg => { throw new Error(n.id + ' — ' + msg); };
  if (![x, y, w, h].every(Number.isFinite) || w <= 0 || h <= 0) error('Expected a positive frame.');
  if (!Array.isArray(items)) error('Expected a list of children.');
  const validFont = f => Number.isInteger(f) && f >= 6 && f <= 160;
  if (n.font !== undefined && !validFont(n.font)) error('Use an integer font from 6 to 160.');
  for (const c of items) {
    const key = Object.keys(c).find(k => !['id','type','text','fill','ink','font','alt','src','fit'].includes(k));
    if (key) error(c.id + ' does not accept ' + key + '.');
    if (typeof c.text !== 'string' || !c.text.trim()) error(c.id + ' needs a label.');
    if (c.src !== undefined && c.fill !== undefined && typeof c.fill !== 'string') error(c.id+' needs a color for fill.');
    if (c.src !== undefined && (typeof c.src !== 'string' || !c.src.trim())) error(c.id + ' needs an asset name.');
    if (c.fit !== undefined && (c.src === undefined || !['contain','cover'].includes(c.fit))) error(c.id + ' needs src and fit=contain or fit=cover.');
    if (c.font !== undefined && !validFont(c.font)) error(c.id + ' needs an integer font from 6 to 160.');
  }
  // Estimate glyph widths without a browser. An explicit font is never reduced.
  function label(c, at, width, height, ink) {
    const rows = c.text.split('\n');
    const units = rows.reduce((longest, row) => {
      let em = 0;
      for (const ch of row) em += /[MW@%]/.test(ch) ? 1.03 : /[A-Z]/.test(ch) ? .8 : ch.charCodeAt(0) < 128 ? .65 : 1.04;
      return Math.max(em, longest);
    }, 1);
    const limit = Math.floor(Math.min(width / units, height / (1.35 * rows.length)));
    const font = c.font ?? n.font ?? Math.min(20, limit);
    if (font < 6 || font > limit) error(c.id + ' label does not fit. Break the line, reduce font or enlarge the frame.');
    const node = { id:c.id, type:'text', text:c.text, at, font, bold:true };
    if (c.ink ?? ink) node.ink = c.ink ?? ink;
    if (c.alt !== undefined && c.src === undefined) node.alt = c.alt;
    return node;
  }
  // The underlying region retains the authored ID. Its photograph and
  // caption have independent roles so text-only readers can find them.
  function illustrated(c, at, width, height, owner, ink) {
    const text = textInfo(c.text, c.font ?? n.font ?? 20);
    const dims = conceptFootprint(n.type, c, text);
    const scale = Math.min(1, width / dims.w, height / dims.h);
    const iw = dims.iw * scale, ih = dims.ih * scale, gutter = dims.gap * scale;
    if (scale < .35) error(c.id + ' needs more space for its image and caption.');
    const [cx,cy] = at;
    const tw = dims.vertical ? width : width - iw - gutter;
    const th = dims.vertical ? height - ih - gutter : height;
    const labelAt = dims.vertical ? [cx, cy + (ih+gutter)/2] : [cx+(iw+gutter)/2, cy];
    const caption = label(c, labelAt, tw, th, ink);
    const measured = textInfo(c.text, caption.font);
    const imageAt = dims.vertical ? [cx, cy-(Math.min(th,measured.h)+gutter)/2] :
      [cx-(Math.min(tw,measured.w)+gutter)/2, cy];
    // A set's side label is its existing logical node; other shapes own
    // separate labels. In a rings block the circle has already been emitted.
    if (owner) {
      if (owner.type !== 'circle') nodes.push({id:c.id,at,alt:c.text,flat:true,...owner});
      caption.id = c.id + '__caption';
      relations.push({from:caption.id,kind:'labels',to:c.id});
    }
    const image = {id:c.id+'__image', type:'image', src:c.src, fit:c.fit??'contain',
      size:[iw,ih], at:imageAt, radius:Math.min(7,ih*.08)};
    if (c.alt !== undefined) image.alt=c.alt;
    nodes.push(image,caption);
    relations.push({from:image.id,kind:'shows',to:c.id});
  }
  const gap = Math.min(8, Math.min(w,h) * .022);
  if (n.type === 'venn') {
    const sets = items.filter(c => c.type === 'set');
    const common = items.find(c => c.type === 'intersection');
    if (sets.length !== 2 || !common || items.length !== 3) error('A venn needs two sets and one intersection.');
    const r = Math.min((w-2)/3, (h-2)/2);
    sets.forEach((c, i) => {
      const fill = c.fill ?? [blue, teal][i];
      nodes.push({ id:n.id+'__disc'+i, type:'circle', decorative:true, at:[x+(i-.5)*r, y],
        size:2*r, fill, tint:19, border:fill, stroke:2 });
      relations.push({ from:c.id, kind:'contains', to:common.id });
    });
    sets.forEach((c,i) => {
      const at = [x+(2*i-1)*r,y];
      if(c.src !== undefined) illustrated(c,at,.84*r,.75*r,null,navy);
      else nodes.push(label(c, at, .84*r, .75*r, navy));
    });
    if(common.src !== undefined){
      const fill=common.fill??teal;
      illustrated(common,[x,y],.76*r,.57*r,{type:'box',fill,radius:.08*r,size:[.87*r,.69*r]},Core.inkOn(fill));
    }else{
      const middle = label(common, [x,y], .76*r, .57*r);
      nodes.push({ ...middle, type:'box', fill:common.fill ?? teal, flat:true, radius:.09*r,
        size:[.91*r, middle.font*1.35*common.text.split('\n').length + .12*r] });
    }
  } else if(n.type==='rings'){
    if(items.length<2||items.length>6||items.some(c=>c.type!=='layer'))
      error('rings needs two to six layers in outer-to-inner order.');
    const palette=['#E1F0F9','#B3DEEB','#87DBC8','#52BDAA','#087E72',navy];
    const data=items.map(c=>conceptFootprint(n.type,c,textInfo(c.text,c.font??n.font??20)));
    let r=0;
    const radii=[],positions=[];
    for(let j=items.length-1;j>=0;j--){
      const t=data[j];
      positions[j]=j===items.length-1?0:r+t.h/2+13;
      radii[j]=r=Math.ceil(Math.hypot(t.w/2+12,positions[j]+t.h/2+9)+5);
    }
    const scale=Math.min(w,h)/(2*r);
    if(scale<.99)error('The rings need more room for these labels.');
    items.forEach((c,i)=>{
      const tone=Math.round(i*5/(items.length-1));
      const fill=c.fill??palette[tone], at=[x,y-positions[i]*scale];
      nodes.push({id:c.id,type:'circle',at:[x,y],size:2*radii[i]*scale,flat:true,fill,alt:c.src===undefined?(c.alt??c.text):c.text});
      if(c.src !== undefined) illustrated(c,at,data[i].w+8,data[i].h+5,{type:'circle'},c.fill?Core.inkOn(fill):tone>=4?'white':navy);
      else{
        const v=label(c,at,data[i].w+8,data[i].h+5,tone>=4?'white':navy);
        v.id=c.id+'__caption';
        nodes.push(v);
        relations.push({from:v.id,kind:'labels',to:c.id});
      }
      if(i>0)relations.push({from:items[i-1].id,kind:'contains',to:c.id});
    });
  } else if(n.type==='funnel'){
    if(items.length<2||items.length>6||items.some(c=>c.type!=='stage'))
      error('funnel needs two to six stages, ordered from top to bottom.');
    const colors=[navy,'#255AA4','#317DB4','#087E72','#45B79C','#9FEACE'];
    const step=h/items.length;
    items.forEach((c,i)=>{
      const a=w*(1-.60*i/items.length),b=w*(1-.60*(i+1)/items.length);
      const bh=step-gap*.75,dx=50*(1-b/a);
      const at=[x,y-h/2+(i+.5)*step];
      const fill=c.fill??colors[Math.round(i*5/(items.length-1))];
      const shape={type:'polygon',size:[a,bh],points:[[0,0],[100,0],[100-dx,100],[dx,100]],fill,flat:true};
      if(c.src !== undefined) illustrated(c,at,b*.98,bh-4,shape,Core.inkOn(fill));
      else nodes.push({...label(c,at,b*.98,bh-4),...shape});
    });
  } else if (n.type === 'pyramid') {
    if (items.length < 2 || items.length > 6 || items.some(c => c.type !== 'tier'))
      error('A pyramid needs two to six tiers, ordered from top to bottom.');
    const colors = [navy, teal, mint, '#DCF4EF', '#FFE8C6', amber];
    const step = h / (items.length+1), top = y-h/2;
    // A slight overlap with the top tier prevents a hairline at fractional pixels.
    const cap = step + Math.min(1, step / 20);
    nodes.push({ id:n.id+'__cap', type:'polygon', decorative:true, at:[x,top+cap/2], flat:true,
      points:[[50,0],[100,100],[0,100]], size:[w*cap/h,cap], fill:items[0].fill ?? navy });
    items.forEach((c,i) => {
      const start = (i+1)*step + (i ? gap : 0), end = (i+2)*step;
      const inset = 50*(1-start/end);
      const at=[x,top+(start+end)/2], sw=.95*w*start/h, sh=.9*(end-start);
      const shape = { type:'polygon', size:[w*end/h,end-start], fill:c.fill ?? colors[i], flat:true,
        points:[[inset,0],[100-inset,0],[100,100],[0,100]] };
      if(c.src !== undefined) illustrated(c,at,sw,sh,shape,Core.inkOn(shape.fill));
      else nodes.push({...label(c,at,sw,sh),...shape});
    });
  } else if (n.type === 'matrix') {
    if (items.length !== 4 || items.some(c => c.type !== 'cell')) error('A matrix needs four cells in row-major order.');
    const reserve = key => {
      if (n[key] === undefined) return 0;
      if (typeof n[key] !== 'string' || !n[key].trim()) error(key + ' needs a label.');
      return n[key].split('\n').length * (n.font ?? 20) * 1.35 + gap * 2;
    };
    const left = reserve('yLabel'), bottom = reserve('xLabel');
    const cx = x+left/2, cy = y-bottom/2, cw = (w-left-gap)/2, ch = (h-bottom-gap)/2;
    const colors = ['#DBE7FB', mint, '#EAF0F4', '#FFE8C6'];
    items.forEach((c,i) => {
      const at = [cx+(i%2-.5)*(cw+gap),cy+(Math.floor(i/2)-.5)*(ch+gap)];
      const shape={type:'box', size:[cw,ch], radius:gap, fill:c.fill ?? colors[i], flat:true};
      if(c.src !== undefined) illustrated(c,at,.9*cw,.86*ch,shape,Core.inkOn(shape.fill));
      else nodes.push({...label(c,at,.9*cw,.86*ch,c.fill ? undefined : navy),...shape});
    });
    if (bottom) nodes.push(label({id:n.id+'__x',text:n.xLabel}, [cx,y+(h-bottom)/2], w-left, bottom, navy));
    if (left) nodes.push({ ...label({id:n.id+'__y',text:n.yLabel}, [x-(w-left)/2,cy], h-bottom, left, navy), rotate:-90 });
  } else error('Unknown concept ' + n.type + '.');
  return {nodes, relations};
}

// Annotations refer to the source image, never to a page or a particular asset.
// A compass direction selects one third along each axis. Long names select halves.
function photoPlan(n, assets = {}, frame = null) {
  const error = message => { throw new Error(n.id + ' — ' + message); };
  const [image, ...items] = n.children;
  if (image?.type !== 'image' || items.length < 1 || items.length > 4)
    error('annotate needs an image followed by one to four detail items.');
  const check = (o, keys) => {
    const bad = Object.keys(o).find(k => !keys.includes(k));
    if (bad) error(o.id + ' does not accept ' + bad + '.');
    if (o.alt !== undefined && !Core.isStr(o.alt)) error(o.id + ' needs valid alt text.');
  };
  check(image, ['type','id','src','alt']);
  if (image.src !== undefined && (!Core.isStr(image.src) || !image.src.trim()))
    error('An image needs a non-empty asset name.');
  const key = image.src ?? image.id;
  const asset = Object.prototype.hasOwnProperty.call(assets, key) && assets[key];
  const ratio = Core.assetOK(asset) ? asset.w / asset.h : 1.5;
  const gap = n.gap ?? 52;
  if (!Number.isFinite(gap) || gap < 0) error('Use a nonnegative gap.');
  const iw = Math.min(items.length > 1 ? 448 : 504, 330 * ratio), ih = iw / ratio;
  if (Math.min(iw, ih) < 1) error('The aspect ratio of this photo is too extreme.');
  const compass = ['nw','n','ne','w','c','e','sw','s','se'];
  const halves = {left:[25,50,50,100], right:[75,50,50,100], top:[50,25,100,50], bottom:[50,75,100,50]};
  const pct = v => Math.round(v * 1000000) / 1000000 + '%';
  const pair = a => Array.isArray(a) && a.length === 2 && a.every(v => typeof v === 'string' && /^(?:\d+(?:\.\d+)?|\.\d+)%$/.test(v));
  function area(d) {
    if (d.region === undefined) {
      if (!pair(d.at) || !pair(d.size)) error(d.id + ' needs a region or percentage pairs for at and size.');
      const [x,y,w,h] = [...d.at, ...d.size].map(parseFloat);
      if (![x,y,w,h].every(Number.isFinite) || w < .01 || h < .01 ||
          x-w/2 < 0 || x+w/2 > 100 || y-h/2 < 0 || y+h/2 > 100)
        error(d.id + ' must be fully inside the photo.');
      return [x,y,w,h];
    }
    if (d.at !== undefined || d.size !== undefined) error(d.id + ' cannot combine region and coordinates.');
    if (typeof d.region === 'string' && Object.prototype.hasOwnProperty.call(halves, d.region)) return halves[d.region];
    const k = compass.indexOf(d.region);
    if (k < 0) error(d.id + ' region must be nw, n, ne, w, c, e, sw, s, se, left, right, top or bottom.');
    return [100 * (k%3+.5)/3, 100 * (Math.floor(k/3)+.5)/3, 100/3, 100/3];
  }

  const notes = items.map((d,i) => {
    if (d.type !== 'detail' || !Core.isStr(d.text) || !d.text.trim()) error(d.id + ' needs a detail with a quoted label.');
    check(d, ['id','type','text','region','at','size','alt','border','ink']);
    const [x,y,w,h] = area(d);
    const tx = iw * (x/100-.5), ty = ih * (y/100-.5);
    const tw = iw * w/100, th = ih * h/100;
    const limit = items.length === 1 ? 326 : 252;
    const scale = Math.max(1.12, Math.min(limit / tw, (limit * .84) / th));
    const zw = tw * scale, zh = th * scale;
    if (Math.min(zw,zh) < 1) error('Detail is too narrow to show.');
    const rows = d.text.split('\n'), lh = rows.length * 25;
    const lw = Math.max(...rows.map(row => [...row].reduce((v,c) => v + (/^[a-z0-9 ]$/.test(c) ? 12 : 19),0))) + 12;
    const border = d.border ?? ['#F2A92D','#18BDA4','#608BF4','#E5758A'][i];
    return {d, tx, ty, x, y, w, h, zw, zh, lh, bw: Math.max(zw, lw), bh: zh + 13 + lh, border};
  });

  // Keep a wide, shallow strip above or below the photo. Put other callouts
  // beside it, sorted in source order along the edge to avoid crossing leaders.
  const lanes = {left:[], right:[], top:[], bottom:[]};
  for (const p of notes) {
    if (p.zw > 340 && p.zh < p.zw/2) lanes[p.y < 50 ? 'top' : 'bottom'].push(p);
    else if (p.x === 50) lanes[lanes.left.length < lanes.right.length ? 'left' : 'right'].push(p);
    else lanes[p.x < 50 ? 'left' : 'right'].push(p);
  }
  let l = -iw/2, r = iw/2, t = -ih/2, b = ih/2;
  function record(p, zx, zy, above) {
    p.zx = zx; p.zy = zy;
    p.ly = zy + (above ? -1 : 1) * (p.zh/2 + 13 + p.lh/2);
    l = Math.min(l,zx-p.bw/2); r = Math.max(r,zx+p.bw/2);
    t = Math.min(t,zy-p.zh/2,p.ly-p.lh/2); b = Math.max(b,zy+p.zh/2,p.ly+p.lh/2);
  }
  for (const side of ['left','right','top','bottom']) {
    const lane = lanes[side];
    if (!lane.length) continue;
    const lateral = side === 'left' || side === 'right', sign = side === 'left' ? -1 : 1;
    lane.sort((u,v) => lateral ? u.ty-v.ty || sign*(u.tx-v.tx) : u.tx-v.tx);
    const length = lane.reduce((sum,p) => sum + (lateral ? p.bh : p.bw),0) + (lane.length-1)*22;
    const maxWidth = Math.max(...lane.map(p => p.bw));
    const yEdge = side === 'top' ? t-gap : b+gap;
    let cursor = -length/2;
    for (const p of lane) {
      if (lateral) {
        record(p, sign*(iw/2 + gap + maxWidth/2), cursor + p.zh/2, false);
        cursor += p.bh + 22;
      } else {
        record(p, cursor + p.bw/2, yEdge + (side === 'top' ? -1 : 1)*p.zh/2, side === 'top');
        cursor += p.bw + 22;
      }
    }
  }
  const dx = (frame?.x ?? 0) - (l+r)/2, dy = (frame?.y ?? 0) - (t+b)/2;
  const nodes = [{...image, at:[dx,dy], size:[iw,ih], radius:7}], relations = [], edges = [];
  for (const p of notes) {
    const {d,border} = p, region = d.id+'__focus', label = d.id+'__label';
    nodes.push({id:region, type:'focus', ref:image.id, at:[pct(p.x),pct(p.y)], size:[pct(p.w),pct(p.h)],
      alt:d.alt ?? d.text, border, stroke:3.5, radius:4, dim:notes.length === 1 ? 25 : 0});
    nodes.push({id:d.id, type:'zoom', from:region, at:[p.zx+dx,p.zy+dy], size:[p.zw,p.zh],
      border, stroke:3.5, radius:7, alt:d.alt ?? d.text});
    nodes.push({id:label, type:'text', text:d.text, ink:d.ink ?? '#17394B', at:[p.zx+dx,p.ly+dy], font:18, bold:true});
    relations.push({from:label,kind:'labels',to:region});
    edges.push({fromNode:region,kind:'--',toNode:d.id,color:border,stroke:2.5});
  }
  return {w:r-l+4,h:b-t+4,nodes,relations,edges};
}

  const methods={conceptMeasure,layoutConcept,photoPlan};
  libraries.set(kit,methods);
  return methods;
}
const concept=(min,max,metadata,options=['font'])=>({
  min,max,options,
  measure:(n,assets,kit)=>library(kit).conceptMeasure(n),
  compose:(n,frame,assets,kit)=>library(kit).layoutConcept(n,frame),
  metadata
});
const ordered=()=>({order:'top to bottom'});
const definitions={
  compare:{layout:'row',equal:true,alignRows:true,min:2,max:2,relation:'compares'},
  venn:concept(3,3,n=>({roles:Object.fromEntries(n.children.map(c=>[c.id,c.type]))})),
  pyramid:concept(2,6,ordered),
  matrix:concept(4,4,n=>({xLabel:n.xLabel,yLabel:n.yLabel,order:'top-left, top-right, bottom-left, bottom-right'}),['font','xLabel','yLabel']),
  annotate:{
    min:2,max:5,options:['gap'],
    measure:(n,assets,kit)=>library(kit).photoPlan(n,assets),
    compose:(n,frame,assets,kit)=>library(kit).photoPlan(n,assets,frame),
    metadata:n=>({image:n.children[0].id,regions:n.children.slice(1).map(c=>({id:c.id,region:c.region??{at:c.at,size:c.size}}))})
  },
  rings:concept(2,6,()=>({order:'outer to inner'})),
  funnel:concept(2,6,ordered)
};
for(const def of Object.values(definitions)){
  if(def.options)Object.freeze(def.options);
  Object.freeze(def);
}
return Object.freeze({api:1,name:'standard',version:'0.10.1',concepts:Object.freeze(definitions)});

})();
export default OrbfinStandard;
