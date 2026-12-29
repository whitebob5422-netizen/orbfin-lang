// What can be done to an Orbfin figure, in the same form as mermaidAdapter.
const figureShapes=[['line','Straight line'],['box','Rectangle'],['circle','Circle'],['ellipse','Ellipse'],['diamond','Diamond'],['triangle','Triangle'],['polygon','Polygon'],['cylinder','Cylinder'],['cloud','Cloud'],['callout','Speech bubble'],['arrow','Block arrow'],['star','Star'],['text','Words']];
const pictureTypes=['image','focus','zoom'],polygonSides=[3,4,5,6,7,8,10,12];
const figureAdapter={
  language:'orbfin',kind:'orbfin',
  hits(M,svg) {
    const out=[],pick=s=>svg.querySelector(s),nth=new Map();
    for(const e of M.edges){
      const pair=e.from+'->'+e.to,k=nth.get(pair)??0;nth.set(pair,k+1);
      const el=svg.querySelectorAll('[data-edge][data-from="'+e.from+'"][data-to="'+e.to+'"]')[k];
      if(el)out.push({key:{k:'edge',i:e.i},line:e.line,target:pair+(k?'#'+(k+1):''),el,path:el.querySelector('path'),caption:el.querySelector('text')});
    }
    for(const id of M.order){
      const x=M.items.get(id),el=pick('[data-node="'+id+'"]'),b=M.bounds[id];
      // A thin line needs a wider area to press.
      if(el&&x.type==='line'){const wide=el.querySelector('line').cloneNode();wide.setAttribute('style','stroke:transparent;stroke-width:18;stroke-dasharray:none;pointer-events:stroke');el.append(wide)}
      if(el&&b)out.push({key:{k:'item',id},line:x.line,target:id,el,box:b,note:x.note?x:null,back:id===M.photo,node:!x.note&&x.type!=='line'&&!pictureTypes.includes(x.type),turn:pictureTypes.includes(x.type)||x.note?0:+figure.get(x,'rotate')||0});
    }
    return out;
  },
  caption(M,key){const d=key.k==='item'&&figure.detail(M,key.id);return d?d.caption??false:null},
  name(M,key){const c=this.caption(M,key);return c?M.items.get(c).text:c===false?'':figure.look(M,key)?.text??''},
  rename(source,key,name,M) {
    const c=this.caption(M,key),empty=!name.trim();
    if(c===null){
      const x=figure.look(M,key);
      if(empty&&(x.type==='text'||x.note))return {source,select:key};
      return {source:figure.put(source,M,key,q=>({...q,text:empty?undefined:name})),select:key};
    }
    if(c)return empty?{...this.remove(source,{k:'item',id:c},M),select:key}:{source:figure.put(source,M,{k:'item',id:c},q=>({...q,text:name})),select:key};
    if(empty)return {source,select:key};
    return {source:this.describe(source,M,figure.detail(M,key.id).zooms[0]??key.id,name),select:key};
  },
  describe(source,M,id,text) {
    const b=M.bounds[id],below=M.slide===null||b[1]+b[3]/2+46<=M.height;
    return figure.append(source,freshId(source,'note')+': note '+JSON.stringify(text)+' labels '+id+' offset='+list([0,(below?1:-1)*Math.round(b[3]/2+19)])+' color='+(figure.hue(M.items.get(id))??'red'));
  },
  // A free place for a new shape. A right-click gives the exact point.
  spot(M,at) {
    if(at)return at;
    const boxes=Object.values(M.bounds),photo=M.area[M.photo];
    let page=photo??[M.width/2,M.height/2,M.width,M.height];
    if(!photo&&M.slide===null){
      if(!boxes.length)return [0,0];
      const r=Math.max(...boxes.map(b=>b[0]+b[2]/2));
      return [r+110,boxes[0][1]];
    }
    let best=null;
    for(const v of [.5,.3,.7,.18,.84])for(const u of [.5,.3,.7,.14,.86]){
      const q=[page[0]+(u-.5)*page[2],page[1]+(v-.5)*page[3]];
      const air=Math.min(400,...Object.entries(M.bounds).filter(([id])=>id!==M.photo).map(([,b])=>Math.hypot(Math.max(0,Math.abs(q[0]-b[0])-b[2]/2-60),Math.max(0,Math.abs(q[1]-b[1])-b[3]/2-35))))-Math.hypot(u-.5,v-.5)*180;
      if(!best||air>best.air)best={air,q};
    }
    return best.q;
  },
  add(source,M,type,at) {
    source=figure.settle(source,M);
    const [x,y]=this.spot(M,at),id=freshId(source,'s');
    const size={line:'200',polygon:'[110,110] sides=6',circle:'90',star:'90',ellipse:'[130,80]',diamond:'[130,90]',triangle:'[110,90]',cylinder:'[100,100]',cloud:'[150,90]',arrow:'[150,50]',callout:'[170,80]'}[type]??'[140,70]';
    const text={box:T('Box'),callout:T('A word'),cylinder:T('Storage'),cloud:T('Cloud'),text:T('Words')}[type];
    const line=id+': '+type+(text?' '+JSON.stringify(text):'')+' at='+list([x,y].map(Math.round))+(type==='text'?' font=20 bold':' size='+size+' color=blue');
    return {source:figure.append(source,line),select:{k:'item',id},edit:!!text};
  },
  addNote(source,M,target,type,at) {
    const id=freshId(source,{note:'note',badge:'num',frame:'mark'}[type]),x=M.items.get(target),b=M.area[target],picture=x&&pictureTypes.includes(x.type);
    let more='';
    if(picture&&(at||type!=='note'||target===M.photo)){
      const p=at??this.spot(M,null),inside=[(p[0]-b[0])/b[2]*100+50,(p[1]-b[1])/b[3]*100+50];
      more=' at='+list(inside.map(percent));
      if(type==='badge')more+=' offset=[0,0]';
      if(type==='note')more+=' offset='+list([p[0]<b[0]+b[2]*.12?150:-150,p[1]-90<b[1]-b[3]/2+24?80:-80]);
      if(type==='frame')more+=' size=[20%,20%]';
    }
    const n=Math.max(0,...[...M.items.values()].filter(q=>/^(badge|circle)$/.test(q.type)&&/^\d+$/.test(q.text??'')).map(q=>+q.text))+1;
    const text={note:' '+JSON.stringify(T('Write a note')),badge:' "'+n+'"'}[type]??'';
    return {source:figure.append(source,id+': '+type+text+' labels '+target+more+' color=red'),select:{k:'item',id},edit:type==='note'};
  },
  addImage(source,M,target,name,a) {
    const k=Math.min(1,170/a.w,130/a.h),id=freshId(source,'img');
    return {source:figure.append(source,id+': image src='+JSON.stringify(name)+' shows '+target+' size='+list([a.w,a.h].map(v=>Math.max(8,Math.round(v*k))))),select:{k:'item',id}};
  },
  // A picture that stands on its own.
  placeImage(source,M,name,a,at) {
    source=figure.settle(source,M);
    const k=Math.min(1,260/a.w,200/a.h),[x,y]=this.spot(M,at),id=freshId(source,'photo');
    return {source:figure.append(source,id+': image src='+JSON.stringify(name)+' at='+list([x,y].map(Math.round))+' size='+list([a.w,a.h].map(v=>Math.max(8,Math.round(v*k))))+' alt='+JSON.stringify(T('Picture'))),select:{k:'item',id}};
  },
  addZoom(source,M,photo,at) {
    source=figure.settle(source,M);
    M=figure.read(source,M);
    const b=M.area[photo],[x,y]=at??this.spot(M,null),w=b[2]*.18,h=Math.min(b[3]*.5,w*.62),k=Math.min(b[2]*.34,260)/w,W=Math.round(w*k),H=Math.round(h*k);
    const f=freshId(source,'focus'),z=freshId(source,'zoom'),side=x<b[0]?1:-1,page=M.slide===null?[b[0]-b[2]/2,b[1]-b[3]/2,b[0]+b[2]/2,b[1]+b[3]/2]:[0,0,M.width,M.height];
    const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v)),o=[clamp(x+side*(w/2+W/2+60),page[0]+W/2+10,page[2]-W/2-10),clamp(y-90,page[1]+H/2+10,page[3]-H/2-60)];
    // The region goes right after its photograph, below everything else on it.
    source=splice(source,M.items.get(photo).last+1,0,f+': focus ref='+photo+' at='+list([(x-b[0])/b[2]*100+50,(y-b[1])/b[3]*100+50].map(percent))+' size='+list([w/b[2]*100,h/b[3]*100].map(percent))+' alt='+JSON.stringify(T('Detail'))+' border=red stroke=3');
    source=figure.append(source,z+': zoom from='+f+' at='+list(o.map(Math.round))+' size='+list([W,H])+' border=red stroke=3',f+' -- '+z+' color=red route=direct',
      freshId(source,'note')+': note '+JSON.stringify(T('Write a note'))+' labels '+z+' offset='+list([0,Math.round(H/2+19)])+' color=red');
    return {source,select:{k:'item',id:z},edit:true};
  },
  next(source,M,id,at) {
    source=figure.settle(source,M);M=figure.read(source,M);
    const b=M.bounds[id],[u,v]=directions[at],w=freshId(source,'s'),x=b[0]+u*(b[2]/2+120),y=b[1]+v*(b[3]/2+85),low=M.slide===null||figure.sized(M)&&!figure.slots(M)?-Infinity:1;
    source=figure.append(source,w+': box '+JSON.stringify(T('Box'))+' at='+list([Math.max(60*low,x),Math.max(30*low,y)].map(Math.round))+' size=[120,60] color=blue',id+' -> '+w);
    return {source,select:{k:'item',id:w},edit:true};
  },
  joins:(key,hit)=>key.k==='item'&&!!hit?.node,
  connect(source,a,b,from,to,M) {
    if(M.items.get(a.id)?.note){
      for(let t=to,i=0;t&&i<=M.order.length;i++){if(t===a.id)return {source:null,say:T('An annotation cannot point at itself.')};t=M.items.get(t)?.note}
      const x=M.items.get(a.id),verb=annotationTypes[x.type],image=M.items.get(to)?.type==='image';
      return {source:figure.put(source,M,a,q=>{
        q=figure.set(figure.set(q,'at',null),verb,to);
        return x.type==='frame'?figure.set(image?figure.set(q,'at','[50%,50%]'):q,'size',image?'[30%,30%]':null):q;
      }),select:a,say:T('Changed the target.')};
    }
    if(a.k!=='item'||b.k!=='item'||a.id===b.id||M.items.get(b.id).note)return null;
    return {source:figure.append(source,a.id+' -> '+b.id),select:{k:'edge',i:M.edges.length}};
  },
  reconnect(source,i,end,key,M) {
    if(key.k!=='item'||M.items.get(key.id).note)return null;
    return {source:figure.put(source,M,{k:'edge',i},e=>({...e,[end==='a'?'from':'to']:key.id})),select:{k:'edge',i}};
  },
  remove(source,key,M) {
    if(key.k==='edge'){const e=M.edges[key.i];return {source:splice(source,e.line,e.last-e.line+1)}}
    const gone=new Set([key.id]);
    for(let size=0;gone.size>size;){
      size=gone.size;
      for(const x of M.items.values()){
        if(gone.has(x.id))continue;
        const refs=[...(x.note?.split(/->|#/)??[]),figure.get(x,'ref'),figure.get(x,'from'),x.parent?.id];
        if(refs.some(r=>gone.has(r))){gone.add(x.id);continue}
        // A bare dot that only served as the tip of a removed leader.
        const own=M.edges.filter(e=>e.from===x.id||e.to===x.id);
        if(own.length&&own.every(e=>gone.has(e.from)||gone.has(e.to))&&(x.type==='focus'||x.type==='circle'&&!x.text&&+figure.get(x,'size')<=16))gone.add(x.id);
      }
      for(const r of M.relations)if(gone.has(r.to)&&pictureTypes.includes(M.items.get(r.to)?.type)&&M.items.has(r.from))gone.add(r.from);
    }
    const cut=new Set(),drop=x=>{for(let i=x.line;i<=(x.end??x.last);i++)cut.add(i)};
    for(const id of gone)drop(M.items.get(id));
    for(const e of M.edges)if(gone.has(e.from)||gone.has(e.to))drop(e);
    for(const r of M.relations)if(gone.has(r.from)||gone.has(r.to))cut.add(r.line);
    return {source:M.lines.filter((_,i)=>!cut.has(i)).join('\n')};
  },

  // ---- Menus ----
  noteKinds(M,target,at) {
    const picture=pictureTypes.includes(M.items.get(target)?.type);
    return [['note','Note with a leader','explain'],['badge','Number','badge'],['frame','Frame','frame'],...(M.items.get(target)?.type==='image'&&!M.items.get(target).note?[['zoom','Magnified detail','zoom']]:[])]
      .map(([type,label,icon])=>({label:T(label),icon,run:(s,p)=>type==='zoom'?this.addZoom(s,M,target,picture?at??p:null):this.addNote(s,M,target,type,picture?at??p:null)}));
  },
  shapeItems(M) {
    return [...figureShapes.map(([type,label])=>({label:T(label),icon:type,run:(s,p)=>this.add(s,M,type,p)})),{divider:true},{label:T('Picture…'),icon:'open',pick:(name,a)=>(s,p)=>this.placeImage(s,M,name,a,p)}];
  },
  // Left, center or right in the text around the figure.
  align(M,select=null) {
    return [{label:T('Align'),icon:'alignleft',plain:true,whole:true,items:[['left','Align left'],['center','Align center'],['right','Align right']].map(([to,label])=>
      ({label:T(label),icon:'align'+to,on:figure.align(M)===to,run:s=>({source:figure.setAlign(s,M,to),select})}))}];
  },
  // Free space around the drawing.
  margin(M,select=null) {
    if(M.slide===null||figure.slots(M))return [];
    const wider=(label,...by)=>({label:T(label),run:s=>({source:figure.frame(s,M,by),select})});
    return [{label:T('Margin'),icon:'frame',plain:true,whole:true,items:[{label:T('Fit to content'),run:s=>({source:figure.fit(s,M),select})},{divider:true},
      wider('Wider',0,0,220,0),wider('Taller',0,0,0,160),wider('Wider on the left',220,0,0,0),wider('Taller at the top',0,160,0,0)]}];
  },
  adds(M) {
    return [...(M.photo?[{label:T('Annotation'),icon:'explain',items:this.noteKinds(M,M.photo)}]:[]),{label:T('Shape'),icon:'shapes',items:this.shapeItems(M)},...this.align(M),...this.margin(M)];
  },
  tools(M,key) {
    const x=figure.look(M,key);
    if(!x)return [];
    const A=this,put=change=>s=>({source:figure.put(s,M,key,change),select:key}),flag=(name,label,icon)=>({label:T(label),icon,on:!!figure.get(x,name),run:put(q=>figure.set(q,name,!figure.get(x,name)))});
    const text={label:T('Text'),icon:'text',rename:true},remove={label:T('Delete'),icon:'delete',remove:true,run:s=>A.remove(s,key,M)};
    const color={label:T('Color'),icon:'color',items:swatches(figure.hue(x)??(x.note?x.type==='image'?'gray':'red':undefined),c=>s=>({source:figure.paint(s,M,key,c),select:key}))};
    if(key.k==='edge')return [text,{label:T('Line'),icon:'dash',items:[['->','Arrow'],['<->','Arrows at both ends'],['--','Line only']].map(([arrow,label])=>({label:T(label),on:x.arrow===arrow,run:put(q=>({...q,arrow}))}))},
      flag('dashed','Dashed','dash'),color,{label:T('Annotate'),icon:'explain',run:s=>A.addNote(s,M,x.from+'->'+x.to,'note')},remove];
    const swap={label:T('Replace picture…'),icon:'open',pick:(name,a)=>s=>{const b=M.bounds[key.id];return {source:figure.put(s,M,key,q=>figure.set(figure.set(q,'src',JSON.stringify(name)),'size',list([b[2],b[2]*a.h/a.w].map(Math.round)))),select:key,say:T('Replaced the picture. Check where the annotations point.')}}};
    if(x.note){
      const target={label:T('Change target'),icon:'right',go:f=>f.aim(T('Press what this annotation is about. Esc cancels.'),hit=>f.act(s=>A.connect(s,key,hit.key,null,hit.target,f.model)))};
      return [...(x.type==='note'||x.type==='badge'?[text]:[]),...(x.type==='image'?[{label:T('Annotate'),icon:'explain',items:this.noteKinds(M,key.id)},swap]:[]),color,...(x.type==='frame'?[flag('dashed','Dashed','dash')]:[]),
        ...(figure.get(x,'offset')&&x.type!=='frame'?[{label:T('Reset position'),icon:'undo',run:put(q=>figure.set(q,'offset',null))}]:[]),target,remove];
    }
    if(x.type==='image')return [{label:T('Annotate here'),icon:'explain',items:this.noteKinds(M,key.id)},swap,
      ...(key.id===M.photo?[...this.align(M,key),...this.margin(M,key)]:[]),remove];
    if(x.type==='focus'||x.type==='zoom'){
      const {region}=figure.detail(M,key.id),r=M.items.get(region),now=figure.get(r,'round')?'round':figure.get(r,'radius')?'soft':'';
      return [text,color,{label:T('Outline'),icon:'box',items:[['','Rectangle'],['soft','Rounded'],['round','Circle']].map(([v,label])=>({label:T(label),on:now===v,run:s=>{
        const b=M.bounds[region],out=figure.put(s,M,{k:'item',id:region},q=>figure.set(figure.set(q,'round',v==='round'),'radius',v==='soft'?Math.max(3,Math.round(Math.min(b[2],b[3])*.18)):null));
        return {source:figure.match(out,M,region),select:key};
      }}))},remove];
    }
    const free=figure.free(M,x),turn=+figure.get(x,'rotate')||0;
    const line=x.type==='line',sides=x.type==='polygon'&&!figure.get(x,'points');
    return [...(x.block||line?[]:[text]),color,{label:T('Annotate'),icon:'explain',items:[...this.noteKinds(M,key.id),{label:T('Picture…'),icon:'open',pick:(name,a)=>s=>A.addImage(s,M,key.id,name,a)}]},
      ...(line?[flag('dashed','Dashed','dash')]:x.type==='text'||x.block?[]:[flag('solid','Fill','fill'),flag('dashed','Dashed','dash'),
        ...(sides?[{label:T('Corners'),icon:'polygon',items:polygonSides.map(n=>({label:String(n),on:(+figure.get(x,'sides')||6)===n,run:put(q=>figure.set(q,'sides',n))}))}]:[]),
        ...(figure.get(x,'points')?[]:[{label:T('Kind of shape'),icon:'diamond',items:figureShapes.filter(([t])=>!['text','line'].includes(t)).map(([type,label])=>({label:T(label),icon:type,on:x.type===type,run:put(q=>figure.set({...q,type},'sides',type==='polygon'?+figure.get(q,'sides')||6:null))}))}])]),
      ...(free?[{label:T('Rotate'),icon:'rotate',menu:true,items:[0,45,90,135,180,-45,-90].map(a=>({label:a+'°',on:turn===a,run:put(q=>figure.set(q,'rotate',a||null))}))},
        {label:T('Duplicate'),icon:'copy',run:s=>{
          const id=freshId(s,key.id.replace(/\d+$/,'')||'s'),out=figure.settle(s,M),b=M.bounds[key.id],q=figure.read(out,M).items.get(key.id);
          return {source:figure.append(out,figure.write({...figure.place(M,q,b[0]+24,b[1]+24),id,comment:''})),select:{k:'item',id}};
        }},
        {label:T('Order'),icon:'layers',menu:true,items:[[1,'Bring forward','up'],[-1,'Send backward','down']].map(([d,label,icon])=>({label:T(label),icon,run:s=>{
          const peers=M.order.filter(id=>!M.items.get(id).parent&&!M.items.get(id).note),o=peers[peers.indexOf(key.id)+d],q=M.items.get(o);
          if(!q||q.type==='image'||['ref','from'].some(k=>figure.get(d<0?x:q,k)===(d<0?o:key.id)))return null;
          const out=figure.reorder(figure.settle(s,M),M,key.id,o);
          return out&&{source:out,select:key};
        }}))}]:[]),remove];
  },
  handles(M,key,hit) {
    if(!this.joins(key,hit)||M.items.get(key.id).block||['text','line'].includes(M.items.get(key.id).type))return [];
    const free=!M.items.get(key.id).parent;
    return ['n','e','s','w'].map(at=>({at,connect:true,label:T(free?'Press to add. Pull to a part to connect.':'Pull to a part to connect.'),run:s=>free?this.next(s,M,key.id,at):{source:s,select:key,say:T('Pull to a part to connect.')}}));
  },

  // ---- Handles for size and angle ----
  sizer(M,key) {
    const x=key.k==='item'&&M.items.get(key.id),b=x&&M.bounds[key.id];
    if(!b)return null;
    const box={x:b[0],y:b[1],w:b[2],h:b[3]},type=x.type;
    if(x.note){
      const p=M.area[x.note];
      if(type==='image'){
        const o=M.placed.find(q=>q.id===x.id)?.offset??[0,0];
        return {box,keep:true,corners:true,apply:(s,cx,cy,w,h)=>figure.put(s,M,key,q=>figure.set(figure.set(q,'size',list([w,h].map(Math.round))),'offset',list([o[0]+cx-b[0],o[1]+cy-b[1]].map(Math.round))))};
      }
      if(type!=='frame'||M.items.get(x.note)?.type!=='image')return null;
      return {box,apply:(s,cx,cy,w,h)=>figure.put(s,M,key,q=>figure.set(figure.set(q,'size',list([w/p[2]*100,h/p[3]*100].map(percent))),'at',list([(cx-p[0])/p[2]*100+50,(cy-p[1])/p[3]*100+50].map(percent))))};
    }
    if(!figure.free(M,x))return null;
    // A line is held at its two ends. They set the length and the angle.
    if(type==='line')return {box,ends:true,angle:+figure.get(x,'rotate')||0,apply:(s,cx,cy,w,angle)=>figure.put(figure.settle(s,M),M,key,q=>
      figure.place(M,figure.set(figure.set(q,'size',+w.toFixed(1)),'rotate',+angle.toFixed(2)||null),cx,cy))};
    const single=!/\[/.test(figure.get(x,'size')??'[')&&['circle','star','ring','burst','pin'].includes(type),picture=pictureTypes.includes(type);
    return {box,turn:picture?null:(s,a)=>figure.put(figure.settle(s,M),M,key,q=>figure.set(q,'rotate',a||null)),angle:picture?0:+figure.get(x,'rotate')||0,
      corners:type==='image'||type==='text'||single,keep:['image','zoom','text'].includes(type)||single,
      apply:(s,cx,cy,w,h,grip)=>{
        s=figure.settle(s,M);
        if(type==='text')return figure.put(s,M,key,q=>figure.place(M,figure.set(figure.set(q,'size',null),'font',Math.max(8,Math.round((+figure.get(x,'font')||18)*w/b[2]))),cx,cy,w));
        let out=figure.put(s,M,key,q=>figure.place(M,figure.set(q,'size',single?Math.round(w):figure.measure(M,q,w,h)),cx,cy));
        if(type==='image')return out;
        if(type==='focus')return figure.match(out,M,key.id);
        if(type!=='zoom')return out;
        // Pulling one side of the enlargement shows more of the photograph.
        const region=figure.get(x,'from'),r=M.bounds[region];
        if(r&&!(grip[0]&&grip[1])){
          const k=grip[0]?b[3]/r[3]:b[2]/r[2];
          out=figure.put(out,M,{k:'item',id:region},q=>figure.set(q,'size',figure.measure(M,q,grip[0]?w/k:r[2],grip[0]?r[3]:h/k)));
        }
        const {caption}=figure.detail(M,key.id),c=caption&&M.items.get(caption),o=c&&M.bounds[caption];
        if(c?.note===x.id&&figure.get(c,'offset')){
          const at=numbers(figure.get(c,'offset'));
          if(Math.abs(at[1])>=b[3]/2)out=figure.put(out,M,{k:'item',id:caption},q=>figure.set(q,'offset',list([at[0],at[1]+Math.sign(at[1])*(h-b[3])/2].map(Math.round))));
        }else if(o){
          const below=o[1]>b[1]?1:-1;
          out=figure.put(out,M,{k:'item',id:caption},q=>figure.place(M,q,o[0]+cx-b[0],o[1]+cy-b[1]+below*(h-b[3])/2));
        }
        return out;
      }};
  },
  movable:(hit,M)=>hit.key.k==='item'&&!(hit.note?.type==='frame'&&M.items.get(hit.note.note)?.type!=='image'),
  grab(M,key,hit) {
    if(!this.movable(hit,M))return null;
    const x=M.items.get(key.id),b=M.bounds[key.id],box={x:b[0],y:b[1],w:b[2],h:b[3]};
    if(x.note||figure.free(M,x))return {box,keep:key.id,put:(s,cx,cy)=>figure.move(s,M,key.id,cx,cy)};
    // Inside an automatic layout, a drag changes the order.
    return {box,keep:key.id,loose:true,put:(s,cx,cy)=>{
      const peers=M.order.filter(id=>id!==key.id&&M.items.get(id).parent===x.parent&&M.bounds[id]);
      const over=peers.find(id=>near(M.bounds[id],[cx,cy,2,2]));
      return over?figure.reorder(s,M,key.id,over):null;
    }};
  }
};
