// Flowcharts and swimlanes. Read the source line by line and rewrite only the
// lines that an edit touches.
const flowShapes=[['(((',')))'],['((','))','Circle','circle'],['([','])','Rounded','round'],['[[',']]'],['[(',')]','Database','cylinder'],['{{','}}','Hexagon','hexagon'],
  ['[/','/]','Input and output','parallelogram'],['[\\','\\]'],['[',']','Rectangle','box'],['(',')'],['{','}','Decision','diamond'],['>',']']];
const flow={
  token(s) {
    const id=s.match(/^[\p{L}\p{N}_]+(?:[-.](?=[\p{L}\p{N}_])[\p{L}\p{N}_]+)*/u)?.[0];
    if(!id)return null;
    const t={id,shape:null};let n=id.length;
    for(const shape of flowShapes)if(s.startsWith(shape[0],n)){
      const a=n+shape[0].length;let z;
      if(s[a]==='"'){const q=s.indexOf('"',a+1);z=q<0?-1:s.indexOf(shape[1],q)}
      else z=s.indexOf(shape[1],a);
      if(z<0)return null;
      t.shape=shape;t.label=readLabel(s.slice(a,z));n=z+shape[1].length;break;
    }
    const at=s.slice(n).match(/^@\{[^}]*\}/);
    if(at){
      t.at=at[0];n+=at[0].length;
      const label=at[0].match(/label:\s*"([^"]*)"/);
      if(label)t.label=readLabel(label[1]);
    }
    n+=s.slice(n).match(/^:::[\w-]+/)?.[0].length??0;
    t.raw=s.slice(0,n);return t;
  },
  link(s) {
    // An edge may carry its own id: e1@-->
    const own=s.match(/^[\w-]+@(?=[<xo]?[-=.])/)?.[0]??'';
    s=s.slice(own.length);
    let m=s.match(/^([<xo]?(?:--+[->xo]|==+[=>xo]|-\.+-[>xo]?))(?:\s*\|\s*("[^"]*"|[^|]*?)\s*\|)?/);
    if(m)return {length:own.length+m[0].length,arrow:own+m[1],label:m[2]===undefined?'':readLabel(m[2])};
    m=s.match(/^[<xo]?(?:--|==|-\.)\s+(.+?)\s+(--+[->xo]|==+[=>xo]|\.+-[>xo]?)/);
    return m&&{length:own.length+m[0].length,arrow:own+(m[2][0]==='.'?'-':'')+m[2],label:readLabel(m[1])};
  },
  parse(source) {
    const M={nodes:{},edges:[],groups:[],lines:[],direction:'TB',lanes:/^\s*swimlane/m.test(source)},stack=[];
    source.split('\n').forEach((raw,line)=>{
      const L={raw,line,kind:'other',ids:[]},s=raw.trim();M.lines.push(L);
      let m=s.match(/^(?:flowchart|graph|swimlane)(?:-\w+)?\b\s*(\w*)/);
      if(m){if(m[1])M.direction=m[1];return}
      if(m=s.match(/^subgraph\s+(.*)$/)){
        const t=this.token(m[1]),g=t&&t.raw===m[1].trim()?{id:t.id,title:t.label??t.id}:{id:null,title:readLabel(m[1])};
        Object.assign(g,{line,end:null,i:M.groups.length});M.groups.push(g);stack.push(g);return;
      }
      if(s==='end'){const g=stack.pop();if(g)g.end=line;return}
      if(!s||/^(%%|style\s|classDef\s|class\s|linkStyle\s|click\s|direction\s|---|title)/.test(s))return;
      let rest=s.replace(/;$/,'');const groups=[],links=[];
      for(;;){
        const group=[];
        for(;;){
          const t=this.token(rest);
          if(!t)return;
          group.push(t);rest=rest.slice(t.raw.length).trimStart();
          if(rest[0]!=='&')break;
          rest=rest.slice(1).trimStart();
        }
        groups.push(group);
        if(!rest)break;
        const k=this.link(rest);
        if(!k)return;
        links.push(k);rest=rest.slice(k.length).trimStart();
      }
      L.kind=links.length?'edge':'node';L.edges=[];L.tokens=groups.flat();
      for(const t of L.tokens){
        L.ids.push(t.id);
        const n=M.nodes[t.id]??={id:t.id,line,group:stack.at(-1)??null};
        n.last=line;
        if((t.shape||t.label!==undefined)&&!n.token){n.token=t;n.at=line}
      }
      links.forEach((k,i)=>{
        for(const a of groups[i])for(const b of groups[i+1]){
          const e={a,b,from:a.id,to:b.id,arrow:k.arrow,label:k.label,line,i:M.edges.length};
          M.edges.push(e);L.edges.push(e);
        }
      });
    });
    return M;
  },
  // Put each connector of a touched line on a line of its own, then let change
  // return its replacement: a list of connectors, null to remove, undefined to keep.
  edit(source,touch,change,gone=[]) {
    const M=this.parse(source),out=[];let at=null;
    for(const L of M.lines){
      if(L.kind==='edge'&&L.edges.some(touch)){
        const seen=new Set(),say=t=>seen.has(t.id)||!t.raw?t.id:(seen.add(t.id),t.raw);
        for(const e of L.edges){
          let next=change(e);
          if(next===undefined)next=[e];
          at=out.length;
          for(const x of next??[])out.push(indentOf(L.raw)+say(x.a)+' '+x.arrow+(x.label?'|'+writeLabel(x.label)+'|':'')+' '+say(x.b));
          if(next)at=out.length;
        }
      }else if(L.kind==='node'&&L.ids.some(i=>gone.includes(i))){
        const rest=L.tokens.filter(t=>!gone.includes(t.id));at??=out.length;
        if(rest.length)out.push(indentOf(L.raw)+rest.map(t=>t.raw).join(' & '));
      }else out.push(L.raw);
    }
    // Keep parts whose only mention, or whose label, went with a connector.
    const text=out.join('\n'),N=this.parse(text);
    const lost=Object.values(M.nodes).filter(n=>!gone.includes(n.id)&&(!N.nodes[n.id]||n.token&&!N.nodes[n.id].token));
    return lost.length?splice(text,at??out.length,0,...lost.map(n=>'  '+(n.token?.raw??n.id))):text;
  },
  change(source,i,next){return this.edit(source,e=>e.i===i,e=>e.i===i?next(e):undefined)},
  items(M) {
    const targets=pairs(M.edges);
    return [...M.groups.map(g=>({key:{k:'group',i:g.i},target:g.id??JSON.stringify(g.title),line:g.line})),
      ...M.edges.map((e,i)=>({key:{k:'edge',i},target:targets[i],line:e.line})),
      ...Object.values(M.nodes).map(n=>({key:{k:'node',id:n.id},target:n.id,line:n.at??n.line}))];
  },
  name:(M,key)=>key.k==='node'?M.nodes[key.id]?.token?.label??key.id:key.k==='edge'?M.edges[key.i]?.label??'':M.groups[key.i]?.title,
  rename(source,key,name) {
    const M=this.parse(source);
    if(key.k==='edge')return {source:this.change(source,key.i,e=>[{...e,label:name}])};
    if(!name.trim())return {source};
    if(key.k==='group'){
      const g=M.groups[key.i],text=indentOf(M.lines[g.line].raw)+'subgraph '+(g.id?g.id+'['+writeLabel(name)+']':writeLabel(name));
      return {source:splice(source,g.line,1,text),renamed:g.id?{}:{[JSON.stringify(g.title)]:JSON.stringify(name)}};
    }
    const n=M.nodes[key.id],t=n.token;
    if(t?.at&&!t.shape){
      const text='label: "'+name.replace(/"/g,'#quot;').replace(/\n/g,'<br/>')+'"';
      return {source:this.replace(source,n,t.raw,/label:/.test(t.at)?t.raw.replace(/label:\s*"[^"]*"/,()=>text):t.raw.replace(/@\{\s*/,()=>'@{ '+text+', '))};
    }
    const shape=t?.shape??['[',']'],rest=t?t.raw.slice(t.raw.lastIndexOf(shape[1])+shape[1].length):'';
    return {source:this.replace(source,n,t?.raw??n.id,n.id+shape[0]+writeLabel(name)+shape[1]+rest)};
  },
  replace(source,n,from,to) {
    const line=n.at??n.line,text=source.split('\n')[line],m=text.match(new RegExp('(^|[^\\p{L}\\p{N}_])'+escapeRegExp(from),'u'));
    return m?splice(source,line,1,text.slice(0,m.index+m[1].length)+to+text.slice(m.index+m[0].length)):source;
  },
  tail:source=>tailOf(source,/^\s*(%%|(style|classDef|class|linkStyle|click)\s)/),
  // A new part joins the group of the part it extends.
  extend(source,id,back=false) {
    const M=this.parse(source),n=M.nodes[id],w=freshId(source,'n'),part=w+'['+T('New part')+']',end=n.group?w:part;
    let out=splice(source,back||n.group?this.tail(source):n.last+1,0,(back||n.group?'  ':indentOf(M.lines[n.last].raw))+(back?end+' --> '+id:id+' --> '+end));
    if(n.group)out=splice(out,n.line+1,0,indentOf(M.lines[n.line].raw)+part);
    return {source:out,select:{k:'node',id:w},edit:true};
  },
  // A connector can only name a group that has an id.
  groupId(source,i) {
    const g=this.parse(source).groups[i];
    if(g.id)return [source,g.id];
    const id=freshId(source,'g');
    return [splice(source,g.line,1,indentOf(source.split('\n')[g.line])+'subgraph '+id+'['+writeLabel(g.title)+']'),id,{[JSON.stringify(g.title)]:id}];
  },
  add(source) {
    const w=freshId(source,'n'),M=this.parse(source),lane=M.lanes&&M.groups.at(-1);
    return {source:splice(source,lane?lane.end:this.tail(source),0,(lane?'    ':'  ')+w+'['+T('New part')+']'),select:{k:'node',id:w},edit:true};
  },
  addGroup(source) {
    const w=freshId(source,'n'),g=freshId(source,'g'),i=this.parse(source).groups.length;
    return {source:splice(source,this.tail(source),0,'  subgraph '+g+'['+T('New group')+']','    '+w+'['+T('New part')+']','  end'),select:{k:'group',i},edit:true};
  },
  addInside(source,i) {
    const g=this.parse(source).groups[i],w=freshId(source,'n');
    return {source:splice(source,g.end,0,indentOf(source.split('\n')[g.line])+'  '+w+'['+T('New part')+']'),select:{k:'node',id:w},edit:true};
  },
  between(source,i) {
    const M=this.parse(source),e=M.edges[i],w=freshId(source,'n'),n=M.nodes[e.from],lane=M.lanes&&n.group,part=w+'['+T('New part')+']';
    let out=this.change(source,i,q=>[{...q,b:{id:w,raw:lane?w:part}},{a:{id:w},b:q.b,arrow:q.arrow.replace(/^.*@/,''),label:''}]);
    if(lane)out=splice(out,n.line+1,0,'    '+part);
    return {source:out,select:{k:'node',id:w},edit:true,renamed:{[pairs(M.edges)[i]]:e.from+'->'+w}};
  },
  joins:key=>key.k==='node'||key.k==='group',
  connect(source,a,b) {
    const renamed={},end=key=>{
      if(key.k==='node')return key.id;
      if(key.k!=='group')return null;
      const [next,id,names]=this.groupId(source,key.i);
      source=next;Object.assign(renamed,names);return id;
    };
    const x=end(a),y=end(b);
    if(!x||!y||x===y)return null;
    const M=this.parse(source),holds=(g,id)=>{
      const G=M.groups.find(q=>q.id===g),line=M.nodes[id]?.line??M.groups.find(q=>q.id===id)?.line;
      return G&&line>G.line&&line<G.end;
    };
    if(holds(x,y)||holds(y,x))return {source:null,say:T('A group cannot connect to a part inside it.')};
    const loose=a.k==='node'&&b.k==='node'&&!M.nodes[x].group&&!M.nodes[y].group;
    const at=loose?Math.max(M.nodes[x].last,M.nodes[y].last)+1:this.tail(source);
    const out=splice(source,at,0,'  '+x+' --> '+y);
    return {source:out,renamed,select:{k:'edge',i:this.parse(out).edges.findIndex(e=>e.line===at)}};
  },
  // Move one end of a connector to another part.
  reconnect(source,i,end,key) {
    let id=key.id,renamed={};
    if(key.k==='group')[source,id,renamed={}]=this.groupId(source,key.i);
    else if(key.k!=='node')return null;
    const before=pairs(this.parse(source).edges)[i],out=this.change(source,i,e=>[{...e,[end]:{id}}]);
    const after=this.parse(out),e=after.edges[i];
    return {source:out,select:{k:'edge',i},renamed:{...renamed,...(e?{[before]:pairs(after.edges)[i]}:{})}};
  },
  remove(source,key) {
    const M=this.parse(source);
    if(key.k==='edge')return {source:this.change(source,key.i,()=>null)};
    if(key.k==='group'){
      // Take the frame away and keep what is inside.
      const g=M.groups[key.i],rows=source.split('\n').map((s,i)=>i>g.line&&i<g.end?s.replace(/^ {2}/,''):s);
      return {source:rows.filter((_,i)=>i!==g.line&&i!==g.end&&!(g.id&&M.lines[i].edges?.some(e=>e.from===g.id||e.to===g.id))).join('\n')};
    }
    const {id}=key,on=e=>e.from===id||e.to===id;
    const into=M.edges.filter(e=>e.to===id&&e.from!==id),from=M.edges.filter(e=>e.from===id&&e.to!==id);
    const join=into.length===1&&from.length===1&&into[0].from!==from[0].to;
    const out=this.edit(source,on,e=>!on(e)?undefined:join&&e.i===into[0].i?[{...e,b:from[0].b}]:null,[id]);
    return {source:partStyle.drop(out,id),say:join?T('Removed, and joined the parts on both sides.'):''};
  },
  tools(M,key,source) {
    const name={label:T('Text'),icon:'text',rename:true},remove={label:T('Delete'),icon:'delete',remove:true,run:s=>flow.remove(s,key)};
    if(key.k==='node')return [name,{label:T('Add next'),icon:'plus',run:s=>flow.extend(s,key.id)},
      {label:T('Shape'),icon:'diamond',items:flowShapes.filter(s=>s[2]).map(shape=>({label:T(shape[2]),icon:shape[3],on:M.nodes[key.id]?.token?.shape===shape,run:s=>{
        const n=flow.parse(s).nodes[key.id];
        return {source:flow.replace(s,n,n.token?.raw??n.id,n.id+shape[0]+writeLabel(n.token?.label??n.id)+shape[1]),select:key};
      }}))},partStyle.tool(source,key),remove];
    if(key.k==='group')return [name,{label:T('Add inside'),icon:'plus',run:s=>flow.addInside(s,key.i)},{...remove,label:T('Remove frame')}];
    const own=M.edges[key.i]?.arrow.match(/^.*@/)?.[0]??'',now=M.edges[key.i]?.arrow.slice(own.length);
    return [name,{label:T('Insert between'),icon:'plus',run:s=>flow.between(s,key.i)},
      {label:T('Reverse'),icon:'flip',run:s=>{
        const M=flow.parse(s),out=flow.change(s,key.i,e=>[{...e,a:e.b,b:e.a}]);
        return {source:out,select:key,renamed:{[pairs(M.edges)[key.i]]:pairs(flow.parse(out).edges)[key.i]}};
      }},
      {label:T('Line'),icon:'dash',items:[['-->','Arrow'],['-.->','Dashed arrow'],['==>','Thick arrow'],['---','No arrowhead']].map(([arrow,label])=>
        ({label:T(label),on:now===arrow,run:s=>({source:flow.change(s,key.i,e=>[{...e,arrow:own+arrow}]),select:key})}))},remove];
  },
  adds:M=>[{label:T('Part'),icon:'box',run:s=>flow.add(s)},...(M.lanes?[]:[{label:T('Group'),icon:'frame',run:s=>flow.addGroup(s)}])],
  // Buttons around the selection. Press to add, or pull to another part to connect.
  handles(M,key) {
    if(key.k==='edge')return [{at:'middle',label:T('Insert between'),run:s=>flow.between(s,key.i)}];
    const ahead={LR:'e',RL:'w',BT:'n'}[M.direction]??'s',behind={e:'w',w:'e',n:'s',s:'n'}[ahead];
    return ['n','e','s','w'].map(at=>({at,connect:true,label:T('Press to add. Pull to a part to connect.'),run:key.k==='node'?s=>flow.extend(s,key.id,at===behind):s=>{
      const [next,id,renamed]=flow.groupId(s,key.i),w=freshId(next,'n');
      return {source:splice(next,flow.tail(next),0,'  '+id+' --> '+w+'['+T('New part')+']'),select:{k:'node',id:w},edit:true,renamed};
    }}));
  }
};
