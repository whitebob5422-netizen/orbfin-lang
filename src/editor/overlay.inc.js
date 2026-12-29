// What Orbfin adds to every Mermaid diagram: positions, pictures and notes.
// It wraps the adapter of a diagram kind, which only knows Mermaid's syntax.
const canonical=t=>t.replace(/#1$/,'');
// Which targets a source offers. Text on screen may be spaced or punctuated
// differently from the source, so compare the letters only.
function noteTargets(adapter,source,kind) {
  const body=source.split('\n').filter(l=>!isComment(l)).join('\n'),letters=s=>s.replace(/<br\s*\/?>|#quot;|[\s:"]/g,'');
  const text=letters(body),quoted=t=>{try{return text.includes(letters(JSON.parse(t.replace(/#\d+$/,''))))}catch{return true}};
  if(adapter.targets||adapter.items.length<2){
    const M=adapter.parse(source),named=new Set(adapter.targets?.(M)??adapter.items(M).map(q=>q.target).filter(Boolean));
    return t=>named.has(canonical(t))||t[0]==='"'&&quoted(t);
  }
  // Kinds without a full reader: is the name still written somewhere?
  const written=t=>t[0]==='"'?quoted(t):!/^[\p{L}\p{N}_-]+(#\d+)?$/u.test(t)||/^commit(#|$)/.test(t)||wholeWord(t.replace(/#\d+$/,'')).test(body);
  return t=>t.includes('->')&&t[0]!=='"'?t.split('->').every(written):t.split(/(?<=")->(?=")/).every(written);
}
// After an edit of the diagram, keep every line of Orbfin on its target.
function follow(adapter,kind,before,after,renamed={}) {
  const doc=OrbfinMermaid.parse(after);
  if(!doc.parts.length&&!doc.items.length)return {source:after,removed:0};
  const old=noteTargets(adapter,before,kind),now=noteTargets(adapter,after,kind),ids=new Set(doc.items.map(q=>q.id)),wanted=new Set([...doc.parts.map(q=>q.target),...doc.items.map(q=>q.labels??q.shows)]);
  let out=after;
  // Two steps, so that names can be exchanged.
  const moves=Object.entries(renamed).filter(([a,b])=>a!==b&&b&&wanted.has(a));
  moves.forEach(([a],i)=>{out=OrbfinMermaid.rename(out,a,'orbfin_tmp_'+i)});
  moves.forEach(([,b],i)=>{out=OrbfinMermaid.rename(out,'orbfin_tmp_'+i,b)});
  for(const t of wanted){
    if(ids.has(t)||has(renamed,t)||!old(t)||now(t))continue;
    out=OrbfinMermaid.remove(out,t);
  }
  return {source:out,removed:doc.items.length-OrbfinMermaid.parse(out).items.length};
}
const has=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
const round1=v=>Math.round(v*10)/10;
const percent=v=>round1(Math.max(0,Math.min(100,v)))+'%';

function overlay(base,kind) {
  const wrap=run=>(source,at)=>{
    const r=run(source,at);
    if(!r||r.source==null)return r;
    const f=follow(base,kind,source,r.source,r.renamed);
    return {...r,source:f.source,say:[r.say,f.removed&&T('Also removed {n} attached annotations.',f.removed)].filter(Boolean).join(' ')};
  };
  const deep=t=>t.divider?t:{...t,...(t.run?{run:wrap(t.run)}:{}),...(t.items?{items:t.items.map(deep)}:{})};
  const A=Object.create(base);
  return Object.assign(A,{
    language:'mermaid',
    parse:source=>Object.assign(base.parse(source),{notes_:OrbfinMermaid.parse(source)}),
    noteOf:(M,id)=>M.notes_.items.find(n=>n.id===id),
    lineOf:(M,o)=>M.notes_.marks.get(o).line-1,
    // Everything that can be selected, with its place in the drawing.
    hits(M,view) {
      const {nodes,clusters,edges,texts}=view.scene,out=[],plainText=s=>s.replace(/\s+/g,'');
      const named=t=>nodes.find(p=>p.target===t)??clusters.find(p=>p.target===t)??edges.find(p=>p.target===t)??(t[0]==='"'?view.find(t):null);
      const quoted=el=>{
        const text=plainText(el.textContent),same=texts.filter(t=>t.text===text),i=same.findIndex(t=>t.el===el||t.part?.labels.includes(el));
        return JSON.stringify(el.textContent.replace(/\s+/g,' ').trim())+(i>0?'#'+(i+1):'');
      };
      const taken=new Set();
      for(const q of base.items(M,view)){
        let part=q.part??null,el=q.el??null,target=q.target??null;
        if(q.owner){
          part=nodes.find(p=>p.target===q.owner);
          el=texts.filter(t=>t.el&&part?.el.contains(t.el))[q.row]?.el;
          if(!el)continue;
          target=quoted(el);
        }else if(q.text!==undefined){
          el=texts.filter(t=>t.el&&!taken.has(t.el)&&t.text===plainText(q.text))[0]?.el;
          if(!el)continue;
          taken.add(el);target=quoted(el);
        }else if(el)target=part?.target??quoted(el);
        else{part=named(target);if(!part)continue}
        out.push({key:q.key,line:q.line,target,el,part,node:part?.type==='node'?part:null});
      }
      for(const n of M.notes_.items)if(view.boxes.has(n.id))out.push({key:{k:'note_',id:n.id},line:this.lineOf(M,n),target:n.id,note:n});
      return out;
    },
    name(M,key){return key.k==='note_'?this.noteOf(M,key.id)?.text??'':base.name(M,key)},
    rename(source,key,name) {
      if(key.k==='note_')return {source:name.trim()?OrbfinMermaid.setItem(source,key.id,{text:name}):source,select:key};
      return wrap(s=>({select:key,...base.rename(s,key,name)}))(source);
    },
    joins:(key,hit)=>key.k!=='note_'&&base.joins(key,hit),
    movable:(hit,view)=>hit?.note?hit.note.type!=='frame':!!hit&&view.movable&&!!hit.part&&hit.part.type!=='edge'&&hit.part.target!=null,

    tools(M,key,source,figure) {
      if(key.k==='note_')return this.noteTools(M,key,figure);
      const hit=figure.hit(key),target=hit?.target,own=base.tools(M,key,source,figure).map(deep);
      if(!target)return own;
      const gone=own.at(-1)?.remove?[own.pop()]:[],line=M.notes_.parts.find(q=>q.target===hit.part?.target);
      const box=hit.node&&!hit.el||hit.node&&key.k==='line',put=props=>s=>({source:OrbfinMermaid.setPart(s,hit.part.target,props),select:key});
      const more=[{label:T('Annotate'),icon:'explain',items:this.noteKinds(target,null,figure)}];
      if(key.k!=='member')more.push({label:T('Picture'),icon:'photo',items:[
        {label:T('Put a picture beside it…'),icon:'open',pick:(name,a)=>s=>this.addImage(s,target,name,a)},
        ...(box?[{label:T('Small picture on the corner…'),icon:'badge',pick:name=>put({icon:null,image:name})}]:[]),
        ...(line?.image?[{label:T('Remove the small picture'),icon:'delete',run:put({image:null})}]:[])]});
      if(box)more.push({label:T('Icon'),icon:'icon',grid:true,items:[{label:T('None'),run:put({icon:null})},
        ...Object.entries(figure.icons).map(([name,art])=>({label:name,art,on:line?.icon===name,run:put({image:null,icon:name})}))]});
      if(line?.move)more.push({label:T('Reset position'),icon:'undo',run:put({move:null})});
      if(key.k==='wire'&&hit.line!==null)gone.push({label:T('Delete'),icon:'delete',remove:true,run:wrap(s=>({source:splice(s,hit.line,1)}))});
      return [...own,...more,...gone];
    },
    noteKinds(target,at,figure) {
      return [['note','Note with a leader','explain'],['badge','Number','badge'],['frame','Frame','frame']].map(([type,label,icon])=>({label:T(label),icon,run:s=>this.addNote(s,target,type,at,figure)}));
    },
    addNote(source,target,type,at=null) {
      const {items}=OrbfinMermaid.parse(source),onImage=items.find(q=>q.id===target)?.type==='image';
      const item={type,labels:target,color:'red',...(at?{at:at.map(percent)}:onImage&&type!=='note'?{at:['50%','50%']}:{})};
      if(type==='note')item.text=T('Write a note');
      if(type==='badge')item.text=String(Math.max(0,...items.filter(q=>q.type==='badge').map(q=>+q.text||0))+1);
      if(type==='badge'&&item.at)item.offset=[0,0];
      if(type==='frame'&&!onImage)delete item.at;
      const {source:out,id}=OrbfinMermaid.add(source,item);
      return {source:out,select:{k:'note_',id},edit:type==='note'};
    },
    addImage(source,target,name,asset) {
      const k=Math.min(1,170/asset.w,130/asset.h),{source:out,id}=OrbfinMermaid.add(source,{type:'image',shows:target,src:name,size:[asset.w,asset.h].map(v=>Math.max(8,Math.round(v*k)))});
      return {source:out,select:{k:'note_',id},say:T('Right-click the picture to annotate a point in it.')};
    },
    noteTools(M,key,figure) {
      const n=this.noteOf(M,key.id);
      if(!n)return [];
      const put=props=>s=>({source:OrbfinMermaid.setItem(s,key.id,props),select:key});
      const remove={label:T('Delete'),icon:'delete',remove:true,run:s=>({source:OrbfinMermaid.remove(s,key.id)})};
      const retarget={label:T('Change target'),icon:'right',go:f=>f.aim(T('Press what this annotation is about. Esc cancels.'),hit=>f.act(s=>this.retarget(s,key,hit.target)))};
      const color={label:T('Color'),icon:'color',items:swatches(n.color??(n.type==='image'?'gray':'red'),c=>put({color:c}))};
      if(n.type==='image')return [{label:T('Annotate'),icon:'explain',items:this.noteKinds(n.id,null,figure)},
        {label:T('Replace picture…'),icon:'open',pick:(name,a)=>s=>{
          const w=n.size?.[0]??160;
          return {source:OrbfinMermaid.setItem(s,key.id,{src:name,size:[w,Math.round(w*a.h/a.w)]}),select:key};
        }},color,retarget,remove];
      return [...(n.type==='frame'?[]:[{label:T('Text'),icon:'text',rename:true}]),color,
        ...(n.type==='frame'?[{label:T('Dashed'),icon:'dash',on:!!n.dashed,run:put({dashed:n.dashed?null:true})}]:[]),
        ...(n.offset&&n.type!=='frame'?[{label:T('Reset position'),icon:'undo',run:put({offset:null})}]:[]),retarget,remove];
    },
    retarget(source,key,target) {
      const {items}=OrbfinMermaid.parse(source),n=items.find(q=>q.id===key.id);
      for(let t=target,i=0;t&&i<=items.length;i++){
        if(t===key.id)return {source:null,say:T('An annotation cannot point at itself.')};
        const q=items.find(q=>q.id===t);t=q&&(q.labels??q.shows);
      }
      const image=items.find(q=>q.id===target)?.type==='image';
      return {source:OrbfinMermaid.setItem(source,key.id,{[n.type==='image'?'shows':'labels']:target,at:null,...(n.type==='frame'?{size:image?['30%','30%']:null}:{})}),select:key,say:T('Changed the target.')};
    },
    adds(M,source,figure) {
      const moved=M.notes_.parts.some(q=>q.move);
      return [...base.adds(M,source).map(deep),{label:T('Annotation'),icon:'explain',go:f=>{
        const hit=f.hit();
        if(hit?.target&&!hit.note)return f.act(s=>this.addNote(s,hit.target,'note'));
        f.aim(T('Press the part or line to annotate. Esc cancels.'),(hit,point)=>f.act(s=>this.addNote(s,hit.target,'note',hit.note?.type==='image'?f.percentIn(hit,point):null)));
      }},...(moved?[{label:T('Automatic layout'),icon:'undo',plain:true,run:s=>{
        for(const q of OrbfinMermaid.parse(s).parts)if(q.move)s=OrbfinMermaid.setPart(s,q.target,{move:null});
        return {source:s,say:T('Returned to the automatic layout.')};
      }}]:[])];
    },
    handles(M,key,hit){return key.k==='note_'?[]:base.handles(M,key,hit).map(h=>({...h,run:wrap(h.run)}))},
    connect(source,a,b,from,to){return a.k==='note_'?this.retarget(source,a,to):wrap(s=>base.connect(s,a,b,from,to))(source)},
    reconnect:base.reconnect&&function(source,i,end,key){return wrap(s=>base.reconnect(s,i,end,key))(source)},

    // The box that the size handles change. apply takes its new center and size.
    sizer(M,key,view) {
      const n=key.k==='note_'&&this.noteOf(M,key.id);
      if(!n)return null;
      const parent=view.boxes.get(n.labels??n.shows),b=view.boxes.get(n.id);
      if(n.type==='image'){
        const [dx,dy]=view.offsets.get(n.id);
        return {box:b,keep:true,corners:true,apply:(s,x,y,w,h)=>OrbfinMermaid.setItem(s,n.id,{size:[Math.round(w),Math.round(h)],offset:[Math.round(dx+x-b.x),Math.round(dy+y-b.y)]})};
      }
      if(n.type!=='frame'||!parent?.image)return null;
      return {box:b,apply:(s,x,y,w,h)=>OrbfinMermaid.setItem(s,n.id,{size:[percent(w/parent.w*100),percent(h/parent.h*100)],at:this.inside(parent,x,y)})};
    },
    inside:(b,x,y)=>[percent((x-b.x)/b.w*100+50),percent((y-b.y)/b.h*100+50)],
    // Start a drag. Returns the box to snap and a function from its new center
    // to a new source, or null when this cannot move.
    grab(M,key,hit,view) {
      if(hit.note){
        const n=hit.note,b=view.boxes.get(n.id),parent=view.boxes.get(n.labels??n.shows);
        if(n.at&&parent?.image&&(n.type==='frame'||n.type==='badge'))return {box:b,keep:n.id,put:(s,x,y)=>OrbfinMermaid.setItem(s,n.id,{at:this.inside(parent,x-(n.offset?.[0]??0),y-(n.offset?.[1]??0))})};
        // Read once: the drag redraws the view, and an automatic place moves along.
        const from=n.offset??view.offsets.get(n.id);
        return n.type==='frame'||!from?null:{box:b,keep:n.id,put:(s,x,y)=>OrbfinMermaid.setItem(s,n.id,{offset:[Math.round(from[0]+x-b.x),Math.round(from[1]+y-b.y)]})};
      }
      if(!this.movable(hit,view))return null;
      const p=hit.part,b={...p.now};
      return {box:b,keep:p.target,inner:p.inner,put:(s,x,y)=>view.move(p.target,x-b.x,y-b.y,s)};
    },
    // Where parts stand, so that a structural edit does not scatter them.
    spots:view=>new Map(view.scene.nodes.filter(n=>n.target!=null).map(n=>[n.target,{...n.now}])),
    pin(source,view,was,renamed={}) {
      const names=new Map(Object.entries(renamed)),old=new Map([...was].map(([k,v])=>[names.get(k)??k,v]));
      const {nodes,clusters,edges}=view.scene,kept=nodes.filter(n=>old.has(n.target));
      if(!kept.length)return source;
      const median=a=>a.sort((x,y)=>x-y)[a.length>>1],shift=['x','y'].map(k=>median(kept.map(n=>n.base[k]-old.get(n.target)[k])));
      const put=new Map(kept.map(n=>[n,{...n.base,x:old.get(n.target).x+shift[0],y:old.get(n.target).y+shift[1]}])),left=nodes.filter(n=>n.target!=null&&!put.has(n));
      const near=(a,b,air)=>Math.abs(a.x-b.x)<(a.w+b.w)/2+air&&Math.abs(a.y-b.y)<(a.h+b.h)/2+air;
      while(left.length){
        // Place new parts next to a neighbour, in the free spot closest to
        // where Mermaid would have put them.
        const joined=n=>edges.find(e=>e.a===n&&put.has(e.b)||e.b===n&&put.has(e.a)),i=Math.max(0,left.findIndex(joined)),[n]=left.splice(i,1),e=joined(n),o=e&&(e.a===n?e.b:e.a);
        const first=o?{...n.base,x:put.get(o).x+n.base.x-o.base.x,y:put.get(o).y+n.base.y-o.base.y}:{...n.base},air=clusters.some(c=>c.inner?.includes(n))?48:22;
        const free=q=>![...put.values()].some(b=>near(b,q,air));let best=first;
        if(!free(first))search:for(const d of [50,90,140,200,280,380])for(const [u,v] of [[0,1],[0,-1],[1,0],[-1,0],[1,1],[-1,1],[1,-1],[-1,-1]]){
          const q={...first,x:first.x+u*d,y:first.y+v*d};
          if(free(q)){best=q;break search}
        }
        put.set(n,best);
      }
      let out=source;
      for(const c of clusters)if(c.target!=null)out=OrbfinMermaid.setPart(out,c.target,{move:null});
      for(const [n,b] of put){
        const move=[Math.round(b.x-n.base.x),Math.round(b.y-n.base.y)];
        out=OrbfinMermaid.setPart(out,n.target,{move:move.some(v=>Math.abs(v)>1)?move:null});
      }
      return out;
    }
  });
}
const adapters=new Map();
function mermaidAdapter(kind) {
  if(!adapters.has(kind))adapters.set(kind,overlay({flowchart:flow,swimlane:flow,sequence,class:classes,json:dataAdapter}[kind]??lines(kind),kind));
  return adapters.get(kind);
}
