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
