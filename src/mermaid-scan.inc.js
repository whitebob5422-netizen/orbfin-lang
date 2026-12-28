// Find the parts of a rendered Mermaid diagram. This file and
// mermaid-kinds.inc.js are the only ones that know how Mermaid writes its SVG.
// Two generations are supported:
//   13  data-ast="n:judge", "e:a>b#2", "slice:Scratch" name parts directly
//   12  ids such as <svg id>-flowchart-judge-1 and L_judge_ok_0, classes, and
//       data-from / data-to on messages
// Read both without looking at a version number. When neither matches, the
// caller reports it instead of dropping annotations silently.
//
// A part is named after its id in the source. A part without one is named
// after its text. Names must come out the same in every version, so an id that
// only one version reveals is not used.
const contourTags='rect,circle,ellipse,polygon,path';
const plain=s=>s.replace(/\s+/g,'');
const tidy=s=>s.replace(/\s+/g,' ').trim();
const ast=(el,kind)=>{const v=el.getAttribute('data-ast');return v?.startsWith(kind+':')?v.slice(kind.length+1):null};
const quoted=s=>JSON.stringify(tidy(s));
// An id that cannot stand alone in a line is written in quotes.
const nameOf=id=>id==null?null:/^[^\s"]+$/.test(id)&&!/->|\/\/|^->|:$/.test(id)?id:quoted(id);

function scan(svg,source='') {
  const role=svg.getAttribute('aria-roledescription')||'';
  let kind=Object.keys(diagramKinds).find(k=>diagramKinds[k].role.test(role))??null;
  // Version 13 calls swimlanes a flowchart.
  if(kind==='flowchart'&&svg.querySelector('g.cluster.swimlane'))kind='swimlane';
  const out={kind,role,nodes:[],clusters:[],edges:[],texts:[],loose:[]};
  if(kind)diagramKinds[kind].scan(svg,out,kind,source);
  return out;
}
const part=(type,target,el,labels,more={})=>{
  labels=labels.filter(l=>l?.textContent.trim());
  const name=more.name??labels.map(l=>l.textContent).join('');
  return {type,target,el,labels,...more,label:plain(name),name:tidy(name)};
};
// Version 13 draws arrowheads as shapes of their own, inside the group of the
// connector or right after its line.
function markersOf(el,path) {
  if(el!==path)return [...el.querySelectorAll('.marker,path')].filter(m=>m!==path&&!m.parentNode.closest('.marker'));
  const out=[];
  for(let m=el.nextElementSibling;m?.matches('.marker');m=m.nextElementSibling)out.push(m);
  return out;
}
const contourOf=el=>el.matches(contourTags)?el:el.querySelector(contourTags);

// Give every part its name. Runs after the ends of the connectors are known.
function nameParts(svg,out) {
  const boxes=[...out.nodes,...out.clusters];
  const end=(p,own)=>own??(p?p.alias??p.target:null);
  const number=()=>{
    // Connectors between the same pair count in source order: a->b, a->b#2.
    const count=new Map();
    for(const e of out.edges){
      if(e.from==null||e.to==null)continue;
      const pair=e.from+'->'+e.to,k=(count.get(pair)||0)+1;
      count.set(pair,k);e.target=pair+(k>1?'#'+k:'');
    }
  };
  // Text on screen is a target too. Named parts come first, then anything else.
  const named=[...boxes,...out.edges].filter(p=>p.label);
  const known=new Set(named.flatMap(p=>p.labels)),loose=out.texts;
  out.texts=named.map(p=>({text:p.label,part:p}));
  const seen=new Map();
  for(const t of out.texts){
    const k=(seen.get(t.text)||0)+1;seen.set(t.text,k);
    if(t.part.target===null&&t.part.type!=='edge')t.part.target=quoted(t.part.name)+(k>1?'#'+k:'');
  }
  // Several parts may share one word, such as the start [*] of every state.
  const words=new Map();
  for(const p of boxes)if(p.alias){
    const k=(words.get(p.alias)||0)+1;words.set(p.alias,k);p.target=p.alias+(k>1?'#'+k:'');
  }
  for(const e of out.edges){e.from=end(e.a,e.from);e.to=end(e.b,e.to)}
  number();
  const taken=new Set(known);
  const inside=el=>{for(let e=el;e&&e!==svg;e=e.parentNode)if(taken.has(e))return true;return false};
  const add=el=>{const text=plain(el.textContent);if(text){out.texts.push({text,el});taken.add(el)}};
  loose.forEach(add);
  for(const el of svg.querySelectorAll('text,foreignObject')){
    if(el.closest('defs')||el.closest('.actor-bottom,.zenuml-participant-bottom')||inside(el))continue;
    if(named.some(p=>p.labels.some(l=>el.contains(l))))continue;
    if(el.tagName==='foreignObject'?el.closest('text'):el.closest('switch')?.querySelector('foreignObject'))continue;
    add(el);
  }
}

// Which two parts does a connector join, according to its id?
//   sep  what stands between the two ids. An id may contain it as well, so
//        several readings can fit. The drawn ends decide between them.
function pairsIn(s,sep,byRaw) {
  const fits=[];
  for(let i=s.indexOf(sep);i>=0;i=s.indexOf(sep,i+1)){
    const a=byRaw.get(s.slice(0,i)),b=byRaw.get(s.slice(i+sep.length));
    if(a&&b)fits.push([a,b]);
  }
  return fits;
}
const relationOf=el=>el.getAttribute('data-ast')?.match(/^(?:e|edge|rel|relation|link):(.*?)(?:[#@]\d+)?$/)?.[1];
const pairOfAst=(s,byRaw)=>{const f=pairsIn(s,'->',byRaw);return f.length?f:pairsIn(s,'>',byRaw)};
const rawMap=out=>new Map([...out.clusters,...out.nodes].filter(p=>p.raw!=null).map(p=>[p.raw,p]));
const bareId=(svg,s)=>svg.id&&s.startsWith(svg.id+'-')?s.slice(svg.id.length+1):s;

// Diagrams that share the graph renderer: g.node, g.cluster and .edgePaths.
// Options: id reads the raw id in version 12, title finds the name of a node.
// link finds "a<sep>b" in the id of a connector, or null when it says nothing,
// and ends finds the raw id in each of the two.
function scanGraph(svg,out,kind,o={}) {
  const rawOf=(el,re)=>{
    const direct=el.getAttribute('data-usecase-id')??el.getAttribute('data-id');
    if(direct!==null)return direct;
    const id=bareId(svg,el.id);
    return re?id.match(re)?.[1]:id;
  };
  for(const el of svg.querySelectorAll(o.nodes??'g.node')){
    const raw=rawOf(el,o.id);
    if(!raw)continue;
    const composite=el.querySelector(':scope > .composite');
    const labels=o.title?[o.title(el)].flat():[...el.querySelectorAll('.label,:scope > text')].slice(0,1);
    if(composite)out.clusters.push(part('group',nameOf(raw),el,labels,{shape:composite,raw}));
    else out.nodes.push(part('node',nameOf(raw),el,labels,{shape:contourOf(el),raw,...o.more?.(el,raw)}));
  }
  for(const el of svg.querySelectorAll('g.cluster,g.statediagram-cluster')){
    const raw=el.getAttribute('data-usecase-id')??el.getAttribute('data-id')??bareId(svg,el.id),frame=el.querySelector('rect');
    const label=el.querySelector('.cluster-label');
    // Version 12 names an unnamed boundary "element" and version 13 "_____".
    const unnamed=kind==='usecase'&&/^(?:_+|element(?:[-_]?\d+)?)$/.test(raw);
    if(raw&&frame)out.clusters.push(part('group',unnamed?null:nameOf(raw),el,[label],
      {shape:frame,raw,rects:[...el.querySelectorAll('rect')].filter(r=>!label?.contains(r))}));
  }
  const byRaw=rawMap(out);
  const labels=[...svg.querySelectorAll('.edgeLabel')].filter(l=>l.tagName==='g'&&!l.parentNode.closest('.edgeLabel'));
  const terminals=[...svg.querySelectorAll('.edgeTerminals')].filter(t=>t.tagName==='g'&&t.textContent.trim());
  const rows=[...svg.querySelectorAll(o.edges??'.edgePaths [data-id]')].filter(e=>e.tagName==='path'||e.tagName==='g');
  rows.forEach((el,order)=>{
    const paths=el.tagName==='path'?[el]:[...el.querySelectorAll('path')];
    const path=paths.find(p=>!p.matches('.marker'));
    if(!path)return;
    const id=bareId(svg,el.getAttribute('data-id')??bareId(svg,el.id)),given=relationOf(el);
    const [,stem,serial]=(o.link===undefined?/^(?:L|id)_(.+)_(\d+)$/:o.link)?.exec(id)??[];
    const fits=given!=null?pairOfAst(o.state?given.replace(/(?:([^>]*)\/)?\[\*\](start|end)/g,(m,at,s)=>(at??'root')+'_'+s):given,byRaw):
      stem==null?[]:pairsIn(stem,o.sep??'_',o.ends?{get:q=>byRaw.get(q.match(o.ends)?.[1])}:byRaw);
    const label=labels.find(l=>bareId(svg,l.getAttribute('data-id')??l.querySelector('[data-id]')?.getAttribute('data-id')??'')===id);
    out.edges.push(part('edge',null,el,[label],{path,markers:markersOf(el,path),fits,serial:Number(serial??id.match(/^edge-?(\d+)$/)?.[1]??order),id,
      ends:terminals.filter(t=>bareId(svg,t.getAttribute('data-id')??'')===id).flatMap(t=>[...t.querySelectorAll('text')])}));
  });
  // Version 12 does not say which connector a multiplicity belongs to.
  out.loose=terminals.filter(t=>!t.getAttribute('data-id'));
  out.edges.sort((a,b)=>a.serial-b.serial);
}

function scanSequence(svg,out) {
  const heads=[...svg.querySelectorAll('.participant[data-id],[data-et="participant"][data-id],.zenuml-participant[data-id]')];
  for(const el of heads){
    const raw=ast(el,'p')??el.getAttribute('data-id'),head=el.querySelector('.actor-top')?.closest('g')??el.querySelector('.zenuml-participant-top')??el;
    if(out.nodes.some(n=>n.raw===raw))continue;
    out.nodes.push(part('node',nameOf(raw),head,[...head.querySelectorAll('text')],{shape:contourOf(head),raw}));
  }
  // Version 12 lists the text before its line. Version 13 groups the two.
  let texts=[];
  for(const el of svg.querySelectorAll('.messageText,[data-et="message"],g.message,g.zenuml-message')){
    if(el.matches('.messageText')){if(!el.closest('g.message'))texts.push(el);continue}
    const group=el.matches('g'),m=ast(el,'m')?.replace(/#\d+$/,'').split('>');
    const path=group?el.querySelector('line,path'):el;
    if(path)out.edges.push(part('edge',null,el,group?[...el.querySelectorAll('.messageText,.zenuml-message-label')]:texts,
      {path,markers:[],from:nameOf(m?.[0]??el.getAttribute('data-from')),to:nameOf(m?.[1]??el.getAttribute('data-to'))}));
    texts=[];
  }
  for(const el of svg.querySelectorAll('[data-et="note"],.notes > g'))out.texts.push(el);
}
