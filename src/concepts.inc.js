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
