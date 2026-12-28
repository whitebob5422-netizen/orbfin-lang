// Apply the lines to a diagram that Mermaid has already drawn. The view keeps
// Mermaid's own geometry, so update() can run on every pointer move.
const svgNS='http://www.w3.org/2000/svg';
const views=new WeakMap();
const assetOK=a=>!!a&&typeof a.url==='string'&&/^(?:data:image\/(?:png|jpeg|webp);base64,[a-zA-Z0-9+/]+=*|blob:\S+)$/.test(a.url)&&a.w>0&&a.h>0;
const paint=c=>palette[c]??[c,c,c];

class View {
  constructor(svg,options,source) {
    this.svg=svg;this.options=options;this.source=null;this.problems=[];
    if(!svg.isConnected||!svg.getScreenCTM())throw new Error('Put the Mermaid SVG in a visible document before applying annotations.');
    this.scene=scan(svg,source);this.kind=this.scene.kind;
    const {nodes,clusters,edges}=this.scene,traits=diagramKinds[this.kind]??{};
    this.movable=!!traits.move;this.stretch=!!traits.stretch;this.direct=!!traits.direct;
    const v=svg.viewBox.baseVal;
    this.view={x:v.x+v.width/2,y:v.y+v.height/2,w:v.width,h:v.height};
    this.maxWidth=svg.style.maxWidth;
    for(const p of [...nodes,...clusters]){
      p.base=this.baseOf(p);p.now={...p.base};
      p.transform=p.el.getAttribute('transform');
    }
    for(const e of edges)this.settle(e);
    nameParts(svg,this.scene);
    if(this.movable)this.prepare(nodes,clusters,edges);
    this.scene.contour=(n,x,y,u,v)=>this.contour(n,x,y,u,v);
    this.scene.pointed=n=>n.type!=='group'&&!!n.shape&&!this.square(n);
    this.layer=this.make('g',{class:'orbfin-annotations'});
    svg.append(this.layer);
  }
  make(tag,attrs={},style='') {
    const el=this.svg.ownerDocument.createElementNS(svgNS,tag);
    for(const [k,v] of Object.entries(attrs))el.setAttribute(k,v);
    // Inline style wins over the diagram's own CSS rules.
    if(style)el.setAttribute('style',style);
    return el;
  }
  matrix(el){return this.svg.getScreenCTM().inverse().multiply(el.getScreenCTM())}
  measure(el,screen=!el.getBBox) {
    // Text inside a foreignObject is HTML and only knows its place on screen.
    // So does a shape that CSS turns around its own center.
    const b=screen?el.getBoundingClientRect():el.getBBox(),m=screen?this.svg.getScreenCTM().inverse():this.matrix(el);
    const p=[[b.x,b.y],[b.x+b.width,b.y],[b.x,b.y+b.height],[b.x+b.width,b.y+b.height]].map(([x,y])=>new DOMPoint(x,y).matrixTransform(m));
    const x=p.map(q=>q.x),y=p.map(q=>q.y),l=Math.min(...x),t=Math.min(...y),r=Math.max(...x),d=Math.max(...y);
    return {x:(l+r)/2,y:(t+d)/2,w:r-l,h:d-t};
  }
  along(path,length){const p=path.getPointAtLength(length).matrixTransform(this.matrix(path));return [p.x,p.y]}
  square(n){return !n.within&&n.shape.tagName==='rect'&&!(+n.shape.getAttribute('rx')>8)||n.flat===true}

  // The box of a part before anything moves.
  baseOf(p) {
    if(p.type==='group')return this.measure(p.shape);
    if(p.point){const q=new DOMPoint(...p.point).matrixTransform(this.matrix(p.el));return {x:q.x,y:q.y,w:14,h:14}}
    const outer=this.movable&&p.shape?.tagName!=='rect'&&p.shape?.closest('.outer-path');
    const b=this.measure(outer&&outer!==p.shape?outer:p.el,p.turned);
    // Connectors meet in the middle of a junction, which shows nothing itself.
    if(p.dot)return {x:b.x,y:b.y,w:1,h:1};
    return p.el.tagName==='text'?{...b,caption:true}:b;
  }
  // Find the two parts that a connector joins. Its id may name them. When it
  // does not, or can be read in several ways, the drawn ends decide.
  settle(e) {
    if(e.from!==undefined)return;
    if(e.path.tagName==='line'){
      // A line cannot bend, so a part that moves needs a path in its place.
      const v=k=>+e.path.getAttribute(k)||0,path=this.make('path',{d:'M'+v('x1')+','+v('y1')+'L'+v('x2')+','+v('y2')});
      for(const {name,value} of e.path.attributes)if(!/^[xy][12]$/.test(name))path.setAttribute(name,value);
      path.style.fill='none';
      e.path.replaceWith(path);
      if(e.el===e.path)e.el=path;
      e.path=path;
    }
    const length=e.path.getTotalLength();
    if(!length){[e.a,e.b]=e.fits[0]??[];return}
    const {nodes,clusters}=this.scene,ends=[this.along(e.path,0),this.along(e.path,length)];
    const boxOf=n=>n.port?n.portBox??=this.measure(n.port):n.base;
    const away=(p,n)=>{const b=boxOf(n);return Math.hypot(Math.max(0,Math.abs(p[0]-b.x)-b.w/2),Math.max(0,Math.abs(p[1]-b.y)-b.h/2))};
    // An end inside a group does not touch it. Measure to its outline.
    const rim=(p,c)=>{const b=c.base,u=Math.abs(p[0]-b.x)-b.w/2,v=Math.abs(p[1]-b.y)-b.h/2;return u>0||v>0?Math.hypot(Math.max(0,u),Math.max(0,v)):Math.min(-u,-v)};
    if(e.fits.length){
      const score=f=>f.reduce((v,n,i)=>v+(n.type==='group'?rim:away)(ends[i],n),0);
      [e.a,e.b]=e.fits.length>1?[...e.fits].sort((p,q)=>score(p)-score(q))[0]:e.fits[0];
      return;
    }
    const near=p=>[...nodes.map(n=>[away(p,n),n]),...(this.movable?clusters.map(c=>[rim(p,c)+3,c]):[])].filter(([d])=>d<30).sort((a,b)=>a[0]-b[0])[0]?.[1];
    e.a=near(ends[0]);e.b=near(ends[1]);
  }

  prepare(nodes,clusters,edges) {
    // Version 12 draws plain boxes as sketch paths. Test the corners once.
    for(const n of nodes)if(n.shape&&n.shape.tagName!=='rect'&&n.flat===undefined){
      const b=n.base;
      n.flat=[[-1,-1],[1,-1],[1,1],[-1,1]].every(([u,v])=>this.inside(n,b.x+u*(b.w/2-3),b.y+v*(b.h/2-3)));
    }
    const holds=(c,n)=>n!==c&&Math.abs(n.base.x-c.base.x)+n.base.w/2<=c.base.w/2+1&&Math.abs(n.base.y-c.base.y)+n.base.h/2<=c.base.h/2+1;
    for(const c of clusters){
      c.inner=[...nodes,...clusters].filter(n=>holds(c,n));
      c.rects=(c.rects??[...c.el.querySelectorAll(':scope > rect')]).map(el=>({el,...Object.fromEntries(['x','y','width','height'].map(k=>[k,+el.getAttribute(k)||0]))}));
      c.titles=(c.titles??c.labels.slice(0,1)).map(el=>({el,transform:el.getAttribute('transform')}));
      c.titleBase=c.titles.length?this.measure(c.labels[0]??c.titles[0].el):null;
      // A title in the corner keeps its distance to the left side.
      c.left=!!c.titleBase&&Math.abs(c.titleBase.x-c.base.x)>12;
    }
    clusters.sort((a,b)=>a.base.w*a.base.h-b.base.w*b.base.h);
    for(const c of clusters)if(c.inner.length){
      const u=this.union(c.inner.map(n=>n.base)),b=c.base;
      c.pad=[u.x-u.w/2-b.x+b.w/2,u.y-u.h/2-b.y+b.h/2,b.x+b.w/2-u.x-u.w/2,b.y+b.h/2-u.y-u.h/2];
    }
    for(const e of edges){
      e.length=e.path.getTotalLength();
      if(!e.length)continue;
      e.d=e.path.getAttribute('d');e.style=e.path.getAttribute('style');
      e.end=[this.along(e.path,0),this.along(e.path,e.length)];
      const step=Math.min(4,e.length/4),q=[this.along(e.path,step),this.along(e.path,e.length-step)];
      e.dir=e.end.map((p,i)=>{const l=Math.hypot(p[0]-q[i][0],p[1]-q[i][1])||1;return [(p[0]-q[i][0])/l,(p[1]-q[i][1])/l]});
      e.middle=this.along(e.path,e.length/2);
      e.gap=e.end.map((p,i)=>this.gap([e.a,e.b][i],p,e.dir[i]));
      e.fixed=[...e.markers.map(el=>({el,end:this.nearest(el,e.end)})),...e.labels.map(el=>({el,label:true})),...e.ends.map(el=>({el,end:this.nearest(el,e.end)}))]
        .map(q=>({...q,base:this.measure(q.el),transform:q.el.getAttribute('transform')}));
      // The dash pattern of version 12 hides the line under the arrowhead.
      e.dash=e.style?.match(/stroke-dasharray:\s*0\s+([\d.]+)\s+[\d.]+\s+([\d.]+)\s*(?:;|$)/)?.slice(1).map(Number);
    }
    for(const el of this.scene.loose){
      const b=this.measure(el);let best=null;
      for(const e of edges)if(e.end)e.end.forEach((p,end)=>{const d=Math.hypot(p[0]-b.x,p[1]-b.y);if(!best||d<best.d)best={d,e,end}});
      best?.e.fixed.push({el,end:best.end,base:b,transform:el.getAttribute('transform'),terminal:true});
    }
    for(const e of edges)for(const q of e.fixed??[])if(e.ends.includes(q.el))q.terminal=true;
  }
  nearest(el,ends){const b=this.measure(el);const d=ends.map(p=>Math.hypot(p[0]-b.x,p[1]-b.y));return d[0]<d[1]?0:1}
  inside(n,x,y) {
    if(typeof n.shape?.isPointInFill!=='function')return true;
    return n.shape.isPointInFill(new DOMPoint(x,y).matrixTransform(this.matrix(n.shape).inverse()));
  }
  // Walk from the bounding box towards the center until the shape begins.
  contour(n,x,y,u,v) {
    if(n.type==='group'||!n.shape||this.square(n))return [x,y];
    const far=Math.max(n.now.w,n.now.h)/2;
    for(let i=0;i<=far;i++)if(this.inside(n,x+u*i,y+v*i))return [x+u*i,y+v*i];
    return [x,y];
  }
  // How far a connector stopped short of the shape, for its arrowhead.
  gap(n,p,dir) {
    if(!n)return 0;
    const within=(x,y)=>n.type==='group'||!n.shape||this.square(n)?Math.abs(x-n.base.x)<=n.base.w/2&&Math.abs(y-n.base.y)<=n.base.h/2:this.inside(n,x,y);
    for(let i=0;i<=30;i++)if(within(p[0]+dir[0]*i,p[1]+dir[1]*i))return i;
    return 0;
  }
  union(list) {
    const l=Math.min(...list.map(b=>b.x-b.w/2)),r=Math.max(...list.map(b=>b.x+b.w/2)),t=Math.min(...list.map(b=>b.y-b.h/2)),d=Math.max(...list.map(b=>b.y+b.h/2));
    return {x:(l+r)/2,y:(t+d)/2,w:r-l,h:d-t};
  }

  // ---- Targets ----
  find(name) {
    const {nodes,clusters,edges}=this.scene,named=t=>[nodes,clusters,edges].map(l=>l.find(p=>p.target===t)).find(Boolean);
    const exact=named(canonicalTarget(name));
    if(exact)return exact;
    const {ends,number}=targetEnds(name);
    if(ends.length===2){
      // The ends may be written differently, such as "Buy" and Buy.
      const [a,b]=ends.map(t=>this.find(t));
      return a?.target&&b?.target?edges.find(e=>e.target===canonicalTarget((a.alias??a.target)+'->'+(b.alias??b.target)+number)):undefined;
    }
    // Quotes are for the text on screen. A diagram without ids in its source
    // does not need them.
    const [,raw,word,k]=name.match(/^(?:("(?:\\.|[^"\\])*")|(.+?))(?:#(\d+))?$/)??[];
    if(!raw&&!nodes.some(n=>n.target?.[0]==='"'))return undefined;
    const text=plain(raw?JSON.parse(raw):word),hit=this.scene.texts.filter(t=>t.text===text)[(k??1)-1];
    return hit?.part??(hit&&{type:'text',target:name,el:hit.el});
  }
  boxOf(p) {
    if(p.type==='node'||p.type==='group')return p.now;
    if(p.type==='edge'){
      if(p.labels.length)return {...this.union(p.labels.map(l=>this.measure(l))),caption:true};
      const length=p.path.getTotalLength(),[x,y]=this.along(p.path,length/2);
      return {x,y,w:0,h:0};
    }
    return {...this.measure(p.el),caption:true};
  }
  // Everything an annotation can name, for menus and completion.
  targets() {
    const {nodes,clusters,edges}=this.scene;
    return [...nodes,...clusters,...edges].filter(p=>p.target!=null).map(p=>({target:p.target,type:p.type,label:p.labels.length>1?p.labels.map(l=>l.textContent.trim()).join('\n'):p.name,
      movable:this.movable&&p.type!=='edge',box:(({x,y,w,h})=>({x,y,w,h}))(this.boxOf(p))}));
  }
  local(clientX,clientY){const p=new DOMPoint(clientX,clientY).matrixTransform(this.svg.getScreenCTM().inverse());return [p.x,p.y]}
  // The part or annotation under the pointer, or null.
  targetAt(clientX,clientY) {
    const {nodes,clusters,edges}=this.scene;
    for(const el of this.svg.ownerDocument.elementsFromPoint(clientX,clientY)){
      if(!this.svg.contains(el)||el===this.svg)continue;
      const mark=el.closest('[data-orbfin-id]');
      if(mark)return {target:mark.getAttribute('data-orbfin-id'),type:'annotation'};
      // Points on one line share its element. Those are found by distance.
      const p=[...nodes,...edges].find(q=>!q.point&&(q.el.contains(el)||q.labels.some(l=>l.contains(el))));
      if(p?.target!=null)return {target:p.target,type:p.type};
    }
    const at=this.local(clientX,clientY),reach=9/(this.svg.getScreenCTM().a||1);let best=null;
    const dot=nodes.filter(n=>n.point).map(n=>[Math.hypot(n.now.x-at[0],n.now.y-at[1]),n]).sort((a,b)=>a[0]-b[0])[0];
    if(dot&&dot[0]<reach+5)return {target:dot[1].target,type:'node'};
    for(const e of edges)if(e.target!=null){
      const length=e.path.getTotalLength();
      for(let l=0;l<=length;l+=6){const [x,y]=this.along(e.path,l),d=Math.hypot(x-at[0],y-at[1]);if(d<reach&&(!best||d<best.d))best={d,e}}
    }
    if(best)return {target:best.e.target,type:'edge'};
    const inside=[...clusters].sort((a,b)=>a.now.w*a.now.h-b.now.w*b.now.h).find(c=>Math.abs(at[0]-c.now.x)<=c.now.w/2&&Math.abs(at[1]-c.now.y)<=c.now.h/2);
    return inside?{target:inside.target,type:'group'}:null;
  }
  // The point as at=[x%,y%] inside an annotation or a part.
  percentAt(name,clientX,clientY) {
    const b=this.boxes?.get(name)??(this.find(name)&&this.boxOf(this.find(name)));
    if(!b?.w||!b.h)return null;
    const p=this.local(clientX,clientY),cut=v=>Math.round(Math.max(0,Math.min(100,v*100+50))*10)/10+'%';
    return [cut((p[0]-b.x)/b.w),cut((p[1]-b.y)/b.h)];
  }
  // A new source in which a part or an annotation is dx, dy further on.
  move(name,dx,dy,source=this.source) {
    const doc=parse(source),n=doc.items.find(q=>q.id===name);
    if(n){
      const from=n.offset??this.offsets.get(name);
      if(n.type==='frame'||!from)throw new Error('This annotation follows its target.');
      return setItem(source,name,{offset:[Math.round(from[0]+dx),Math.round(from[1]+dy)]});
    }
    const p=this.find(name);
    if(!p||!this.movable||!['node','group'].includes(p.type))throw new Error('This part cannot be moved.');
    const old=doc.parts.find(q=>canonicalTarget(q.target)===canonicalTarget(name))?.move??[0,0],next=[Math.round(old[0]+dx),Math.round(old[1]+dy)];
    return setPart(source,name,{move:next[0]||next[1]?next:null});
  }

  // ---- Drawing ----
  update(source) {
    const doc=parse(source);
    if(this.source!==null&&doc.body.trim()!==parse(this.source).body.trim())
      throw new Error('The diagram itself has changed. Render it with Mermaid again, then apply.');
    this.source=source;this.problems=[...doc.problems];
    const report=(code,message,o,more)=>this.problems.push(problem(code,message,{line:doc.marks.get(o)?.line,...(o?.id?{id:o.id}:{}),...more}));
    this.layer.replaceChildren();this.boxes=new Map();this.offsets=new Map();
    const lines=[...doc.parts,...doc.items];
    // A type that is not known yet still offers every text on it.
    const {nodes,clusters,texts}=this.scene;
    if(lines.length&&!(this.kind?nodes.length||clusters.length:texts.length))
      this.problems.push(problem('unreadable-diagram','No parts were recognized in the output of this Mermaid version. Nothing was applied.'));
    else this.draw(doc,report);
    this.frame();
    return this;
  }
  draw(doc,report) {
    const missing=t=>/^[^"]*--|==|-\.|~/.test(t)?' Write a connector as from->to, whatever its line looks like.':' Check the name, or use the displayed "text".';
    const moves=new Map(),looks=[];
    for(const o of doc.parts){
      const p=this.find(o.target);
      if(!p){report('missing-target','No part '+o.target+' in this diagram.'+missing(o.target),o,{target:o.target});continue}
      if(o.move){
        if(this.movable&&['node','group'].includes(p.type))moves.set(p,o.move);
        else report('immovable',this.movable?'Only nodes and groups can move.':'Positions carry meaning in this diagram. move is ignored.',o,{target:o.target});
      }
      if(o.icon||o.image)looks.push([p,o]);
    }
    if(this.movable)this.arrange(moves);
    for(const [p,o] of looks)this.decorate(p,o,report);

    const {nodes,clusters,edges}=this.scene,ids=new Map(doc.items.map(n=>[n.id,n]));
    const solid=nodes.map(n=>n.now);
    const wires=edges.flatMap(e=>{
      const b=this.boxOf(e),length=e.path.getTotalLength(),n=Math.max(1,Math.min(24,Math.ceil(length/40))),list=[];
      for(let i=0;i<n;i++)list.push({...segmentBox(this.along(e.path,length*i/n),this.along(e.path,length*(i+1)/n)),weight:60});
      return b.w?[...list,{...b,weight:500}]:list;
    }).concat(clusters.filter(c=>c.titleNow).map(c=>({...c.titleNow,weight:500})),
      this.movable?[]:[...this.scene.texts.filter(t=>t.el).map(t=>t.el),...nodes.flatMap(n=>n.labels.filter(l=>!n.el.contains(l)))].map(el=>({...this.measure(el),weight:900})));
    for(const n of ids.values())if(this.find(n.id))report('ambiguous-id','The diagram also has a part named '+n.id+'. Choose another id.',n);
    const cycles=new Set();
    for(const n of annotationOrder(doc.items,q=>cycles.add(q))){
      const to=n[annotationSpec[n.type].verb],parent=ids.get(to);
      if(cycles.has(n)){report('circular','Annotations refer to each other in a circle.',n,{target:to});continue}
      const p=parent?null:this.find(to);
      if(parent&&!this.boxes.has(to)){report('missing-target','The target '+to+' is not shown.',n,{target:to});continue}
      if(!parent&&!p){report('missing-target','No part '+to+' in this diagram.'+missing(to),n,{target:to});continue}
      const target=parent?this.boxes.get(to):this.boxOf(p);
      const others=[...solid,...this.boxes.values()].filter(b=>b!==target).concat(wires.filter(b=>b.x!==target.x||b.y!==target.y));
      const asset=n.type==='image'?this.asset(n.src,report,n):null;
      const holder=p?.type==='text'&&nodes.find(q=>q.el.contains(p.el));
      const around=holder?{...target,x:holder.now.x,w:holder.now.w,beside:true}:target;
      const box=annotationBox(n,target,others,this.view,asset,around),point=annotationPoint(n,target);
      const pin=p&&n.at===undefined?this.pinOf(p):null;
      if(pin&&n.type==='badge'&&!n.offset){box.x=pin.x;box.y=pin.y}
      box.image=n.type==='image';
      this.boxes.set(n.id,box);
      if(n.type!=='frame')this.offsets.set(n.id,[box.x-point.x,box.y-point.y]);
      const reach=p?.shape&&this.movable&&!(p.type==='group')&&!this.square(p)?(u,v)=>{
        const far=Math.min(p.now.w/2/(Math.abs(u)||1e-9),p.now.h/2/(Math.abs(v)||1e-9)),q=this.contour(p,p.now.x+u*far,p.now.y+v*far,-u,-v);
        return Math.hypot(q[0]-p.now.x,q[1]-p.now.y);
      }:null;
      this.paint(n,box,pin??annotationTip(n,target,box,reach),asset,!!target.image,to,pin&&p.shape);
    }
  }
  // The point that stands for a shape which is not a box: the widest clear spot
  // of an area, or the most separate point of an outline.
  pinOf(p) {
    if(!p.pin||!p.shape)return null;
    if(p.pinned)return p.pinned;
    this.words??=this.scene.texts.flatMap(t=>t.el?[t.el]:t.part.labels).map(el=>this.measure(el));
    const b=p.base,rivals=this.scene.nodes.filter(q=>q!==p&&q.pin&&q.shape);
    const off=(x,y)=>Math.min(1e9,...this.words.map(w=>Math.hypot(Math.max(0,Math.abs(x-w.x)-w.w/2),Math.max(0,Math.abs(y-w.y)-w.h/2))));
    let points=[],bad=[];
    if(p.pin==='line'){
      const trace=q=>q.trace??=Array.from({length:72},(_,i)=>this.along(q.shape,q.shape.getTotalLength()*i/72));
      points=trace(p);bad=rivals.flatMap(trace);
    }else{
      // Smaller areas on top, such as the overlap of two sets, are not its own.
      const over=rivals.filter(q=>q.base.w*q.base.h<b.w*b.h||q.el.matches('.venn-circle')&&p.el.matches('.venn-circle')),n=26;
      const own=[];
      for(let i=0;i<=n;i++)for(let j=0;j<=n;j++){
        const x=b.x+(i/n-.5)*b.w,y=b.y+(j/n-.5)*b.h;
        if(!this.inside(p,x,y)){bad.push([x,y]);continue}
        own.push([x,y]);
        (over.some(q=>this.inside(q,x,y))?bad:points).push([x,y]);
      }
      if(!points.length)points=own;
    }
    let best=null;
    for(const [x,y] of points){
      const room=Math.min(off(x,y),...bad.map(q=>Math.hypot(q[0]-x,q[1]-y)));
      if(!best||room>best.room)best={x,y,room};
    }
    return p.pinned=best?{x:best.x,y:best.y}:{x:b.x,y:b.y};
  }
  asset(name,report,o) {
    const a=has(this.options.assets??{},name)?this.options.assets[name]:null;
    if(assetOK(a))return a;
    report('missing-asset','No image named '+name+'.',o);return null;
  }

  arrange(moves) {
    const {nodes,clusters,edges}=this.scene,parts=[...nodes,...clusters],set=(el,t)=>t?el.setAttribute('transform',t):el.removeAttribute('transform');
    const prefix=(q,x,y)=>set(q.el,[x||y?'translate('+fmt(x)+','+fmt(y)+')':'',q.transform??''].filter(Boolean).join(' '));
    for(const p of parts)p.shift=[...(moves.get(p)??[0,0])];
    // Moving a group carries everything inside it.
    for(const p of parts)for(const c of clusters)if(c.inner.includes(p)&&moves.has(c)){p.shift[0]+=moves.get(c)[0];p.shift[1]+=moves.get(c)[1]}
    for(const n of nodes){
      n.now={...n.base,x:n.base.x+n.shift[0],y:n.base.y+n.shift[1]};
      prefix(n,...n.shift);
    }
    for(const c of clusters){
      const b=c.base,rigid=!c.pad||c.inner.every(n=>n.shift[0]===c.shift[0]&&n.shift[1]===c.shift[1]);
      if(rigid)c.now={...b,x:b.x+c.shift[0],y:b.y+c.shift[1]};
      else{
        // Keep the original margins around parts that moved individually.
        const u=this.union(c.inner.map(n=>n.now)),[l,t,r,d]=c.pad;
        const x=[u.x-u.w/2-l,u.x+u.w/2+r],y=[u.y-u.h/2-t,u.y+u.h/2+d];
        c.now={x:(x[0]+x[1])/2,y:(y[0]+y[1])/2,w:x[1]-x[0],h:y[1]-y[0]};
      }
      const left=c.now.x-c.now.w/2-b.x+b.w/2,top=c.now.y-c.now.h/2-b.y+b.h/2;
      for(const r of c.rects){
        const v={x:r.x+left,y:r.y+top,width:Math.max(1,r.width+c.now.w-b.w),height:Math.max(1,r.height+c.now.h-b.h)};
        for(const k in v)r.el.setAttribute(k,fmt(v[k]));
      }
      if(c.titleBase){
        const dx=c.left?left:c.now.x-b.x;
        for(const q of c.titles)prefix(q,dx,top);
        c.titleNow={...c.titleBase,x:c.titleBase.x+dx,y:c.titleBase.y+top};
      }
    }
    const delta=n=>n?['x','y','w','h'].map(k=>n.now[k]-n.base[k]):[0,0,0,0];
    const open=[];
    for(const e of edges){
      if(!e.end)continue;
      const a=delta(e.a),b=delta(e.b),still=a.every((v,i)=>Math.abs(v-b[i])<.01)&&Math.abs(a[2])<.01&&Math.abs(a[3])<.01;
      if(!still&&e.a&&e.b&&e.a!==e.b){
        if(this.stretch)this.follow(e,a,b);
        else open.push(e);
        continue;
      }
      const [x,y]=still||e.a===e.b?a:[0,0];
      e.moved=!!(x||y);
      e.path.setAttribute('d',e.d);
      e.style===null?e.path.removeAttribute('style'):e.path.setAttribute('style',e.style);
      set(e.path,x||y?'translate('+fmt(x)+','+fmt(y)+')':'');
      for(const q of e.fixed)prefix(q,x,y);
    }
    const taken=edges.filter(e=>e.end&&!open.includes(e)).flatMap(e=>e.labels.map(l=>this.measure(l)));
    // Keep the course that Mermaid chose while it still works.
    const rest=[];
    this.scene.lines=edges.filter(e=>e.end&&!open.includes(e)&&!this.stretch).map(e=>{
      const [x,y]=e.a?.shift??[0,0];
      return this.cornersOf(e)?.map(p=>[p[0]+(e.moved?x:0),p[1]+(e.moved?y:0)]);
    }).filter(Boolean);
    for(const e of open){
      const points=this.direct?this.straight(e):this.keep(e);
      if(points){this.scene.lines.push(points);this.redraw(e,points,prefix,taken,!this.direct)}
      else rest.push(e);
    }
    for(const [e,points] of routeEdges(rest,this.scene))this.redraw(e,points,prefix,taken);
  }
  cornersOf(e) {
    if(e.corners!==undefined)return e.corners;
    // Read the original line, wherever it is now.
    const now=e.path.getAttribute('d'),place=e.path.getAttribute('transform');
    e.path.setAttribute('d',e.d);e.path.removeAttribute('transform');
    const n=Math.min(1500,Math.ceil(e.length*2));
    e.corners=cornersOf(Array.from({length:n+1},(_,i)=>this.along(e.path,e.length*i/n)));
    e.path.setAttribute('d',now);
    if(place!==null)e.path.setAttribute('transform',place);
    return e.corners;
  }
  keep(e) {
    const corners=this.cornersOf(e);
    if(!corners||corners.length===2&&Math.min(...[0,1].map(k=>Math.abs(corners[0][k]-corners[1][k])))>.6)return null;
    // A group may also have changed its size.
    const [p,q]=[e.a,e.b].map((n,i)=>['x','y'].map((k,j)=>n.now[k]+(e.end[i][j]-n.base[k])*(n.now['wh'[j]]/(n.base['wh'[j]]||1))));
    const points=followCorners(corners,p,q,12);
    if(!points)return null;
    // The new course must not cross parts that the old one avoided.
    const hits=(list,box,air)=>list.some((v,i)=>i&&overlaps({...box,w:box.w+air,h:box.h+air},segmentBox(list[i-1],v)));
    for(const n of this.scene.nodes)if(!n.dot){
      const air=n===e.a||n===e.b?-4:4;
      if(hits(points,n.now,air)&&!hits(corners,n.base,air))return null;
    }
    return points;
  }
  // The line between two centers, from outline to outline.
  straight(e) {
    const {x,y}=e.a.now,l=Math.hypot(e.b.now.x-x,e.b.now.y-y)||1,dir=[(e.b.now.x-x)/l,(e.b.now.y-y)/l];
    const end=(n,s,gap)=>{
      const [u,v]=[dir[0]*s,dir[1]*s],far=Math.min(n.now.w/2/(Math.abs(u)||1e-9),n.now.h/2/(Math.abs(v)||1e-9));
      const q=this.contour(n,n.now.x+u*far,n.now.y+v*far,-u,-v);
      return [q[0]+u*gap,q[1]+v*gap];
    };
    return [end(e.a,1,e.gap[0]),end(e.b,-1,e.gap[1])];
  }
  // Shift every point of a line by its share of what its two ends moved.
  follow(e,a,b) {
    const {e:x,f:y}=this.matrix(e.path),[p,q]=e.end;
    e.path.setAttribute('d',e.d.replace(/(-?[\d.]+(?:e-?\d+)?)[\s,]+(-?[\d.]+(?:e-?\d+)?)/gi,(m,u,v)=>{
      const near=Math.hypot(+u+x-p[0],+v+y-p[1]),far=Math.hypot(+u+x-q[0],+v+y-q[1]),t=near/(near+far||1);
      return fmt(+u+a[0]+(b[0]-a[0])*t)+','+fmt(+v+a[1]+(b[1]-a[1])*t);
    }));
  }
  redraw(e,points,prefix,taken,kept=false) {
    e.path.removeAttribute('transform');
    const back=this.matrix(e.path).inverse(),local=p=>{const q=new DOMPoint(p[0],p[1]).matrixTransform(back);return [q.x,q.y]};
    e.path.setAttribute('d',pathData(points.map(local)));
    if(e.style!==null)e.path.setAttribute('style',e.style.replace(/stroke-dash(?:array|offset):[^;]*;?/g,''));
    if(e.dash){
      const [head,tail]=e.dash;
      e.path.style.strokeDasharray=[0,head,fmt(Math.max(1,e.path.getTotalLength()-head-tail)),tail].join(' ');
    }
    const ends=[[points[0],points[1]],[points.at(-1),points.at(-2)]].map(([p,q])=>{const l=Math.hypot(p[0]-q[0],p[1]-q[1])||1;return {p,dir:[(p[0]-q[0])/l,(p[1]-q[1])/l]}});
    // Put captions on the longest straight run, clear of the other captions.
    const runs=[];
    for(let i=1;i<points.length;i++){
      const [p,q]=[points[i-1],points[i]],s=segmentBox(p,q),l=(s.w+s.h)*(s.h<1?1.2:1);
      for(const t of [.5,.25,.75])runs.push({x:p[0]+(q[0]-p[0])*t,y:p[1]+(q[1]-p[1])*t,l:t===.5?l:l*.6});
    }
    const label=e.fixed.find(q=>q.label)?.base;
    const covered=s=>label?taken.reduce((v,b)=>v+Math.max(0,(label.w+b.w)/2+4-Math.abs(s.x-b.x))*Math.max(0,(label.h+b.h)/2+4-Math.abs(s.y-b.y)),0):0;
    const run=runs.map(s=>({...s,covered:covered(s)})).sort((a,b)=>a.covered-b.covered||b.l-a.l)[0];
    if(kept&&label&&e.corners.length===points.length){
      // A caption stays on the same stretch of the line.
      let best=null;
      for(let i=1;i<points.length;i++){
        const [p,q]=[e.corners[i-1],e.corners[i]],u=[q[0]-p[0],q[1]-p[1]],t=Math.max(0,Math.min(1,((label.x-p[0])*u[0]+(label.y-p[1])*u[1])/(u[0]**2+u[1]**2||1)));
        const off=[label.x-p[0]-u[0]*t,label.y-p[1]-u[1]*t],d=Math.hypot(...off);
        if(!best||d<best.d)best={d,x:points[i-1][0]+(points[i][0]-points[i-1][0])*t+off[0],y:points[i-1][1]+(points[i][1]-points[i-1][1])*t+off[1]};
      }
      if(!covered(best))Object.assign(run,best);
    }
    if(label)taken.push({...label,x:run.x,y:run.y});
    for(const q of e.fixed){
      if(q.label){prefix(q,run.x-q.base.x,run.y-q.base.y);continue}
      const {p,dir}=ends[q.end];
      if(q.terminal){
        prefix(q,p[0]-dir[0]*14+Math.abs(dir[1])*14-q.base.x,p[1]-dir[1]*14-Math.abs(dir[0])*14-q.base.y);
        continue;
      }
      // Carry an arrowhead from the old end of the line to the new one.
      const o=e.end[q.end],d=e.dir[q.end],turn=(Math.atan2(dir[1],dir[0])-Math.atan2(d[1],d[0]))*180/Math.PI;
      const from=local(o),to=local(p);
      q.el.setAttribute('transform',['translate('+to.map(fmt)+')','rotate('+fmt(turn)+')','translate('+from.map(v=>fmt(-v))+')',q.transform??''].filter(Boolean).join(' '));
    }
  }

  // An icon or a small picture on the corner of a part.
  decorate(p,o,report) {
    const b=this.boxOf(p),size=o.image?40:28,pin=this.pinOf(p);
    // On a low part the corner would cover the text. Stand in front of it.
    const low=!this.movable&&b.h<34;
    const x=pin?pin.x-size/2:low?b.x-b.w/2-size-3:b.x-b.w/2-(o.image?14:9),y=pin||low?(pin??b).y-size/2:b.y-b.h/2-(o.image?18:11);
    const g=this.make('g',{'data-orbfin-look':o.target,transform:'translate('+fmt(x)+','+fmt(y)+')'},'pointer-events:none');
    const color=palette.navy[1];
    if(o.image){
      const a=this.asset(o.image,report,o);
      if(!a)return;
      g.append(this.make('image',{href:a.url,width:size,height:size,preserveAspectRatio:'xMidYMid slice'},'clip-path:inset(0 round 8px)'),
        this.make('rect',{width:size,height:size,rx:8},'fill:none;stroke:'+color+';stroke-width:2px'));
    }else{
      const art=has(this.options.icons??{},o.icon)?this.options.icons[o.icon]:null;
      if(!art){report('missing-icon','No icon named '+o.icon+'.',o);return}
      const inner=this.make('svg',{x:5,y:5,width:18,height:18,viewBox:'0 0 24 24'},'width:18px;height:18px;fill:none;stroke:#fff;stroke-width:2.1px;stroke-linecap:round;stroke-linejoin:round');
      inner.innerHTML=art;
      g.append(this.make('rect',{width:size,height:size,rx:7},'fill:'+color+';stroke:var(--orbfin-paper,#fff);stroke-width:2px'),inner);
    }
    this.layer.append(g);
  }
  paint(n,b,tip,asset,onImage,to,outline) {
    const [,strong,ink]=paint(n.color??(n.type==='image'?'gray':'red')),paper='var(--orbfin-paper,#fff)';
    const g=this.make('g',{'data-orbfin-id':n.id,'data-orbfin-target':to});
    const rect=(style,more={})=>this.make('rect',{x:fmt(b.x-b.w/2),y:fmt(b.y-b.h/2),width:fmt(b.w),height:fmt(b.h),...more},style);
    const write=(text,font,fill)=>{
      const rows=text.split('\n'),line=font*1.35;
      return rows.map((s,i)=>{
        const t=this.make('text',{x:fmt(b.x),y:fmt(b.y+(i-(rows.length-1)/2)*line+font*.36)},
          'font:700 '+font+'px system-ui,Yu Gothic,Hiragino Sans,Noto Sans CJK JP,sans-serif;fill:'+fill+';stroke:none;text-anchor:middle;dominant-baseline:auto;pointer-events:none');
        t.textContent=s;return t;
      });
    };
    if(n.type!=='frame'&&n.type!=='badge'){
      const leader=annotationLeader(b,tip),thin=n.type==='image';
      if(leader){
        const d=Math.hypot(b.x-tip.x,b.y-tip.y),u=(tip.x-b.x)/d,v=(tip.y-b.y)/d,k=1/Math.max(2*Math.abs(u)/b.w,2*Math.abs(v)/b.h);
        g.append(this.make('path',{d:'M'+[b.x+u*k,b.y+v*k].map(fmt)+'L'+[tip.x,tip.y].map(fmt)},'fill:none;stroke:'+strong+';stroke-width:'+(thin?1.5:2)+'px;pointer-events:none'+(thin?';stroke-dasharray:6 4':'')));
      }
      if(leader||n.at!==undefined)g.append(this.make('circle',{cx:fmt(tip.x),cy:fmt(tip.y),r:thin?3:4.5},'fill:'+strong+';stroke:'+paper+';stroke-width:1.5px;pointer-events:none'));
    }
    if(n.type==='note')g.append(rect('fill:'+paper+';stroke:'+strong+';stroke-width:2px',{rx:6}),...write(b.display,annotationStyle.note.font,'var(--orbfin-ink-'+(n.color??'red').replace('#','')+','+ink+')'));
    else if(n.type==='badge')g.append(rect('fill:'+strong+';stroke:'+paper+';stroke-width:2px',{rx:fmt(b.h/2)}),...write(n.text,annotationStyle.badge.font,light(strong)?'#152a43':'#fff'));
    else if(n.type==='frame'){
      const style='fill:none;stroke:'+strong+';stroke-width:3px;pointer-events:stroke'+(n.dashed?';stroke-dasharray:8 6':'');
      if(outline){
        // Follow the shape. A box around a slice would cut through the others.
        const m=this.matrix(outline);
        g.append(this.make('path',{d:outline.getAttribute('d'),transform:'matrix('+[m.a,m.b,m.c,m.d,m.e,m.f]+')'},style+';vector-effect:non-scaling-stroke'));
      }else g.append(rect(style,{rx:onImage?2:10}));
    }
    else{
      if(asset){
        const pic=this.make('image',{x:fmt(b.x-b.w/2),y:fmt(b.y-b.h/2),width:fmt(b.w),height:fmt(b.h),href:asset.url,preserveAspectRatio:'xMidYMid meet'});
        if(n.alt){const t=this.make('title');t.textContent=n.alt;pic.append(t)}
        g.append(pic);
      }else g.append(rect('fill:#f1f4f8;stroke:none'));
      g.append(rect('fill:transparent;stroke:'+strong+';stroke-width:1.5px'));
    }
    this.layer.append(g);
  }
  // Extend the page only as far as the content needs.
  frame() {
    const {nodes,clusters,edges}=this.scene,list=[this.view],pad=(b,k)=>({...b,w:b.w+k,h:b.h+k});
    if(this.movable){
      for(const p of [...nodes,...clusters])if(p.shift&&(p.now.x!==p.base.x||p.now.y!==p.base.y||p.now.w!==p.base.w||p.now.h!==p.base.h))list.push(pad(p.now,20));
      for(const e of edges)if(e.end&&(e.path.getAttribute('d')!==e.d||e.path.hasAttribute('transform')))list.push(pad(this.measure(e.path),20),...e.labels.map(l=>this.measure(l)));
    }
    for(const b of this.boxes.values())list.push(pad(b,12));
    for(const g of this.layer.querySelectorAll('[data-orbfin-look]'))list.push(pad(this.measure(g),6));
    const u=this.union(list);
    this.svg.setAttribute('viewBox',[u.x-u.w/2,u.y-u.h/2,u.w,u.h].map(fmt).join(' '));
    // Mermaid caps the width in pixels. Grow the cap to keep the text size.
    if(this.maxWidth.endsWith('px'))this.svg.style.maxWidth=fmt(parseFloat(this.maxWidth)*u.w/this.view.w)+'px';
  }
}
const light=hex=>{const [r,g,b]=hex.slice(1).match(/../g).map(v=>parseInt(v,16));return r*.299+g*.587+b*.114>161};

// Apply the lines in source to an SVG that Mermaid drew from the same source.
function apply(svg,source,options={}) {
  let view=views.get(svg);
  if(!view)views.set(svg,view=new View(svg,options,source));
  else view.options={...view.options,...options};
  return view.update(source);
}
let serial=0;
// Render with the host's own Mermaid and apply. Returns the view.
async function render(mermaid,container,source,options={}) {
  const {svg,bindFunctions}=await mermaid.render(options.id??'orbfin-mermaid-'+(++serial),source);
  container.innerHTML=svg;
  const el=container.querySelector('svg');
  bindFunctions?.(container);
  return apply(el,source,options);
}
return Object.freeze({version:'0.10.0',kinds:Object.freeze(Object.keys(diagramKinds)),parse,describe,strip,add,setPart,setItem,remove,rename,apply,render});
