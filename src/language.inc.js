// Orbfin's public model is a tree. The flat model is a rendering target only.
function createEngine(state){
const {registry,packages}=state;
const blocks=new Set(['table',...layoutTypes, ...registry.keys()]);
const use=plugin=>install(state,plugin);
function pages(deck){return readDeck(deck).resolved}
const hasMaster=s=>typeof s==='string'&&/^[ \t]*master\s+[A-Za-z_]\w*\s*\{/m.test(s.replace(/^\uFEFF/,''));
function readTree(source) {
  if(hasMaster(source)){
    const list=pages(source);
    if(list.length!==1)fail(1,'Use pages() to render a deck one page at a time.');
    source=list[0];
  }
  if(typeof source!=='string'||/^\s*\{/.test(source)){
    const doc=typeof source==='string'?JSON.parse(source):source;
    if(!isObject(doc)||![1,2].includes(doc.version)||!Array.isArray(doc.nodes))fail(1,'Expected an Orbfin JSON document.');
    return {doc:{edges:[],...doc,version:2},marks:new Map()};
  }
  if(source.length>500000)fail(1,'Page exceeds 500,000 characters.');
  const braces=new Map();
  const clean=source.replace(/^\uFEFF/,'').split(/\r\n?|\n/).map((row,i)=>{
    const mask=row.replace(/"(?:\\.|[^"\\])*"|\/\/.*/g,m=>m[0]==='"'?'X'.repeat(m.length):' '.repeat(m.length));
    if(!/[{}]/.test(mask))return row;
    if(/^\s*}\s*$/.test(mask)){braces.set(i+1,'}');return ''}
    if(!/^[^{}]+\{\s*$/.test(mask))fail(i+1,'End a block header with { and close with } on its own line.');
    braces.set(i+1,'{'); const j=mask.indexOf('{');
    return row.slice(0,j)+' '+row.slice(j+1);
  });
  const {doc,marks}=Core.readOrbfin(clean.join('\n'));
  const events=new Map([...marks].map(([n,m])=>[m.line,n]));
  const stack=[];
  doc.nodes=[];doc.version=2;
  for(let line=1;line<=clean.length;line++){
    const b=braces.get(line),node=events.get(line);
    if(b==='}'){
      if(!stack.length)fail(line,'Unexpected }.');
      const top=stack.pop();marks.get(top).end=line;continue;
    }
    if(!node||marks.get(node).bucket!=='nodes'){
      if(b)fail(line,'Only a node can open a block.');
      if(node&&stack.length)fail(line,'Place headers, groups, relations and connectors outside blocks.');
      continue;
    }
    if(own(node,'children'))fail(line,'Use { } for children.');
    (stack.length?stack.at(-1).children:doc.nodes).push(node);
    if(b){
      if(marks.get(node).last!==line)fail(line,'Put block options before { on the same line.');
      if(stack.length>=8)fail(line,'At most eight nested blocks.');
      node.children=[]; stack.push(node);
    }
  }
  if(stack.length)fail(marks.get(stack.at(-1)).line,'Missing } for '+stack.at(-1).id+'.');
  return {doc,marks};
}
const blockOrder=['in','at','size','offset','layout','color','border','fill','dashed','cols','direction','gap','pad','weights','xLabel','yLabel','font'];
function nodeSource(n, indent='', width=88) {
  const isBlock=blocks.has(n.type);
  const first=indent+n.id+': '+n.type+(own(n,'text')?' '+JSON.stringify(n.text):'');
  const row=n.type==='tr'||n.type==='head';
  const keys=n.type==='table'?tableKeys:row?tableRowKeys.filter(k=>k!=='cells'):isBlock?blockOrder:['of','anchor','region',...Core.propertyOrder];
  const rows=[row?first+' cells='+JSON.stringify(n.cells):first];
  for(const p of Core.settings(n,keys)){
    if(!isBlock && !row && p.includes('=') && rows.at(-1).length+p.length+1>width)rows.push(indent+'  '+p);
    else rows[rows.length-1]+=' '+p;
  }
  if(!isBlock)return rows.join('\n');
  return rows.join('\n')+' {\n'+n.children.map(c=>nodeSource(c,indent+'  ',width)).join('\n')+'\n'+indent+'}';
}
function printTree(d) {
  const lines=[];
  for(const k of ['figure','slide'])if(d[k])lines.push(Core.statement(d[k],k));
  for(const k of ['groups','nodes','edges','relations']){
    if(d[k]?.length)lines.push(d[k].map(n=>k==='nodes'?nodeSource(n):Core.statement(n,k)).join('\n'));
  }
  return lines.join('\n');
}
function lower(source,assets={}) {
  const {doc,marks}=readTree(source);
  const registered=new Map(),outMarks=new Map(),hierarchy=[],projections=[];
  const loc=n=>marks.get(n)?.line??1;
  const bad=(n,msg)=>fail(loc(n),(n?.id?n.id+' — ':'')+msg);
  function allowed(n,keys){
    if(!isObject(n))bad(n,'Expected a record.');
    for(const k of Object.keys(n))if(!keys.includes(k))bad(n,'Unexpected property '+k+'.');
  }
  allowed(doc,['version','slide','figure','edges','relations','groups','nodes']);
  for(const k of ['edges','relations','groups','nodes'])if(own(doc,k)&&(!Array.isArray(doc[k])||doc[k].length>500))fail(1,'Expected up to 500 '+k+'.');
  const flat={...doc,version:1,nodes:[],edges:doc.edges.slice(),groups:[...(doc.groups||[])],relations:[...(doc.relations||[])]};
  for(const [item,m] of marks)outMarks.set(item,m);
  const isNote=n=>n.type!=='image'?own(annotationSpec,n.type):own(n,'shows')||own(n,'labels');
  function index(n,depth=0,parent=null) {
    if(!isObject(n)||!isID(n.id)||!isID(n.type))bad(n,'Use ASCII identifiers for id and type.');
    if(registered.has(n.id))bad(n,'Duplicate id.');
    if(registered.size>=500)bad(n,'At most 500 authored nodes.');
    if(n.type==='table'&&depth)bad(n,'Use table at the top level.');
    if((n.type==='tr'||n.type==='head')&&parent!=='table')bad(n,'Use head or tr inside a table.');
    registered.set(n.id,n);
    if(isNote(n)){
      if(depth)bad(n,'Place annotations outside blocks and name the target with '+annotationSpec[n.type].verb+'.');
      return;
    }
    if(blocks.has(n.type)){
      if(depth>=8)bad(n,'At most eight nested blocks.');
      if(!Array.isArray(n.children)||!n.children.length)bad(n,'Expected a non-empty block.');
      for(const child of n.children)index(child,depth+1,n.type);
    }else if(own(n,'children'))bad(n,'Unknown block '+n.type+'. Check the name or register its extension.');
  }
  doc.nodes.forEach(n=>index(n));
  const notes=doc.nodes.filter(isNote),drawn=doc.nodes.filter(n=>!isNote(n));
  const hasBlocks=[...registered.values()].some(n=>blocks.has(n.type));
  if(hasBlocks||notes.length)for(const n of registered.values())if(n.id.includes('__'))bad(n,'Double underscores are reserved for generated IDs.');
  function emit(t,key,origin){flat[key].push(t);outMarks.set(t,{line:loc(origin)})}
  function relation(from,kind,to,origin) {
    if(!flat.relations.some(r=>r&&r.from===from&&r.kind===kind&&r.to===to))emit({from,kind,to},'relations',origin);
  }
  const r=v=>Math.round(v*10000)/10000;
  const metrics=new Map(), roots=new Map(), autoItems=new Set();
  const checkError=(n,fn)=>{
    try{return fn()}catch(e){if(e.line)throw e;fail(loc(n),e.message)}
  };
  function excerpt(n){
    const target=registered.get(n.of);
    if(!target||target===n)bad(n,'of must name another node.');
    const text=nodeSource(target,'',38);
    if(text.length>500)bad(n,'Code excerpt exceeds 500 characters. Select a smaller subtree.');
    return text;
  }
  // Each connector gets its axis from the smallest common layout block.
  // Store defaults on the projection, never on the author's tree.
  const implicitNetwork=doc.edges.length>0&&!hasBlocks&&drawn.length>0&&
    drawn.every(n=>!positioned(n)&&!n.group&&!['focus','zoom'].includes(n.type));
  const rules=n=>registry.get(n?.type);
  const layoutOf=n=>n?.type==='zone'?(n.layout??'stack'):(rules(n)?.layout??n?.type);
  // Generate adjacency before placement. The author's tree remains unchanged.
  // An explicit wire for the same ordered pair takes precedence.
  for(const n of registered.values()){
    const rule=rules(n);
    if(!rule?.connect)continue;
    for(let i=1;i<n.children.length;i++){
      const a=n.children[i-1],b=n.children[i];
      if(blocks.has(a.type)||blocks.has(b.type))bad(n,'Automatic connectors need individual shapes.');
      if(!flat.edges.some(e=>e?.fromNode===a.id&&e?.toNode===b.id))
        emit({fromNode:a.id,kind:rule.connect,toNode:b.id},'edges',n);
    }
  }
  const endpoints=new Map(), channels=new Map(),portNeeds=new Map();
  function trace(n,parents){
    if(n.children)n.children.forEach(c=>trace(c,parents.concat(n)));
    else endpoints.set(n.id,parents);
  }
  drawn.forEach(n=>trace(n,[]));
  for(const [j,e] of flat.edges.entries()){
    if(!isObject(e))bad(e,'Expected a connector.');
    const a=endpoints.get(e.fromNode)||[],b=endpoints.get(e.toNode)||[];
    let i=0;
    while(i<a.length&&a[i]===b[i])i++;
    const n=a[i-1],mode=layoutOf(n);
    const axis=mode==='network'?(n.direction==='down'?'vertical':'horizontal'):
      mode==='row'||implicitNetwork?'horizontal':mode==='stack'?'vertical':'auto';
    if(!own(e,'route') && axis!=='auto'){
      const projected={...e,route:axis};
      flat.edges[j]=projected;outMarks.set(projected,{line:loc(e)});
    }
    if(e.route==='direct')continue;
    const label=typeof e.text==='string'?textInfo(e.text,15):{w:0,h:0};
    if(n&&['row','stack','grid'].includes(mode)&&!n.size&&!n.in&&n.gap===undefined){
      const g=axis==='vertical'?Math.max(62,label.h+56):Math.max(86,label.w+(label.w?115:0));
      channels.set(n,Math.max(channels.get(n)||0,g));
    }
    for(const id of [e.fromNode,e.toNode]){
      const q=portNeeds.get(id)||{w:0,h:0};
      if(axis==='vertical')q.w+=Math.max(label.w+24,25);
      else q.h+=Math.max(20,label.h+12);
      portNeeds.set(id,q);
    }
  }
  // A nested zone occupies one vertex of its enclosing network. Each wire
  // still refers to its exact leaf in the stored tree and in the SVG.
  function arrange(n,items,frame){
    const kind=layoutOf(n),rule=rules(n);
    const def={...n,type:kind,gap:n.gap??Math.max(channels.get(n)??0,rule?.gap??0),equal:rule?.equal,cols:n.cols??rule?.cols};
    if(n.gap===undefined&&!channels.has(n)&&rule?.gap===undefined)delete def.gap;
    if(kind==='network'){
      const projection=new Map();
      function attach(c,parent){
        if(c.children)c.children.forEach(ch=>attach(ch,parent));
        else projection.set(c.id,parent);
      }
      for(const c of n.children)attach(c,c.id);
      const edges=flat.edges.map(e=>({...e,fromNode:projection.get(e.fromNode),toNode:projection.get(e.toNode)}));
      def.children=n.children.map(c=>({id:c.id}));
      return networkPlan(def,items,edges);
    }
    if(n.type==='zone'&&def.gap===undefined)def.gap=22;
    return layoutPlan(def,items,frame);
  }
  function planZone(n,items) {
    const main=arrange(n,items),caption=textInfo(n.text,16,340);
    const pad=n.pad??23, title=caption.h+17;
    const w=Math.max(main.w,caption.w+12)+2*pad;
    return {w,h:main.h+title+2*pad,caption,title,pad,
      slots:main.slots.map(q=>({...q,y:q.y+title/2}))};
  }
  function validateBlock(n){
    const {children,type}=n;
    const opts=['id','type','text','children','at','in','size','offset','pad'];
    const rule=rules(n);
    if(rule&&(children.length<rule.min||children.length>rule.max))
      bad(n,type+' requires '+(rule.min===rule.max?rule.min:rule.min+' to '+rule.max)+' children.');
    if(rule?.compiler)opts.push(...rule.options);else opts.push('gap');
    if(type==='row'||type==='stack')opts.push('weights');
    if(type==='zone'){
      opts.push('color','layout','border','fill','dashed');
      if(!isStr(n.text)||!n.text.trim())bad(n,'Give the zone a quoted title.');
      if(!['row','stack','grid','network'].includes(layoutOf(n)))bad(n,'Choose layout=row, stack, grid or network.');
      if(n.layout===null||n.size||n.in)bad(n,'Use a natural zone inside a layout or slide.');
      if(n.pad!==undefined&&n.pad<10)bad(n,'Use at least 10 units of padding for a zone.');
      for(const k of ['color','border','fill'])if(own(n,k)&&!(typeof n[k]==='string'&&Core.color(n[k])))bad(n,'Invalid '+k+'.');
      if(own(n,'dashed')&&typeof n.dashed!=='boolean')bad(n,'dashed must be boolean.');
    }
    if(layoutOf(n)==='grid')opts.push('cols');
    if(layoutOf(n)==='network'){
      opts.push('direction');
      if(own(n,'direction')&&!['right','down'].includes(n.direction))bad(n,'Use direction=right or down.');
      if(n.size||n.in)bad(n,'A network uses intrinsic dimensions. Use a slide to fit it to a page.');
      if(children.some(c=>blocks.has(c.type)&&c.type!=='zone'))bad(n,'Use primitive children or zones inside a network.');
    }
    allowed(n,opts);
    for(const k of ['text','xLabel','yLabel'])if(own(n,k)&&(!isStr(n[k])||!n[k].trim()))bad(n,'Invalid '+k+'.');
    if(n.at!==undefined&&(!pair(n.at)||n.in!==undefined))bad(n,'Use either in or at=[x,y].');
    if(n.in!==undefined&&!doc.slide)bad(n,'in requires a slide.');
    if(n.size!==undefined&&(!pair(n.size)||n.size.some(v=>v<=0)))bad(n,'Use a positive size=[width,height].');
    if(n.offset!==undefined&&!pair(n.offset))bad(n,'Expected offset=[dx,dy].');
    if(!Number.isFinite(n.pad??0)||(n.pad??0)<0)bad(n,'Invalid pad.');
    if(!Number.isFinite(n.gap??0)||(n.gap??0)<0)bad(n,'Invalid gap.');
    if(layoutOf(n)==='grid'&&(!Number.isInteger(n.cols??2)||(n.cols??2)<1||n.cols>500))bad(n,'Expected cols from 1 to 500.');
    if(own(n,'weights')&&(!Array.isArray(n.weights)||n.weights.length!==children.length||n.weights.some(v=>!Number.isFinite(v)||v<=0)))bad(n,'Use one positive weight per child.');
    if(!rule?.compiler)for(const c of children){
      if(positioned(c)||own(c,'group'))bad(c,'A managed child inherits its position. Use offset to adjust.');
      if(own(c,'anchor')&&type!=='overlay')bad(c,'anchor is for overlay children.');
    }
  }
  function measure(n){
    if(metrics.has(n))return metrics.get(n);
    let m;
    if(n.type==='table'){
      const plan=layoutTable(n,bad);
      m={w:plan.w,h:plan.h,plan};
    }else if(!blocks.has(n.type)){
      if(n.text!==undefined&&!isStr(n.text))bad(n,'Invalid text string.');
      if(n.font!==undefined&&(!Number.isFinite(n.font)||n.font<6||n.font>160))bad(n,'Invalid font size.');
      m=checkError(n,()=>intrinsicLeaf(n,assets,excerpt));
      const need=portNeeds.get(n.id);
      if(need&&!n.size&&n.type==='box'&&!n.rotate){
        m.h=m.bodyH=Math.max(m.h,need.h+4);
        m.w=m.bodyW=Math.max(m.w,need.w+4);
      }
    }else{
      validateBlock(n);
      let plan;
      const rule=rules(n);
      if(rule?.compiler){
        plan=checkError(n,()=>rule.measure(n,assets,kit));
        if(!plan||![plan.w,plan.h].every(q=>Number.isFinite(q)&&q>0))bad(n,'Concept measurement needs positive dimensions.');
      }else{
        const items=n.children.map(measure);
        // In a comparison, align corresponding headings/rows across peer stacks.
        if(rule?.alignRows&&n.children.length===2&&n.children.every(c=>c.type==='stack'&&!c.size&&!c.weights)
            && n.children[0].children.length===n.children[1].children.length){
          const rows=n.children.map(c=>c.children.map(measure));
          const heights=rows[0].map((a,i)=>Math.max(a.h,rows[1][i].h));
          n.children.forEach((c,i)=>{
            const p=arrange(c,rows[i].map((r,j)=>({...r,h:heights[j]})));
            const m=items[i];
            m.plan=p;m.h=p.h+(c.pad??0)*2;m.alignRows=true;
          });
        }
        plan=checkError(n,()=>n.type==='zone'?planZone(n,items):arrange(n,items));
      }
      const pad=n.type==='zone'?0:(n.pad??0);
      m={w:n.size?.[0]??(plan.w+pad*2),h:n.size?.[1]??(plan.h+pad*2),plan};
      if(m.w<=pad*2||m.h<=pad*2)bad(n,'Empty inner frame.');
    }
    if(![m.w,m.h].every(Number.isFinite)||m.w<=0||m.h<=0)bad(n,'Invalid natural size.');
    metrics.set(n,m);return m;
  }
  function slideBox(n,area){
    const probe={id:'frame',type:'box',in:area};
    return Core.compile({version:1,slide:doc.slide,nodes:[probe]}, {}, new Map([[probe,{line:loc(n)}]])).scene.shapes[0];
  }
  // Unplaced roots form a document flow. Anchored marks are not separate rows.
  const free=drawn.filter(n=>!positioned(n)&&n.type!=='focus'&&n.type!=='table');
  let fitPage=null;
  if(free.length){
    const sizes=free.map(measure);
    // Consecutive, independent compare blocks act as rows of a common table.
    for(let i=0;i<free.length;){
      const compatible=q=>q?.type===free[i].type&&rules(q)?.alignRows&&!q.size&&q.gap===undefined&&!q.pad;
      if(!compatible(free[i])){i++;continue}
      let j=i+1;
      while(compatible(free[j]))j++;
      if(j-i>1){
        const w=maxOf(sizes.slice(i,j),'w');
        for(let k=i;k<j;k++){
          sizes[k].w=w;
          sizes[k].plan=arrange(free[k],free[k].children.map(measure),sizes[k]);
        }
      }
      i=j;
    }
    const compounds=free.some(n=>blocks.has(n.type));
    const cascade=implicitNetwork?networkPlan({id:'page',children:free},sizes,doc.edges):compounds?layoutPlan({type:'stack',gap:doc.edges.length?64:32},sizes):wrapPlan(sizes,Math.max(maxOf(sizes,'w'),760),40);
    let cx=0,cy=0;
    if(doc.slide){
      const page=slideBox(free[0],'page');
      const headline=doc.nodes.some(n=>['title','subtitle'].includes(n.in));
      const top=page.h*(headline ? .24 : .055);
      const room=page.h-top-page.h*.055;
      cx=page.w/2;cy=top+room/2;
      const k=Math.min(1,(page.w*.91)/cascade.w,room/cascade.h);
      if(k<1)fitPage={cx,cy,k};
    }else{
      const fixed=drawn.filter(n=>pair(n.at)||n.type==='table');
      if(fixed.length)cy=Math.max(...fixed.map(n=>n.type==='table'?(n.at?.[1]??0)+measure(n).h:n.at[1]+(n.offset?.[1]||0)+measure(n).h/2))+32+cascade.h/2;
    }
    free.forEach((n,i)=>{
      const p=cascade.slots[i],m=sizes[i];
      roots.set(n,{x:cx+p.x,y:cy+p.y,w:m.w,h:m.h});
    });
  }
  function prepareBlock(n,slot,parent){
    const m=measure(n);
    let base=slot;
    if(!base&&doc.slide&&!n.at)base=slideBox(n,n.in??'body');
    const [x,y]=n.at??[base?.x??0,base?.y??0], [dx,dy]=n.offset??[0,0];
    const [w,h]=n.size??[base?.w??m.w,base?.h??m.h], pad=n.type==='zone'?0:(n.pad??0);
    if(Math.min(w,h)<=pad*2)bad(n,'Invalid pad or empty inner frame.');
    const frame={x:x+dx,y:y+dy,w:w-2*pad,h:h-2*pad};
    emit({id:n.id,label:n.text??n.id},'groups',n);
    if(parent)relation(n.id,'partOf',parent,n);
    const {type,id,children}=n;
    const s={id,type,children:children.map(c=>c.id)};
    if(n.text)s.label=n.text;
    const rule=rules(n);
    if(rule){
      if(rule.metadata)Object.assign(s,checkError(n,()=>rule.metadata(n)));
      s.provider={name:rule.name,version:rule.version};
      if(rule.layout)s.layout=rule.layout;
      if(rule.relation)for(let j=1;j<children.length;j++)
        relation(children[j-1].id,rule.relation,children[j].id,n);
    }
    if(layoutOf(n)==='network')s.direction=n.direction??'right';
    if(type==='zone'){
      s.layout=layoutOf(n);
      s.members=children.map(c=>c.id);
    }
    if(layoutOf(n)==='grid')s.cols=n.cols??rule?.cols??2;
    if(type==='overlay')s.anchors=Object.fromEntries(children.map(c=>[c.id,c.anchor??'c']));
    if(type==='radial')s.hub=children[0].id;
    if(type==='orbit')s.order='clockwise';
    hierarchy.push(s);
    return frame;
  }
  function visit(n,slot=null,parent=null,auto=false){
    if(n.type==='table'){
      const {w,h,rows,nodes}=measure(n).plan,[x,y]=n.at??[0,0];
      emit({id:n.id,label:n.text??n.id},'groups',n);
      for(const row of n.children){
        emit({id:row.id,label:row.id},'groups',row);
        relation(row.id,'partOf',n.id,row);
      }
      for(const t of nodes)emit(t,'nodes',registered.get(t.group)||n);
      hierarchy.push({id:n.id,type:'table',...(n.text?{label:n.text}:{}),
        children:rows.map(row=>row.id),widths:n.widths.slice(),rows,bounds:[r(x+w/2),r(y+h/2),w,h]});
      return;
    }
    if(blocks.has(n.type)){
      const {type,id,children}=n, frame=prepareBlock(n,slot,parent),m=measure(n);
      const natural=auto&&!n.size&&!n.in;
      if(type==='zone'){
        const {w,h,x,y}=frame;
        const {pad,caption,slots}=m.plan, hue=n.color??'blue';
        if(w+.01<m.w||h+.01<m.h)bad(n,'The enclosing frame cannot hold this zone.');
        const outline={id:id+'__frame',group:id,type:'box',frameFor:id,decorative:true,
          at:[r(x),r(y)],size:[r(w),r(h)],color:hue,border:n.border??hue,stroke:1.65,radius:16,
          tint:n.fill?100:39,...(n.fill?{fill:n.fill}:{}),...(n.dashed?{dashed:true}:{})};
        const title={id:id+'__title',group:id,type:'text',text:caption.display,ink:hue,bold:true,
          align:'left',font:16,decorative:true,at:[r(x-w/2+pad),r(y-h/2+18+caption.h/2)]};
        emit(outline,'nodes',n);emit(title,'nodes',n);
        children.forEach((c,i)=>{
          const q=slots[i];
          visit(c,{...q,x:x+q.x,y:y+q.y},id,true);
        });
        return;
      }
      const rule=rules(n);
      if(rule?.compiler){
        const node=natural?(m.plan.model??n):n;
        const result=checkError(n,()=>rule.compose(node,frame,assets,kit));
        if(!Array.isArray(result?.nodes)||!result.nodes.length)bad(n,'A concept compiler must return a nonempty nodes array.');
        for(const item of result.nodes)emit({...item,group:id},'nodes',registered.get(item.id)||registered.get(item.id.split('__')[0])||n);
        for(const rel of result.relations||[])relation(rel.from,rel.kind,rel.to,n);
        for(const edge of result.edges||[])emit(edge,'edges',n);
        return;
      }
      if(type==='radial'){
        const hub=children[0];
        for(const c of children.slice(1)){
          projections.push({from:c.id,kind:'spokeOf',to:hub.id});
          if(!blocks.has(hub.type)&&!blocks.has(c.type)&&!flat.edges.some(e=>e&&
             (e.fromNode===hub.id&&e.toNode===c.id||e.toNode===hub.id&&e.fromNode===c.id)))
            emit({fromNode:hub.id,kind:'--',toNode:c.id,color:'#89A6B6',stroke:2,route:'direct'},'edges',n);
        }
      }
      if(natural||['wrap','overlay','network'].includes(type)||polarTypes.has(type)||(rule?.layout&&!rule.alignRows)){
        let plan=m.plan;
        if(!natural||type==='overlay'||(type==='stack'&&!m.alignRows&&frame.w>m.w+.001)){
          plan=checkError(n,()=>arrange(n,children.map(measure),frame));
        }
        children.forEach((c,i)=>{
          const rect=plan.slots[i];
          visit(c,{...rect,x:frame.x+rect.x,y:frame.y+rect.y},id,true);
        });
        return;
      }
      // Explicit frames retain the equal-track layout of 0.4.
      const count=children.length,gap=n.gap??16;
      const cols=type==='grid'?n.cols??2:type==='stack'?1:count;
      const rows=Math.ceil(count/cols);
      const aw=frame.w-(cols-1)*gap, ah=frame.h-(rows-1)*gap;
      if(aw<=0||ah<=0)bad(n,'Not enough room for gaps.');
      const weights=n.weights??children.map(()=>1);
      const total=sum(weights);
      let cursor=0;
      children.forEach((c,i)=>{
        const w=type==='row'?aw*weights[i]/total:aw/cols,h=type==='stack'?ah*weights[i]/total:ah/rows;
        const x=frame.x-frame.w/2+w/2+(type==='row'?cursor:i%cols*(w+gap));
        const y=frame.y-frame.h/2+h/2+(type==='stack'?cursor:Math.floor(i/cols)*(h+gap));
        if(type==='row'||type==='stack')cursor+=(type==='row'?w:h)+gap;
        visit(c,{x,y,w,h},id,false);
      });
      return;
    }
    let t={...n};
    if(parent)delete t.anchor;
    if(n.type==='code'){
      allowed(t,['id','type','of','at','in','offset','font','ink','bold','align','decorative','group']);
      delete t.of; Object.assign(t,{type:'text',text:excerpt(n),mono:true,align:n.align??'left',font:n.font??16});
      projections.push({from:n.id,kind:'sourceOf',to:n.of});
    }
    if(slot){
      if(typeof t.size==='string'||Array.isArray(t.size)&&!pair(t.size))bad(n,'Managed sizes must be numeric.');
      const {x,y,w,h}=slot;
      if(parent)t.group=parent;
      t.at=[r(x+(t.align==='left'?-w/2:t.align==='right'?w/2:0)),r(y)];
      if(auto){
        const m=measure(n);
        if(t.text!==undefined&&n.type!=='code')t.text=m.display;
        if(t.type!=='text'&&t.size===undefined){
          const flex=['box','chevron','ellipse','trapezoid','parallelogram'].includes(t.type)&&!t.rotate;
          t.size=squareTypes.has(t.type)?r(m.bodyW):
            flex?[r(w),r(h)]:[r(m.bodyW),r(m.bodyH)];
        }
      }else if(t.type!=='text'&&t.size===undefined)t.size=t.type==='line'?r(w):squareTypes.has(t.type)?r(Math.min(w,h)):[r(w),r(h)];
    }
    emit(t,'nodes',n);
  }
  for(const n of drawn){
    const first=flat.nodes.length;
    visit(n,roots.get(n)??null,null,roots.has(n)||(!doc.slide&&blocks.has(n.type)&&!n.size));
    if(fitPage&&roots.has(n))for(let j=first;j<flat.nodes.length;j++)autoItems.add(flat.nodes[j]);
  }
  if(fitPage){
    const {k,cx,cy}=fitPage;
    const scale=x=>r(Math.max(1,x*k));
    for(const t of autoItems){
      if(pair(t.at))t.at=[r(cx+(t.at[0]-cx)*k),r(cy+(t.at[1]-cy)*k)];
      if(pair(t.size))t.size=t.size.map(scale);
      else if(Number.isFinite(t.size))t.size=scale(t.size);
      if(t.offset)t.offset=t.offset.map(v=>r(v*k));
      if(t.text){
        const fs=t.font??18;
        t.font=Math.max(6,r(fs*k));
        if(t.wrap)t.wrap=r(t.wrap*t.font/fs);
      }
      for(const key of ['radius','stroke'])if(t[key])t[key]=r(t[key]*k);
    }
  }
  const annotations=notes.length?annotate():[];
  if(!flat.groups.length)delete flat.groups;
  if(!flat.relations.length)delete flat.relations;
  const {scene}=Core.compile(flat,assets,outMarks);
  return {doc,flat,scene,hierarchy,projections,annotations};

  // Annotations are placed last, against the finished layout and wiring. They
  // never move what they describe. A frame on an image becomes a focus region
  // first, so a zoom can magnify it.
  function annotate(){
    const ids=new Set(notes.map(n=>n.id)),verb=n=>annotationSpec[n.type].verb;
    const picture=id=>registered.get(id)?.type==='image';
    for(const e of flat.edges)for(const id of [e.fromNode,e.toNode])if(ids.has(id))
      bad(e,'Connect shapes, not the annotation '+id+'. It already points to its target.');
    for(const n of notes){
      const v=verb(n),to=n[v],spec=annotationSpec[n.type];
      if(typeof to!=='string'||!/^[A-Za-z_]\w*(?:->[A-Za-z_]\w*)?(?:#[1-9]\d*)?$/.test(to))bad(n,n.type+' needs '+v+' and the id of its target.');
      if(to===n.id)bad(n,'An annotation cannot refer to itself.');
      allowed(n,['id','type','text',v,...spec.keys]);
      if(n.text!==undefined&&!isStr(n.text))bad(n,'Invalid text string.');
      const msg=annotationError(n,Core.color,picture(to));
      if(msg)bad(n,msg);
      if(!to.includes('->')&&!registered.has(to)&&!(doc.groups||[]).some(g=>g.id===to))bad(n,'No shape or annotation has the id '+to+'.');
    }
    const tone=n=>n.color??(n.type==='image'?'gray':'red');
    const region=n=>n.type==='frame'&&picture(n.labels);
    for(const n of notes)if(region(n))emit({id:n.id,type:'focus',ref:n.labels,at:n.at??['50%','50%'],
      size:n.size??annotationStyle.frame.region,border:tone(n),stroke:3,dim:0,radius:2,...(n.dashed?{dashed:true}:{})},'nodes',n);
    // Measure without relations. They may refer to annotations not placed yet.
    const base=Core.compile({...flat,relations:flat.relations.filter(q=>!ids.has(q?.from)&&!ids.has(q?.to))},assets,outMarks).scene;
    Core.route(base.shapes,base.edges);
    const boxes=new Map(),shapes=new Map(base.shapes.map(s=>[s.id,s]));
    // Point at the middle of a line, or at its end when the leader would run
    // along it.
    const along=(s,u,v)=>{const a=(s.rotate||0)*Math.PI/180;return Math.abs(u*Math.cos(a)+v*Math.sin(a))>.95?s.w/2:0};
    const turned=s=>{const a=(s.rotate||0)*Math.PI/180,c=Math.abs(Math.cos(a)),d=Math.abs(Math.sin(a));return {x:s.x,y:s.y,w:s.w*c+s.h*d,h:s.w*d+s.h*c}};
    const visible=s=>s.type==='line'?turned(s):s.photo&&s.type==='image'?{x:s.photo.x,y:s.photo.y,w:s.photo.w,h:s.photo.h,image:true}:{x:s.x,y:s.y,w:s.w,h:s.h};
    for(const s of base.shapes)boxes.set(s.id,visible(s));
    const members=new Map();
    for(const n of flat.nodes)for(let g=n.group;g;g=flat.relations.find(q=>q.kind==='partOf'&&q.from===g)?.to){
      if(!members.has(g))members.set(g,[]);
      members.get(g).push(boxes.get(n.id));
    }
    for(const [id,list] of members){
      const x=[Math.min(...list.map(b=>b.x-b.w/2)),Math.max(...list.map(b=>b.x+b.w/2))];
      const y=[Math.min(...list.map(b=>b.y-b.h/2)),Math.max(...list.map(b=>b.y+b.h/2))];
      boxes.set(id,{x:(x[0]+x[1])/2,y:(y[0]+y[1])/2,w:x[1]-x[0],h:y[1]-y[0]});
    }
    function wire(n,to){
      const [,from,end,k]=to.match(/^(\w+)->(\w+?)(?:#(\d+))?$/);
      const e=base.edges.filter(q=>q.from===from&&q.to===end)[(k??1)-1];
      if(!e)bad(n,'No connector '+to+'. Write the ids in the order of the connector line.');
      if(e.caption)return {...e.caption,caption:true};
      const a=shapes.get(from),b=shapes.get(end),l=Math.hypot(b.x-a.x,b.y-a.y)||1,u=(b.x-a.x)/l,v=(b.y-a.y)/l;
      const p=e.points??[[a.x+u*Core.reach(a,u,v),a.y+v*Core.reach(a,u,v)],[b.x-u*Core.reach(b,-u,-v),b.y-v*Core.reach(b,-u,-v)]];
      let half=0;
      for(let i=1;i<p.length;i++)half+=Math.hypot(p[i][0]-p[i-1][0],p[i][1]-p[i-1][1])/2;
      for(let i=1;i<p.length;i++){
        const d=Math.hypot(p[i][0]-p[i-1][0],p[i][1]-p[i-1][1]);
        if(d>=half&&d>0)return {x:p[i-1][0]+(p[i][0]-p[i-1][0])*half/d,y:p[i-1][1]+(p[i][1]-p[i-1][1])*half/d,w:0,h:0};
        half-=d;
      }
      return {x:p[0][0],y:p[0][1],w:0,h:0};
    }
    const area=base.slide?{x:base.slide.w/2,y:base.slide.h/2,w:base.slide.w,h:base.slide.h}:null;
    // Prefer spots that leave wires and their captions readable.
    const wires=base.edges.flatMap(e=>{
      const a=shapes.get(e.from),b=shapes.get(e.to),p=e.points??[[a.x,a.y],[b.x,b.y]];
      const thin=p.slice(1).map(([x,y],i)=>({x:(x+p[i][0])/2,y:(y+p[i][1])/2,w:Math.abs(x-p[i][0]),h:Math.abs(y-p[i][1]),weight:120}));
      return e.caption?[...thin,{...e.caption,weight:500}]:thin;
    });
    const report=[];
    for(const n of annotationOrder(notes,q=>bad(q,'Annotations refer to each other in a circle.'))){
      const to=n[verb(n)],connector=to.includes('->');
      const target=connector?wire(n,to):boxes.get(to);
      if(!target)bad(n,'No shape or annotation has the id '+to+'.');
      const entry={id:n.id,type:n.type,...(n.text?{text:n.text}:{}),kind:verb(n),to,...(n.at?{at:n.at}:{})};
      report.push(entry);
      if(!connector)relation(n.id,verb(n),to,n);
      if(region(n))continue;
      const asset=n.type==='image'&&own(assets,n.src)&&Core.assetOK(assets[n.src])?assets[n.src]:null;
      const blocked=[...boxes].filter(([id])=>id!==to&&!members.has(id)).map(([,b])=>b).filter(b=>b!==target).concat(wires);
      const box=annotationBox(n,target,blocked,area,asset);
      const c=tone(n),place={at:[r(box.x),r(box.y)],size:[r(box.w),r(box.h)],mark:true};
      const p=annotationPoint(n,target);
      if(n.type!=='frame')entry.offset=[r(box.x-p.x),r(box.y-p.y)];
      boxes.set(n.id,{...box,image:n.type==='image'});
      if(n.type==='frame'){
        emit({id:n.id,type:'box',...place,outline:true,color:c,border:c,stroke:3,radius:10,...(n.dashed?{dashed:true}:{})},'nodes',n);
        continue;
      }
      if(n.type==='badge'){
        emit({id:n.id,type:'box',text:n.text,...place,font:annotationStyle.badge.font,color:c,solid:true,bold:true,border:'white',stroke:2,radius:r(box.h/2)},'nodes',n);
        continue;
      }
      if(n.type==='note')emit({id:n.id,type:'box',text:box.display,...place,font:annotationStyle.note.font,color:c,fill:'white',border:c,ink:c,stroke:2,radius:6,bold:true},'nodes',n);
      else emit({id:n.id,type:'image',src:n.src,...(n.alt?{alt:n.alt}:{}),...place,border:c,stroke:1.5},'nodes',n);
      const shape=shapes.get(to),tip=annotationTip(n,target,box,shape?.type==='line'?(u,v)=>along(shape,u,v):shape&&!shape.rotate&&!target.image?(u,v)=>Core.reach(shape,u,v):null);
      if(!annotationLeader(box,tip)&&n.at===undefined)continue;
      const dot=n.id+'__point';
      emit({id:dot,type:'circle',at:[r(tip.x),r(tip.y)],size:n.type==='image'?6:9,color:c,solid:true,border:'white',stroke:1.5,decorative:true,mark:true},'nodes',n);
      if(annotationLeader(box,tip))emit({fromNode:n.id,kind:'--',toNode:dot,color:c,stroke:n.type==='image'?1.5:2,route:'direct',...(n.type==='image'?{dashed:true}:{})},'edges',n);
    }
    return report;
  }
}
function render(s,a={}){return Core.render(lower(s,a).flat,a)}
// How far the drawing reaches, also beyond the page.
function extent(s,a={}){return Core.extent(lower(s,a).flat,a)}
function describe(s,a={}){
  const {flat,hierarchy,projections,doc,annotations,scene:geometry}=lower(s,a);
  const report=Core.describe(flat,a);
  if(flat.edges.length){
    Core.route(geometry.shapes,geometry.edges);
    for(const e of geometry.edges){
      if(e.route==='ortho'&&!e.points)report.warnings.push('No room for orthogonal routing. Using a straight line: '+e.from+' '+e.kind+' '+e.to);
      if(e.obstructed)report.warnings.push('Connector may pass behind a shape: '+e.from+' '+e.kind+' '+e.to);
      if(e.crowded)report.warnings.push('Check clearance for the connector label: '+e.from+' '+e.kind+' '+e.to);
    }
  }
  // Record transitions without asking a reader to infer containment from pixels.
  const lookup=new Map(geometry.shapes.map(s=>[s.id,s]));
  const boundaries=geometry.shapes.filter(s=>s.frameFor).map(s=>({
    id:s.frameFor,label:flat.groups.find(g=>g.id===s.frameFor)?.label,
    bounds:[s.x,s.y,s.w,s.h],members:geometry.shapes.filter(q=>q.zones?.includes(s.frameFor)&&!q.decorative).map(q=>q.id)
  }));
  if(boundaries.length)report.zones=boundaries;
  const bundles=new Map();
  for(const [i,e] of report.edges.entries()){
    const from=lookup.get(e.fromNode)?.zones||[],to=lookup.get(e.toNode)?.zones||[];
    const exit=from.filter(id=>!to.includes(id)),enter=to.filter(id=>!from.includes(id)).reverse();
    if(exit.length||enter.length)e.boundaries={exit,enter};
    if(e.bundle){
      if(!bundles.has(e.bundle))bundles.set(e.bundle,[]);
      bundles.get(e.bundle).push(i);
    }
  }
  if(bundles.size)report.bundles=Array.from(bundles,([id,indices])=>{
    const shared=indices.every(i=>geometry.edges[i]?.joined);
    if(!shared)report.warnings.push('No clear shared channel for '+id+'. Using separate paths.');
    return {id,indices,shared};
  });
  report.structure.push(...projections);
  if(annotations.length)report.annotations=annotations;
  const byId=new Map(report.nodes.map(n=>[n.id,n]));
  function restoreText(n){
    const copy=byId.get(n.id);
    if(copy&&n.text!==undefined&&copy.text!==undefined)copy.text=n.rich?paragraphInfo(n.text,n.font??18,n).plain:n.text;
    n.children?.forEach(restoreText);
  }
  doc.nodes.forEach(restoreText);
  if(!doc.edges.length&&projections.some(r=>r.kind==='spokeOf'))
    report.warnings=report.warnings.filter(w=>!w.startsWith('Unlabelled connectors'));
  return {figure:report.figure,hierarchy,...report};
}
function run(root=document,assets={}){
  const results=[];
  for(const el of root.querySelectorAll('pre.orbfin,pre > code.language-orbfin,pre.draw,pre > code.language-draw')){
    const pre=el.tagName==='PRE'?el:el.parentElement;
    if(!root.contains(pre))continue;
    const container=pre.ownerDocument.createElement('div');
    container.className='orbfin-figure';
    container.innerHTML=pages(pre.textContent).map(p=>render(p,assets)).join('');
    for(const svg of container.children)svg.style.cssText='max-width:100%;height:auto;display:block'+({center:';margin:0 auto',right:';margin:0 0 0 auto'}[svg.dataset.align]??'');
    pre.replaceWith(container); results.push(container);
  }
  return results;
}
const parse=(s,a={})=>{
  const scene=lower(s,a).scene;
  Core.route(scene.shapes,scene.edges);
  return scene;
};
const toJSON=s=>lower(s).doc;
const format=s=>{
  // Formatting a deck must never inline its shared definitions.
  if(hasMaster(s)){
    const deck=readDeck(s);
    deck.resolved.forEach(toJSON);
    return [deck.preamble,deck.pages.join('\n\n---\n\n')].join('\n\n');
  }
  return printTree(toJSON(s));
};
const expand=(s,a={})=>Core.serialize(lower(s,a).flat);
return Object.freeze({version:'0.10.1',packages,use,render,extent,parse,describe,readDeck,pages,expand,format,toJSON,run,
  types:Object.freeze([...Core.types,'code','note','badge','frame','tr','head',...blocks]),assetOK:Core.assetOK});
}
return createEngine({registry:new Map(),packages:Object.freeze([])});
