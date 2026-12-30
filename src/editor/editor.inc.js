// One figure on the page: drawing, selection and direct manipulation. Every
// action becomes a new source. One that cannot be drawn is never applied.
const directions={e:[1,0],w:[-1,0],s:[0,1],n:[0,-1]};
let active=null,serialNumber=0,drawing=Promise.resolve(),blobs=null;
// Mermaid keeps global state while it draws, so take turns.
const inTurn=work=>drawing=drawing.catch(()=>{}).then(work);
// A strict content policy may forbid blob: images. Try once with one pixel.
const blobsWork=()=>blobs??=(async()=>{
  const url=URL.createObjectURL(new Blob([Uint8Array.from(atob('R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw=='),c=>c.charCodeAt(0))],{type:'image/gif'}));
  try{const i=new Image();i.src=url;await i.decode();return true}catch{return false}finally{URL.revokeObjectURL(url)}
})();
const messageOf=e=>String(e?.message??e).split('\n').slice(0,3).join('\n').slice(0,260);
const clampAngle=a=>((Math.round(a)+180)%360+360)%360-180;

class FigureEditor {
  constructor(parent,options) {
    this.options={...options};this.language=options.language??'mermaid';this.source='';this.engine=options.engine??Orbfin;
    if(this.language==='mermaid'&&!options.mermaid)throw new Error('Pass your Mermaid as options.mermaid.');
    this.icons={...basicIcons,...options.icons};this.pictures=new Map();this.assets={};
    this.selection=null;this.hits=[];this.extras=[];this.past=[];this.future=[];this.queue=Promise.resolve();this.ticket=0;
    const doc=this.doc=parent.ownerDocument,el=this.element=doc.createElement('div');
    el.className='orbfin-editor orbfin-ui';el.tabIndex=0;el.setAttribute('role','group');
    el.innerHTML='<div class="orbfin-bar"></div><div class="orbfin-stage"></div><p class="orbfin-trouble" hidden></p>';
    [this.bar,this.stage,this.trouble]=el.children;
    parent.append(el);
    this.stops=[];this.listen();this.shade();
    this.ready=this.load(options.source??'');
  }
  on(target,type,run,more){target.addEventListener(type,run,more);this.stops.push(()=>target.removeEventListener(type,run,more))}
  get adapter(){return this.language==='orbfin'?figureAdapter:mermaidAdapter(this.kind)}

  // ---- Pictures ----
  async collect(source) {
    const all=this.options.assets??{};
    await Promise.all(assetNames(source,this.language,this.engine).map(async name=>{
      if(this.pictures.has(name)&&this.pictures.get(name).from===(has(all,name)?all[name]:undefined))return;
      let a=has(all,name)?all[name]:null;
      const from=a??undefined;
      if(!a&&this.pictures.get(name)?.added)return;
      if(!a)try{a=await this.options.resolve?.(name)}catch{}
      if(a)await this.keep(name,a,from);
    }));
  }
  async keep(name,a,from,added=false) {
    let url=a.url;
    if(/^data:/.test(url)&&await blobsWork()){
      const [head,data]=url.split(',');
      url=URL.createObjectURL(new Blob([Uint8Array.from(atob(data),c=>c.charCodeAt(0))],{type:head.match(/:(.*?);/)[1]}));
      this.stops.push(()=>URL.revokeObjectURL(url));
    }
    this.pictures.set(name,{from,url,data:/^data:/.test(a.url)?a.url:null,w:a.w,h:a.h,added,mark:'data:image/png;base64,'+btoa('orbfin-asset-'+String(this.pictures.size).padStart(5,'0'))});
    // The engine only sees a short stand-in, so a redraw stays quick.
    this.assets[name]=this.language==='orbfin'?{...this.pictures.get(name),url:this.pictures.get(name).mark}:{url,w:a.w,h:a.h};
  }
  async importImage(file) {
    try{
      let asset=await imageAsset(file);
      if(this.options.saveImage){
        asset=await lighter(asset);
        const saved=await this.options.saveImage(file,asset);
        if(!saved)return null;
        const name=typeof saved==='string'?saved:saved.name;
        asset=saved.asset??asset;await this.keep(name,asset,undefined,true);return [name,asset];
      }
      const limit=this.options.imageLimit??1600,k=Math.min(1,limit/Math.max(asset.w,asset.h));
      if(k<1){
        const img=new Image(),c=this.doc.createElement('canvas');img.src=asset.url;await img.decode();
        c.width=Math.round(asset.w*k);c.height=Math.round(asset.h*k);
        const g=c.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,c.width,c.height);g.drawImage(img,0,0,c.width,c.height);
        asset={url:c.toDataURL('image/jpeg',.88),w:c.width,h:c.height};
      }
      let i=1;while(has(this.assets,'image'+i)||has(this.options.assets??{},'image'+i))i++;
      await this.keep('image'+i,asset,undefined,true);this.options.onAsset?.('image'+i,asset);
      return ['image'+i,asset];
    }catch(e){this.say(T('This picture could not be read. Use PNG, JPEG or WebP.'),true);return null}
  }
  // A pasted picture goes to the selected part, or into the figure.
  async pasteImage(file) {
    if(this.options.readOnly)return;
    const empty=!this.bodyOf(this.source).trim(),orbfin=this.language==='orbfin';
    if(!empty&&(this.failed||!this.model))return this.say(T('The picture cannot go into this figure now.'),true);
    const target=!orbfin&&this.hit()?.target,below=!empty&&!orbfin&&!target;
    if(below&&!this.options.onInsert)return this.say(T('Select a part of the diagram first, then paste the picture.'),true);
    const got=await this.importImage(file);
    if(!got)return;
    const whole={language:'orbfin',source:pictureFigure(...got)};
    if(below)return this.options.onInsert(whole);
    if(empty)return this.fill(whole);
    return this.act(s=>orbfin?this.adapter.placeImage(s,this.model,...got,null):this.adapter.addImage(s,target,...got));
  }
  async pickImage() {
    if(this.options.pickImage)return this.options.pickImage();
    return new Promise(done=>{
      const f=this.doc.createElement('input');f.type='file';f.accept='image/png,image/jpeg,image/webp';
      f.onchange=()=>done(f.files[0]??null);f.oncancel=()=>done(null);f.click();
    });
  }

  // ---- Drawing ----
  figureSVG(source) {
    let svg=this.engine.render(source,this.assets);
    for(const p of this.pictures.values())svg=svg.replaceAll(p.mark,p.url);
    // The figure lies on the page of the note, without a sheet of its own.
    return /^\s*slide\b.*\sbackground\s*=/m.test(source)?svg:svg.replace('<g fill="#ffffff"><rect','<g fill="none"><rect');
  }
  async paint(source) {
    await this.collect(source);
    if(this.language==='orbfin')return {svg:this.figureSVG(source)};
    return inTurn(()=>this.options.mermaid.render('orbfin-editor-'+(++serialNumber),source));
  }
  load(source) {
    const ticket=++this.ticket;this.source=source;
    if(!this.bodyOf(source).trim())return Promise.resolve(this.offer());
    return this.paint(source).then(drawn=>{if(ticket===this.ticket&&!this.dead)this.put(source,drawn)},e=>{
      if(ticket!==this.ticket||this.dead)return;
      this.failed=true;this.kind??=this.language==='orbfin'?'orbfin':mermaidKind(source);
      this.select(null);this.report([(this.svg?T('The source cannot be read. Showing the figure before the change.'):T('The source cannot be read.'))+'\n'+messageOf(e)]);
      this.header();this.options.onDraw?.(this);
    });
  }
  // A block without a figure offers every kind instead of an error.
  offer() {
    const {stage,doc}=this,make=(tag,cls,host,text='')=>{const e=doc.createElement(tag);e.className=cls;e.textContent=text;host.append(e);return e};
    this.waiting=this.svg=this.view=this.model=this.drawn=this.kind=null;this.failed=false;this.hits=[];this.owners=new Map();this.lines=null;this.selection=null;
    stage.replaceChildren();stage.style.cursor='';
    const box=make('div','orbfin-offer',stage);
    if(this.options.readOnly)make('p','',box,T('This figure is empty.'));
    else{
      make('h3','',box,T('Choose a kind of figure'));make('p','',box,T('It goes into this block, ready to edit with the mouse. You can also right-click here.'));
      for(const g of this.kinds(f=>this.fill(f))){
        if(g.divider)continue;
        const part=make('section','',box);
        if(g.items)make('h4','',part,g.label);
        const row=make('div','',part);
        for(const it of g.items??[g]){
          const b=this.button(row,it.label,face(it)+'<span>'+escapeText(it.label)+'</span>',()=>{menu.peek(null);it.run()});
          b.item=it;b.removeAttribute('title');
          if(it.preview){b.onpointerenter=()=>{clearTimeout(this.hover);this.hover=setTimeout(()=>{if(b.isConnected){menu.doc=doc;menu.night=this.dark;menu.peek(b)}},350)};b.onpointerleave=()=>{clearTimeout(this.hover);menu.peek(null)}}
        }
      }
    }
    this.report([]);this.element.setAttribute('aria-label',this.title());
    this.header();this.show();this.options.onDraw?.(this);
  }
  // The other language needs a host that can rename the code block.
  kinds(onInsert,any=!!this.options.onReplace){return insertItems({...this.options,document:this.doc,onInsert,only:any?undefined:this.language})}
  fill({language,source}) {
    return this.queue=this.queue.then(async()=>{
      if(this.dead||this.options.readOnly||this.bodyOf(this.source).trim())return;
      if(language!==this.language)return this.options.onReplace({language,source},this);
      const before=this.source;let drawn;
      try{drawn=await this.paint(source)}
      catch(e){return this.say(T('Mermaid or Orbfin could not draw that, so nothing was changed.')+' '+messageOf(e).split('\n')[0])}
      if(this.dead||this.source!==before)return;
      this.ticket++;this.put(source,drawn);
      this.commit(source,before);this.select(null);this.focus();
    }).catch(e=>console.error(e));
  }
  put(source,drawn) {
    // Mermaid's output can only be measured while it is visible.
    if(!this.stage.isConnected||!this.stage.getClientRects().length){this.waiting=[source,drawn];return}
    this.waiting=null;this.source=source;this.drawn=drawn;this.failed=false;
    this.kind=this.language==='orbfin'?'orbfin':mermaidKind(source);
    this.stage.innerHTML=drawn.svg;drawn.bindFunctions?.(this.stage);
    this.svg=this.stage.querySelector('svg');
    if(this.language==='orbfin')this.size();
    else this.view=OrbfinMermaid.apply(this.svg,source,{assets:this.assets,icons:this.icons});
    if(this.view&&this.dark)try{readable(this.svg)}catch(e){console.warn(e)}
    this.read();this.after();
  }
  size() {
    const v=this.svg.viewBox.baseVal;
    this.svg.classList.toggle('orbfin-page',this.svg.querySelector(':scope > g[clip-path]')!==null);
    this.svg.removeAttribute('height');this.svg.setAttribute('width','100%');
    this.svg.style.maxWidth=v.width+'px';this.svg.style.height='auto';
    // The same place in the text as in a preview.
    this.svg.style.margin=alignMargin[this.svg.dataset.align??'left'];
  }
  read() {
    const {source}=this;this.lines=null;
    try{
      this.model=this.language==='orbfin'?figure.parse(source,this.engine,this.assets):this.adapter.parse(source);
      this.hits=this.adapter.hits(this.model,this.language==='orbfin'?this.svg:this.view);
    }catch(e){console.error(e);this.model=null;this.hits=[]}
    // From an element of the drawing to what it stands for.
    const map=this.owners=new Map(),set=(el,h)=>{if(el&&!map.has(el))map.set(el,h)};
    for(const h of this.hits){
      if(h.note&&this.view)set(this.svg.querySelector('[data-orbfin-id="'+h.target+'"]'),h);
      else if(h.el)set(h.el,h);
    }
    for(const h of this.hits)if(h.part&&!(h.key.k==='member')){set(h.part.el,h);h.part.labels.forEach(l=>set(l,h))}
    if(this.language==='orbfin')this.tone();
  }
  after() {
    const problems=this.language==='mermaid'?this.view.problems:[];
    this.report(problems.map(p=>(p.line?T('Line {n}: ',p.line):'')+(p.code==='missing-target'?T('No part {n} in this figure.',p.target):p.code==='missing-asset'?T('A picture is missing.'):p.message)));
    if(this.selection&&!this.hit())this.selection=null;
    this.element.setAttribute('aria-label',this.title());
    this.header();this.show();this.options.onDraw?.(this);
  }
  title(){return !this.model&&!this.failed?T('New figure'):this.language==='orbfin'?T(this.model?.photo?'Annotated picture':'Figure'):titleOf(this.model?.yaml?'yaml':this.kind)}
  report(messages){this.trouble.hidden=!messages.length;this.trouble.textContent=messages.join('\n')}
  // Lines and words without a filled shape behind them follow a dark page.
  tone() {
    if(!this.dark)return;
    const M=this.model,photo=M?.photo&&M.bounds[M.photo],set=(e,a)=>{const c=e.getAttribute(a);if(/^#[0-9a-f]{6}$/i.test(c??''))e.style[a]=lighten(c)};
    for(const g of this.svg.querySelectorAll('[data-node]')){
      const b=M?.bounds[g.getAttribute('data-node')];
      if(!b||M.items.get(g.getAttribute('data-node'))?.note||photo&&Math.abs(b[0]-photo[0])<photo[2]/2&&Math.abs(b[1]-photo[1])<photo[3]/2)continue;
      const body=[...g.children].find(e=>e.tagName==='g'&&e.hasAttribute('stroke')),bare=!body||body.getAttribute('fill')==='none'||!body.children.length;
      if(body)set(body,'stroke');
      if(bare)g.querySelectorAll('text').forEach(t=>set(t,'fill'));
    }
    for(const e of this.svg.querySelectorAll('[data-edge] *')){
      if(e.getAttribute('stroke')==='white')e.style.stroke='var(--orbfin-paper)';
      else if(e.getAttribute('fill')==='white')e.style.fill='var(--orbfin-paper)';
      else if(!photo){set(e,'stroke');set(e,'fill')}
    }
  }
  shade() {
    const now=this.options.theme==='dark'||this.options.theme!=='light'&&isDark(this.element.parentElement??this.element);
    if(now===this.dark)return;
    this.dark=now;this.element.toggleAttribute('data-dark',now);
    if(this.svg&&this.source)this.load(this.source);
  }
  // Tell the editor that the page has changed its colors or its Mermaid theme.
  refresh(){this.dark=undefined;this.shade();return this.load(this.source)}
  setReadOnly(on){this.options.readOnly=on;if(!this.svg&&!this.failed&&!this.bodyOf(this.source).trim())this.offer();this.unaim();this.endRename?.(true);this.header();this.show()}
  setSource(source) {
    if(source===this.source)return Promise.resolve();
    this.endRename?.(false);
    return this.load(source);
  }

  // ---- Changes ----
  bodyOf(source){return this.language==='mermaid'?OrbfinMermaid.strip(source).trim():source}
  act(change) {
    return this.queue=this.queue.then(async()=>{
      if(this.dead||this.failed||this.options.readOnly||!this.model)return;
      const before=this.source;let r;
      try{r=change(before)}catch(e){console.error(e)}
      if(!r)return this.say(T('That cannot be done here.'));
      if(r.source==null)return r.say&&this.say(r.say);
      let source=r.source.replace(/\s+$/,'')+before.match(/\s*$/)[0];
      if(source===before){if(r.select)this.select(r.select);if(r.say)this.say(r.say);return}
      if(this.language==='orbfin')source=figure.room(source,this.model);
      const same=this.language==='mermaid'&&this.bodyOf(source)===this.bodyOf(before);let drawn=this.drawn;
      try{if(same)await this.collect(source);else drawn=await this.paint(source)}
      catch(e){return this.say(this.adapter.ascii&&r.renamed?T('Mermaid may not allow this name in this kind of diagram. Try letters and digits.'):T('Mermaid or Orbfin could not draw that, so nothing was changed.')+' '+messageOf(e).split('\n')[0])}
      if(this.dead||this.source!==before)return;
      this.ticket++;
      const moved=!same&&this.language==='mermaid'&&this.view?.movable&&this.model.notes_.parts.some(q=>q.move)&&this.adapter.spots(this.view);
      if(same){this.source=source;this.view.update(source);this.read()}
      else{
        this.put(source,drawn);
        if(moved&&this.view.scene.nodes.length){
          const pinned=this.adapter.pin(source,this.view,moved,r.renamed);
          if(pinned!==source){source=pinned;this.source=source;this.view.update(source);this.read()}
        }
      }
      let next=r.select??null,{edit}=r;
      if(r.find){
        const old=before.split('\n'),fresh=this.hits.filter(h=>h.key.text===r.find);
        next=(fresh.find(h=>source.split('\n')[h.line]!==old[h.line])??fresh.at(-1))?.key??null;edit=!!next;
        // Some kinds show only the name of a new part.

        next??=this.hits.find(h=>h.target===r.target&&r.target)?.key??null;
      }else if(next?.k==='line'&&!this.hits.some(h=>sameKey(h.key,next)))next=this.hits.find(h=>h.key.text===next.text)?.key??null;
      this.selection=next;active=this;
      this.commit(source,before);this.after();
      if(r.say)this.say(r.say);
      if(this.doc.activeElement===this.doc.body)this.focus();
      if(edit&&this.hit())this.rename();
    }).catch(e=>console.error(e));
  }
  commit(source,before) {
    this.past.push(before);this.future.length=0;
    if(this.past.length>200)this.past.shift();
    this.options.onChange?.(source,this);
  }
  step(from,to) {
    if(!from.length)return Promise.resolve();
    to.push(this.source);
    const source=from.pop();
    return this.load(source).then(()=>this.options.onChange?.(source,this));
  }
  undo(){return this.options.onUndo?Promise.resolve(this.options.onUndo()):this.queue=this.queue.then(()=>this.step(this.past,this.future))}
  redo(){return this.options.onRedo?Promise.resolve(this.options.onRedo()):this.queue=this.queue.then(()=>this.step(this.future,this.past))}
  // problem: something that the person asked for did not happen.
  say(text,problem=false){(this.options.onMessage??(t=>toast(this.doc,t)))(text,problem)}
  // Run a menu item, whatever form it has.
  async run(item,at) {
    if(item.rename)return this.rename();
    if(item.go)return item.go(this);
    if(item.pick){
      const file=await this.pickImage(),got=file&&await this.importImage(file);
      return got&&this.act(s=>item.pick(...got)(s,at));
    }
    return this.act(s=>item.run(s,at));
  }
  menuItems(items,at) {
    return items.map(t=>t.divider?t:{...t,...(t.items?{items:this.menuItems(t.items,at)}:{run:()=>this.run(t,at)})});
  }

  // ---- Selection ----
  hit(key=this.selection){return key?this.hits.find(h=>sameKey(h.key,key)):undefined}
  select(key) {
    if(active&&active!==this){const other=active;active=null;other.unaim();other.selection=null;other.endRename?.(true);other.show()}
    if(!sameKey(key,this.selection))this.endRename?.(true);
    active=this;this.selection=key??null;this.show();
    this.options.onSelect?.(this.hit()??null,this);
  }
  // Select by the name used in annotations, such as judge or a->b.
  selectTarget(target){const h=this.hits.find(h=>h.target===target);if(h)this.select(h.key);return !!h}
  // Resolves when every change so far has been drawn.
  idle(){return this.ready.then(()=>this.queue).then(()=>{})}
  blur(){if(active===this){this.unaim();this.endRename?.(true);this.selection=null;active=null;this.show();this.options.onSelect?.(null,this)}}
  focus(){this.element.focus({preventScroll:true})}
  scale(){return this.svg.getScreenCTM()}
  local(e){const p=new DOMPoint(e.clientX,e.clientY).matrixTransform(this.scale().inverse());return [p.x,p.y]}
  // Points along every connector, to select it from a small distance.
  wires() {
    return this.lines??=this.hits.filter(h=>h.path||h.part?.type==='edge').map(h=>{
      const path=h.path??h.part.path,m=this.scale().inverse().multiply(path.getScreenCTM()),n=path.getTotalLength(),points=[];
      for(let l=0;l<=n;l+=5){const p=path.getPointAtLength(l).matrixTransform(m);points.push([p.x,p.y])}
      return {h,points};
    });
  }
  at(e,test=()=>true) {
    if(!this.svg)return null;
    let low=null;
    const under=h=>h.back||h.part?.type==='group'&&!h.el;
    for(const el of this.doc.elementsFromPoint(e.clientX,e.clientY)){
      if(el===this.svg||!this.svg.contains(el))continue;
      for(let q=el;q&&q!==this.svg;q=q.parentNode){
        const h=this.owners.get(q);
        if(!h||!test(h))continue;
        if(under(h))low??=h;else return h;
        break;
      }
    }
    const [x,y]=this.local(e),reach=9/this.scale().a;let best=null;
    for(const {h,points} of this.wires())if(test(h))for(const p of points){const d=Math.hypot(p[0]-x,p[1]-y);if(d<reach&&(!best||d<best.d))best={d,h}}
    return best?.h??low;
  }
  // The box of a hit in the units of the drawing.
  boxOf(h) {
    if(h.box)return {x:h.box[0],y:h.box[1],w:h.box[2],h:h.box[3]};
    if(h.note)return this.view.boxes.get(h.target);
    if(h.part&&h.part.type!=='edge'&&(!h.el||h.key.k==='line'&&h.node))return h.part.now??this.view.boxOf(h.part);
    const els=h.part?.type==='edge'?[h.part.path,...h.part.labels]:h.path?[h.path,h.caption]:[h.el],m=this.scale(),r=els.filter(Boolean).map(e=>e.getBoundingClientRect());
    const l=Math.min(...r.map(q=>q.left)),t=Math.min(...r.map(q=>q.top)),w=Math.max(...r.map(q=>q.right))-l,d=Math.max(...r.map(q=>q.bottom))-t;
    return {x:(l+w/2-m.e)/m.a,y:(t+d/2-m.f)/m.d,w:w/m.a,h:d/m.d};
  }
  px(b){const m=this.scale(),o=this.element.getBoundingClientRect(),k=[this.element.clientLeft,this.element.clientTop];return {x:m.e+b.x*m.a-o.left-k[0],y:m.f+b.y*m.d-o.top-k[1],w:b.w*m.a,h:b.h*m.d}}
  along(h,t) {
    const p=h.path??h.part?.path;
    if(!p)return null;
    const q=p.getPointAtLength(p.getTotalLength()*t).matrixTransform(p.getScreenCTM()),o=this.element.getBoundingClientRect();
    return [q.x-o.left-this.element.clientLeft,q.y-o.top-this.element.clientTop];
  }
  percentIn(h,[x,y]){const b=this.boxOf(h);return [(x-b.x)/b.w*100+50,(y-b.y)/b.h*100+50]}
  // Ask for a part by pressing it.
  aim(text,done){this.wanted=done;this.element.classList.add('orbfin-aim');this.say(text);this.focus()}
  unaim(){if(this.wanted){this.wanted=null;this.element.classList.remove('orbfin-aim')}}

  // ---- Controls around the figure and the selection ----
  button(host,label,face_,run,cls='') {
    const b=this.doc.createElement('button');
    b.type='button';b.className=cls;b.innerHTML=face_;b.title=label;b.setAttribute('aria-label',label);
    if(run)b.onclick=run;
    host.append(b);return b;
  }
  header() {
    const {bar,options}=this;bar.replaceChildren();
    const name=this.doc.createElement('b');name.innerHTML=glyph(this.language==='orbfin'||!this.kind?this.model?.photo?'photo':'shapes':this.model?.yaml?'yaml':this.kind)+escapeText(this.title());bar.append(name);
    bar.hidden=!!options.readOnly;
    if(options.readOnly)return;
    if(this.model&&!this.failed)for(const a of this.adapter.adds(this.model,this.source,this)){
      const b=this.button(bar,a.label,(a.plain?'':'+ ')+escapeText(a.label),()=>a.items?this.menuAt(a.items,b):this.run(a),a.plain?'orbfin-plain':'orbfin-add');
    }
    const code=this.button(bar,T('Source'),glyph('code')+escapeText(T('Source')),()=>this.toggleSource());
    code.setAttribute('aria-pressed',String(!!(options.sourceShown?.()??this.code)));
    const files=this.exportItems();
    if(files.length){const b=this.button(bar,T('Save as a picture'),glyph('save'),()=>this.menuAt(files,b))}
    if(options.onRemove)this.button(bar,T('Delete figure'),glyph('delete'),()=>options.onRemove(this));
  }
  menuAt(items,b){const r=b.getBoundingClientRect();menu.open(this.doc,this.menuItems(items),r.left,r.bottom+4,{back:()=>b.isConnected&&b.focus(),dark:this.dark})}
  // Without a place of its own in the host, the source opens below the figure.
  toggleSource() {
    if(this.options.onToggleSource){this.options.onToggleSource(this);return this.header()}
    if(this.code){this.code.remove();this.code=null;return this.header()}
    const t=this.code=this.doc.createElement('textarea');let timer=0;
    t.className='orbfin-source';t.value=this.source;t.spellcheck=false;t.setAttribute('aria-label',T('Source'));t.rows=Math.min(24,this.source.split('\n').length+1);
    t.oninput=()=>{clearTimeout(timer);timer=setTimeout(()=>{const old=this.source;if(t.value!==old)this.load(t.value).then(()=>this.commit(t.value,old))},350)};
    this.element.append(t);this.header();t.focus();
  }
  clear(){for(const e of this.extras)e.remove();this.extras=[];this.box=null}
  extra(tag,cls,html=''){const e=this.doc.createElement(tag);e.className=cls;e.innerHTML=html;this.element.append(e);this.extras.push(e);return e}
  show(sub) {
    if(this.code&&this.code!==this.doc.activeElement&&this.code.value!==this.source)this.code.value=this.source;
    this.clear();
    const h=active===this&&!this.failed?this.hit():null,A=this.model&&this.adapter;
    this.element.classList.toggle('orbfin-active',active===this);
    if(!h||this.options.readOnly)return;
    this.box=this.extra('div','orbfin-box');
    const add=(cls,label,html)=>{const b=this.extra('button',cls,html);b.type='button';b.title=label;b.setAttribute('aria-label',label);return b};
    this.pluses=A.handles(this.model,h.key,h).map(d=>{const b=add('orbfin-plus',d.label,d.arrow?'↓':'+');b.place=d;this.pull(b,d);return b});
    this.ends=A.reconnect&&(h.path||h.part?.type==='edge')&&h.key.i!==undefined?['a','b'].map(end=>{const b=add('orbfin-end',T('Pull this end to another part.'),'');this.pullEnd(b,end);b.end=end;return b}):[];
    const Z=this.sizer=A.sizer?.(this.model,h.key,this.view)??null;
    this.sizes=!Z?[]:(Z.ends?[[-1,0],[1,0]]:[[-1,-1],[1,-1],[1,1],[-1,1],...(Z.corners?[]:[[0,-1],[1,0],[0,1],[-1,0]])]).map(([x,y])=>{
      const b=add(Z.ends?'orbfin-size orbfin-tip-end':'orbfin-size',T(Z.ends?'Pull to move this end. Shift turns in steps of 15°.':'Pull to change the size.'),''),angle=((Math.atan2(y,x)*180/Math.PI+(Z.angle??0))%180+180)%180;
      b.grip=[x,y];b.style.cursor=Z.ends?'crosshair':['ew-resize','nwse-resize','ns-resize','nesw-resize'][Math.round(angle/45)%4];this.stretch(b);return b;
    });
    this.turn=Z?.turn?add('orbfin-turn',T('Pull to rotate. Shift turns in steps of 15°.'),glyph('rotate')):null;
    if(this.turn)this.spin(this.turn);
    const tools=sub?sub.items:A.tools(this.model,h.key,this.source,this),tb=this.tools=this.extra('div','orbfin-tools');
    tb.setAttribute('role','toolbar');
    if(sub)this.button(tb,T('Back'),'‹',()=>this.show(),'orbfin-square');
    for(const t of tools){
      if(t.divider||t.menu)continue;
      const square=t.swatch||t.art,b=this.button(tb,t.label,face(t)+(square?'':escapeText(t.label)),()=>t.items?this.show(t):this.run(t),square?'orbfin-square':t.remove?'orbfin-remove':'');
      b.disabled=!!t.disabled;
      if(t.on!==undefined)b.setAttribute('aria-pressed',String(!!t.on));
    }
    tb.hidden=!tools.length;
    this.place();
  }
  place() {
    const h=active===this&&this.hit();
    if(!h||!this.box?.isConnected)return;
    const set=(e,x,y)=>{e.style.left=x+'px';e.style.top=y+'px'},Z=this.sizer,b=this.px(Z?.box??this.boxOf(h)),angle=Z?.angle??h.turn??0,edge=!!(h.path||h.part?.type==='edge');
    const c=Math.cos(angle*Math.PI/180),s=Math.sin(angle*Math.PI/180),at=(x,y)=>[b.x+x*c-y*s,b.y+x*s+y*c],pad=4;
    Object.assign(this.box.style,{left:b.x-b.w/2-pad+'px',top:b.y-b.h/2-pad+'px',width:b.w+2*pad+'px',height:b.h+2*pad+'px',transform:angle?'rotate('+angle+'deg)':''});
    for(const q of this.pluses){
      const side=directions[q.place.at],m=side?null:this.along(h,.5),p=side?at(side[0]*(b.w/2+24),side[1]*(b.h/2+24)):[m[0],m[1]+(q.place.at==='below'?22:0)];set(q,...p);
    }
    for(const q of this.ends)set(q,...this.along(h,q.end==='a'?0:1));
    for(const q of this.sizes)set(q,...at(q.grip[0]*(b.w/2+pad),q.grip[1]*(b.h/2+pad)));
    if(this.turn)set(this.turn,...at(b.w/2+24,-b.h/2-24));
    // The toolbar goes above the selection, or below when there is no room.
    const reach=(Math.abs(b.w*s)+Math.abs(b.h*c))/2,o=this.element.getBoundingClientRect(),w=this.tools.offsetWidth,H=this.tools.offsetHeight;
    const wide=this.pluses.some(q=>directions[q.place.at])||this.turn,below=this.pluses.length||wide,top=this.visibleTop();
    let y=b.y-reach-H-(wide?46:14);
    if(o.top+y<top)y=b.y+reach+(below?46:16);
    if(o.top+y+H>this.doc.defaultView.innerHeight-4)y=Math.max(top-o.top+4,b.y-reach+6);
    set(this.tools,Math.max(4,Math.min(o.width-w-6,b.x-w/2)),y);
    if(this.input){
      const l=h.el??h.caption??h.part?.labels[0],r=l&&h.key.k!=='part'&&this.language==='mermaid'?l.getBoundingClientRect():null,m=edge&&!r?this.along(h,.5):null;
      const q=r?.width?{x:r.left+r.width/2-o.left,y:r.top+r.height/2-o.top,w:r.width}:m?{x:m[0],y:m[1],w:120}:b,W=Math.min(o.width-12,Math.max(180,q.w+44));
      this.input.style.width=W+'px';set(this.input,Math.max(6,Math.min(o.width-W-6,q.x-W/2)),q.y-this.input.offsetHeight/2);
    }
  }
  visibleTop() {
    for(let e=this.element.parentElement;e;e=e.parentElement){const o=this.doc.defaultView.getComputedStyle(e).overflowY;if(/auto|scroll|hidden/.test(o)&&e!==this.doc.body&&e!==this.doc.documentElement)return Math.max(0,e.getBoundingClientRect().top)}
    return 0;
  }
  // Type over the figure. An input method may use Enter while it composes.
  rename() {
    const key=this.selection;
    if(!this.hit()||!this.adapter.tools(this.model,key,this.source,this).some(t=>t.rename))return;
    this.endRename?.(true);this.show();
    const old=this.adapter.name(this.model,key)??'',t=this.input=this.extra('textarea','orbfin-rename');let done=false;
    t.rows=old.split('\n').length;t.value=old;t.setAttribute('aria-label',T('Text'));this.tools.hidden=true;this.place();
    t.focus({preventScroll:true});t.select();
    const end=this.endRename=keep=>{
      if(done)return;
      done=true;this.endRename=null;this.input=null;
      const text=t.value;t.remove();
      if(keep&&text!==old)this.act(s=>({renamed:{},select:key,...this.adapter.rename(s,key,text,this.model)}));
      else if(active===this)this.show();
    };
    t.onblur=()=>end(true);
    t.oninput=()=>{t.rows=t.value.split('\n').length;this.place()};
    t.onkeydown=e=>{
      e.stopPropagation();
      if(e.isComposing||e.keyCode===229)return;
      if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();end(true);this.focus()}
      if(e.key==='Escape'){e.preventDefault();end(false);this.focus()}
    };
  }

  // ---- Dragging ----
  // next(dx, dy, event) returns the source for a pointer position. Until the
  // release, only the drawing changes.
  drag(e,next,{done,start}={}) {
    const x0=e.clientX,y0=e.clientY,base=this.source,m=this.scale(),win=this.doc.defaultView;let on=false,source=base,frame=0,last=e;
    const page=this.svg.getAttribute('viewBox'),limit=this.svg.style.maxWidth;
    const step=()=>{
      frame=0;
      if(!on)return;
      this.guide([]);
      const r=next((last.clientX-x0)/m.a,(last.clientY-y0)/m.d,last);
      if(r!=null){source=r;this.live(r,page,limit)}
    };
    const move=v=>{
      if(v.pointerId!==e.pointerId)return;
      if(!on){
        if(Math.hypot(v.clientX-x0,v.clientY-y0)<5)return;
        on=true;start?.();
        // Not before: a captured press would take its click and double click along.
        try{this.element.setPointerCapture(e.pointerId)}catch{}
        if(this.tools)this.tools.hidden=true;this.element.classList.add('orbfin-dragging');
      }
      last=v;frame||=win.requestAnimationFrame(step);
    };
    const finish=(cancel=false)=>{
      win.removeEventListener('pointermove',move);win.removeEventListener('pointerup',up);win.removeEventListener('pointercancel',up);win.removeEventListener('keydown',escape,true);
      try{this.element.releasePointerCapture(e.pointerId)}catch{}
      if(!on)return;
      if(frame){win.cancelAnimationFrame(frame);if(!cancel)step()}
      on=false;this.guide([]);this.tip();this.element.classList.remove('orbfin-dragging');this.dragged=Date.now();
      const key=this.selection;
      // Back to the state before the drag. act() then applies the result once.
      this.source=base;
      if(this.view){this.view.update(base);this.read()}else this.put(base,this.drawn);
      this.show();
      if(!cancel&&source!==base)this.act(()=>({source,select:key,say:done?.()}));
    };
    const up=v=>{if(v.pointerId===e.pointerId)finish(v.type==='pointercancel')};
    const escape=v=>{if(v.key==='Escape'&&on){v.preventDefault();v.stopPropagation();finish(true)}};
    win.addEventListener('pointermove',move);win.addEventListener('pointerup',up);win.addEventListener('pointercancel',up);win.addEventListener('keydown',escape,true);
  }
  live(source,page,limit) {
    try{
      if(this.view)this.view.update(source);
      else{this.stage.innerHTML=this.figureSVG(source);this.svg=this.stage.querySelector('svg');this.size();
        // Show what leaves the page. It grows after the release.
        this.svg.querySelector(':scope > g[clip-path]')?.removeAttribute('clip-path');
      }
      // Hold the page still under the pointer.
      this.svg.setAttribute('viewBox',page);this.svg.style.maxWidth=limit;
      this.source=source;this.read();
      this.sizer=this.sizer&&this.adapter.sizer(this.model,this.selection,this.view);
      this.place();
    }catch(e){console.warn(e)}
  }
  // Line up with the centers of other parts. Alt turns this off.
  snap(x,y,boxes,e) {
    if(e.altKey)return [x,y];
    const reach=6/this.scale().a,found=[];
    for(const k of ['x','y']){
      let best=null,d=reach;
      for(const b of boxes){const q=Math.abs(b[k]-(k==='x'?x:y));if(q<d){d=q;best=b}}
      if(best){if(k==='x')x=best.x;else y=best.y;found.push([k,best])}
    }
    this.guide(found.map(([k,b])=>k==='x'?[x,Math.min(y,b.y)-40,x,Math.max(y,b.y)+40]:[Math.min(x,b.x)-40,y,Math.max(x,b.x)+40,y]));
    return [x,y];
  }
  guide(list) {
    for(const e of this.guides??[])e.remove();
    this.guides=list.map(([x,y,X,Y])=>{
      const e=this.doc.createElement('div'),a=this.px({x,y,w:X-x,h:Y-y});e.className='orbfin-guide';
      Object.assign(e.style,{left:a.x+'px',top:a.y+'px',width:Math.max(1,a.w)+'px',height:Math.max(1,a.h)+'px'});
      this.element.append(e);return e;
    });
  }
  tip(text,e) {
    this.tipBox?.remove();this.tipBox=null;
    if(!text)return;
    const o=this.element.getBoundingClientRect(),t=this.tipBox=this.doc.createElement('div');
    t.className='orbfin-tip';t.textContent=text;t.style.left=e.clientX-o.left+16+'px';t.style.top=e.clientY-o.top+16+'px';this.element.append(t);
  }
  // The corner or side opposite to the one held stays where it is.
  stretch(b) {
    b.onpointerdown=e=>{
      if(e.button)return;
      e.preventDefault();e.stopPropagation();
      const Z=this.sizer,{x,y,w,h}=Z.box,[u,v]=b.grip,a=(Z.angle??0)*Math.PI/180,c=Math.cos(a),s=Math.sin(a),base=this.source;
      if(Z.ends)return this.drag(e,(dx,dy,ev)=>{
        // The other end stays. Near an upright, level or diagonal line, snap.
        const ox=x-u*w/2*c,oy=y-u*w/2*s;let X=x+u*w/2*c+dx-ox,Y=y+u*w/2*s+dy-oy,t=Math.atan2(Y,X)*180/Math.PI;
        const step=ev.shiftKey?15:45,q=Math.round(t/step)*step,L=Math.max(8,Math.hypot(X,Y));
        if(ev.shiftKey||!ev.altKey&&Math.abs(t-q)<3)t=q;
        X=L*Math.cos(t*Math.PI/180);Y=L*Math.sin(t*Math.PI/180);
        const turn=((t+(u<0?180:0)+180)%360+360)%360-180;
        this.tip(Math.round(L)+' / '+Math.round(turn)+'°',ev);
        return Z.apply(base,ox+X/2,oy+Y/2,L,turn);
      });
      this.drag(e,(dx,dy,ev)=>{
        const px=dx*c+dy*s,py=-dx*s+dy*c;let W=Math.max(12,w+u*px),H=Math.max(12,h+v*py);
        if(u&&v&&(Z.keep||ev.shiftKey)){const k=Math.max(12/Math.min(w,h),((w+u*px)*w+(h+v*py)*h)/(w*w+h*h));W=w*k;H=h*k}
        const ox=u*(W-w)/2,oy=v*(H-h)/2;
        this.tip(Math.round(W)+' × '+Math.round(H),ev);
        return Z.apply(base,x+ox*c-oy*s,y+ox*s+oy*c,W,H,b.grip);
      });
    };
  }
  spin(b) {
    b.onclick=()=>{if(Date.now()-(this.dragged??0)>250)this.show(this.adapter.tools(this.model,this.selection,this.source,this).find(t=>t.icon==='rotate'))};
    b.onpointerdown=e=>{
      if(e.button)return;
      e.preventDefault();e.stopPropagation();
      const Z=this.sizer,m=this.scale(),x=m.e+Z.box.x*m.a,y=m.f+Z.box.y*m.d,from=Math.atan2(e.clientY-y,e.clientX-x),base=this.source;
      this.drag(e,(dx,dy,ev)=>{
        let a=Z.angle+(Math.atan2(ev.clientY-y,ev.clientX-x)-from)*180/Math.PI;
        const step=ev.shiftKey?15:45,q=Math.round(a/step)*step;
        if(ev.shiftKey||!ev.altKey&&Math.abs(a-q)<3)a=q;
        a=clampAngle(a);this.tip(a+'°',ev);
        return Z.turn(base,a);
      });
    };
  }
  // A wire from a button to the part under the pointer.
  wire(b,e,test,done,click) {
    if(e.button)return;
    e.preventDefault();e.stopPropagation();b.setPointerCapture(e.pointerId);
    let wire=null,over=null;
    b.onpointermove=v=>{
      if(!wire){
        if(Math.hypot(v.clientX-e.clientX,v.clientY-e.clientY)<8)return;
        wire=this.extra('div','orbfin-wire','<svg><line/><rect rx="6"/></svg>');this.tools.hidden=true;
      }
      const o=this.element.getBoundingClientRect(),r=b.getBoundingClientRect(),[line,rect]=wire.firstChild.children,set=(el,a)=>{for(const k in a)el.setAttribute(k,a[k])};
      over=this.at(v,test);
      if(over?.key.k==='member')over=this.hits.find(h=>h.key.k==='class'&&h.key.id===over.key.id)??over;
      set(line,{x1:r.x+r.width/2-o.left,y1:r.y+r.height/2-o.top,x2:v.clientX-o.left,y2:v.clientY-o.top});
      const q=over&&this.px(over.part&&over.part.type!=='edge'?over.part.now??this.boxOf(over):this.boxOf(over));
      set(rect,q?{x:q.x-q.w/2-5,y:q.y-q.h/2-5,width:q.w+10,height:q.h+10}:{width:0,height:0});
    };
    b.onpointerup=b.onpointercancel=v=>{
      b.onpointermove=b.onpointerup=b.onpointercancel=null;
      if(!wire)return v.type==='pointerup'&&click?.();
      wire.remove();this.tools.hidden=false;this.dragged=Date.now();
      if(v.type==='pointercancel')return;
      over?done(over):this.say(T('Release over the part to connect.'));
    };
  }
  pull(b,d) {
    b.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();e.stopPropagation();this.act(d.run)}};
    if(!d.connect){b.onclick=e=>{if(e.detail)this.act(d.run)};return}
    b.onpointerdown=e=>{
      const from=this.hit(),{key}=from,M=this.model;
      this.wire(b,e,h=>h!==from&&!h.note&&!h.back&&!(h.key.k==='member'&&h.key.id===key.id)&&!(h.part&&h.part===from.part)&&(this.adapter.joins(h.key,h)||h.key.k==='member'),
        to=>this.act(s=>this.adapter.connect(s,key,to.key,from.target,to.target,M)),()=>this.act(d.run));
    };
  }
  pullEnd(b,end) {
    b.onpointerdown=e=>{
      const {key}=this.hit(),M=this.model;
      this.wire(b,e,h=>!h.note&&!h.back&&(this.adapter.joins(h.key,h)||h.key.k==='member'),to=>this.act(s=>this.adapter.reconnect(s,key.i,end,to.key,M)));
    };
  }
  startMove(e,h) {
    const grab=this.adapter.grab(this.model,h.key,h,this.view),base=this.source;
    if(!grab){
      if(this.view&&!this.view.movable&&h.part&&h.part.type!=='edge')this.hintFixed(e);
      return;
    }
    const inner=new Set(grab.inner?.map(p=>p.target)),boxes=this.hits.filter(q=>q!==h&&!q.back&&!q.path&&q.part?.type!=='edge'&&q.target!==grab.keep&&!inner.has(q.part?.target)&&q.part!==h.part).map(q=>this.boxOf(q));
    this.drag(e,(dx,dy,ev)=>{
      const [x,y]=grab.loose?[grab.box.x+dx,grab.box.y+dy]:this.snap(grab.box.x+dx,grab.box.y+dy,boxes,ev);
      return grab.put(base,x,y);
    });
  }
  hintFixed(e) {
    const win=this.doc.defaultView,stop=()=>{win.removeEventListener('pointermove',move);win.removeEventListener('pointerup',stop)};
    const move=v=>{if(Math.hypot(v.clientX-e.clientX,v.clientY-e.clientY)>14){this.say(T('Positions carry meaning in this kind of diagram, so parts stay in place. Annotations and pictures can move.'));stop()}};
    win.addEventListener('pointermove',move);win.addEventListener('pointerup',stop);
  }
  nudge(dx,dy) {
    const h=this.hit(),grab=h&&this.adapter.grab(this.model,h.key,h,this.view);
    if(!grab||grab.loose)return false;
    this.act(s=>({source:grab.put(s,grab.box.x+dx,grab.box.y+dy),select:h.key}));return true;
  }

  // ---- Events ----
  listen() {
    const {element:el,stage,doc}=this,win=doc.defaultView,own=e=>e.target.closest('.orbfin-bar,.orbfin-tools,.orbfin-plus,.orbfin-size,.orbfin-turn,.orbfin-end,.orbfin-rename,.orbfin-source');
    this.on(stage,'pointerdown',e=>{
      if(e.button||this.failed||!this.model||this.wanted||this.options.readOnly)return;
      const h=this.at(e);
      if(!h)return;
      e.preventDefault();this.focus();
      // A photograph below annotations moves only once it is selected.
      const again=active===this&&sameKey(this.selection,h.key);
      if(!again)this.select(h.key);
      if(!h.back||again)this.startMove(e,this.hit(h.key)??h);
    });
    this.on(stage,'click',e=>{
      if(Date.now()-(this.dragged??0)<250||this.failed)return;
      const usable=h=>!!h.target&&!(this.language==='orbfin'&&h.key.k==='edge'&&!h.target),h=this.at(e,this.wanted?usable:undefined);
      if(this.wanted){
        if(!h)return this.say(T('Press a part. Esc cancels.'));
        const done=this.wanted,p=this.local(e);this.unaim();return done(h,p);
      }
      this.select(h?.key??null);
    });
    this.on(stage,'dblclick',e=>{const h=!this.options.readOnly&&this.at(e);if(h){this.select(h.key);this.rename()}});
    let hover=0;
    this.on(stage,'pointermove',e=>{
      if(hover||e.buttons)return;
      hover=win.requestAnimationFrame(()=>{
        hover=0;
        if(this.dead||!this.model||!this.svg?.isConnected)return;
        const h=this.at(e);
        stage.style.cursor=!h?'':this.options.readOnly?'':(h.back?false:this.adapter.movable(h,this.view??this.model))?'move':'pointer';
      });
    });
    this.on(el,'contextmenu',e=>{
      if(e.target.closest('.orbfin-rename,.orbfin-source')||this.options.readOnly)return;
      e.preventDefault();e.stopPropagation();
      this.focus();
      const drawn=this.model&&!this.failed,h=drawn&&(stage.contains(e.target)||e.target===el||own(e))?this.at(e):null,p=drawn?this.local(e):null;
      menu.open(doc,this.menuItems(this.contextItems(h,p),p),e.clientX,e.clientY,{back:()=>this.focus(),dark:this.dark});
    });
    this.on(el,'keydown',e=>this.key(e,own(e)));
    // The figure holds no text, so the page sends the event to the note around
    // it or to the body. The figure takes the pictures while it is selected.
    this.on(doc,'paste',e=>{
      const at=doc.activeElement;
      if(this.options.readOnly||this.options.pastePictures===false||e.defaultPrevented||!(el.contains(at)||at===doc.body&&active===this)||at.closest?.('input,textarea,select,.orbfin-rename,.orbfin-source'))return;
      const file=pictureIn(e.clipboardData?.files);
      if(!file)return;
      e.preventDefault();e.stopImmediatePropagation();this.pasteImage(file);
    },true);
    // A press elsewhere ends the selection.
    this.on(doc,'pointerdown',e=>{if(active===this&&!el.contains(e.target)&&!e.target.closest?.('.orbfin-menu,.orbfin-menu-shade'))this.blur()},true);
    const watch=new win.ResizeObserver(()=>{if(this.waiting)this.put(...this.waiting);else this.place()});
    watch.observe(stage);this.stops.push(()=>watch.disconnect());
    if((this.options.theme??'auto')==='auto'){
      const look=new win.MutationObserver(()=>this.shade()),media=win.matchMedia('(prefers-color-scheme: dark)');
      for(const n of [doc.documentElement,doc.body])look.observe(n,{attributes:true,attributeFilter:['class','style','data-theme']});
      this.stops.push(()=>look.disconnect());this.on(media,'change',()=>this.shade());
    }
  }
  contextItems(h,p) {
    const A=this.adapter,M=this.model;
    if(!h){
      this.select(null);
      const {onInsert}=this.options,go=items=>items.map(i=>i.divider?i:{...i,...(i.items?{items:go(i.items)}:{go:i.run})});
      const adds=M&&!this.failed?A.adds(M,this.source,this).flatMap(a=>a.items&&this.language==='orbfin'&&!M.photo&&!a.whole?a.items:[a]):!this.failed&&!this.svg?go(this.kinds(f=>this.fill(f))):[];
      const more=onInsert&&this.bodyOf(this.source).trim()?[{label:T('Insert another figure below'),icon:'shapes',items:go(this.kinds(f=>onInsert(f,this),true))}]:[];
      return [...adds,...(adds.length?[{divider:true}]:[]),...more,{label:T('Source'),icon:'code',go:()=>this.toggleSource()},{label:T('Copy source'),icon:'copy',go:async()=>{
        try{await navigator.clipboard.writeText('```'+this.language+'\n'+this.source.replace(/\n$/,'')+'\n```');this.say(T('Copied.'))}catch{this.say(T('Could not copy.'))}
      }},...(this.exportItems().length?[{label:T('Save as a picture'),icon:'save',items:this.exportItems()}]:[]),...(this.options.onRemove?[{label:T('Delete figure'),icon:'delete',remove:true,go:()=>this.options.onRemove(this)}]:[])];
    }
    this.select(h.key);
    const tools=A.tools(M,h.key,this.source,this);
    if(this.language==='orbfin'&&h.back)return [...A.noteKinds(M,h.key.id,p),{divider:true},{label:T('Shape'),icon:'shapes',items:A.shapeItems(M)},...tools.slice(1)];
    if(this.view&&h.note?.type==='image')return [...A.noteKinds(h.target,this.percentIn(h,p),this),{divider:true},...tools.slice(1)];
    return tools;
  }
  key(e,inside) {
    if(e.isComposing||e.target.closest?.('.orbfin-source'))return;
    const mod=e.ctrlKey||e.metaKey,k=e.key.toLowerCase(),stop=()=>{e.preventDefault();e.stopPropagation()};
    if(mod&&(k==='z'||k==='y')){stop();k==='y'||e.shiftKey?this.redo():this.undo();return}
    if(!this.model||this.failed||inside&&!/^(Escape|Delete)$/.test(e.key))return;
    const arrow={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key],h=this.hit();
    if(arrow&&!mod){
      stop();
      const shape=this.language==='orbfin'&&h&&!h.back&&h.key.k==='item';
      if(!this.options.readOnly&&h&&(shape?!e.shiftKey:e.shiftKey||h.note)&&this.nudge(arrow[0]*5,arrow[1]*5))return;
      const i=this.hits.indexOf(h),n=this.hits.length;
      if(n)this.select(this.hits[h?(i+arrow[0]+arrow[1]+n)%n:0].key);
    }else if((e.key==='Delete'||e.key==='Backspace')&&!this.options.readOnly){
      const t=h&&this.adapter.tools(this.model,h.key,this.source,this).find(t=>t.remove);
      if(t){stop();this.run(t);this.focus()}
      else if(!h&&e.target===this.element&&this.options.onRemove){stop();this.options.onRemove(this)}
    }else if(e.key==='Enter'&&h&&e.target===this.element&&!this.options.readOnly){stop();this.rename()}
    else if(e.key==='Escape'){
      if(this.wanted){stop();this.unaim()}
      else if(this.selection){stop();this.select(null)}
      else if(this.options.onLeave){stop();this.blur();this.options.onLeave(this)}
    }
  }
  destroy() {
    if(this.dead)return;
    this.endRename?.(false);this.blur();this.dead=true;clearTimeout(this.hover);menu.close();
    for(const stop of this.stops)stop();
    this.element.remove();
  }
}
// White added until a color reads well on a dark page.
function lighten(hex) {
  const v=[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16));
  for(let k=0;k<.9;k+=.05){const c=v.map(x=>x+(255-x)*k);if(c[0]*.299+c[1]*.587+c[2]*.114>150)return 'rgb('+c.map(Math.round).join(',')+')'}
  return '#eee';
}
// The first picture among pasted or dropped files. Some systems do not name the
// type of a rare picture, and then the end of its name tells.
const pictureIn=list=>[...(list??[])].find(f=>/^image\//.test(f.type)||!f.type&&/\.(heic|heif|avif|tiff?|bmp|gif|svg|png|jpe?g|webp)$/i.test(f.name));
// Hosts read pictures up to 13 MB. A larger one is made smaller.
async function lighter(asset,most=12_000_000) {
  if(asset.url.length*.75<=most)return asset;
  const img=new Image();img.src=asset.url;await img.decode();
  for(let k=Math.min(1,5000/Math.max(asset.w,asset.h));;k*=.8){
    const c=document.createElement('canvas'),g=c.getContext('2d');c.width=Math.max(1,Math.round(asset.w*k));c.height=Math.max(1,Math.round(asset.h*k));
    g.fillStyle='#fff';g.fillRect(0,0,c.width,c.height);g.drawImage(img,0,0,c.width,c.height);
    const url=c.toDataURL('image/jpeg',.92);
    if(url.length*.75<=most)return {url,w:c.width,h:c.height};
  }
}
function toast(doc,text) {
  let t=doc.querySelector('.orbfin-toast');
  if(!t){t=doc.createElement('div');t.className='orbfin-toast';t.setAttribute('role','status');doc.body.append(t)}
  t.textContent=text;t.hidden=false;clearTimeout(toast.timer);toast.timer=setTimeout(()=>{t.hidden=true},Math.max(3200,text.length*90));
}
