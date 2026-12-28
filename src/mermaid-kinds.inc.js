// One entry for each diagram type of Mermaid.
//   role   the start of aria-roledescription
//   move   positions are free, so a part may be moved. Elsewhere a position
//          stands for an order, a date or a value and stays where it is.
//   scan   collect nodes, clusters and connectors
//   stretch  connectors keep their curve and only follow their ends
//   direct   connectors are straight from one part to the other
// A shape that is not a box, such as a slice of a pie, sets pin. A leader then
// ends on the shape itself instead of the edge of its bounding box.
const all=(root,css)=>[...root.querySelectorAll(css)];
const node=(out,target,el,labels,more={})=>{if(el)out.nodes.push(part('node',target,el,labels,{shape:contourOf(el),...more}))};
const group=(out,target,el,labels,more={})=>{if(el)out.clusters.push(part('group',target,el,labels,{shape:el,...more}))};
const wire=(out,path,labels=[],more={})=>out.edges.push(part('edge',null,path,labels,{path,markers:[],ends:[],fits:[],...more}));
const nextOf=(el,css)=>{for(let e=el.nextElementSibling;e;e=e.nextElementSibling)if(e.matches(css))return e;return null};
const graph=o=>({move:true,scan:(svg,out,kind)=>scanGraph(svg,out,kind,o)});
const direct='.label,:scope > text';

const diagramKinds={
  swimlane:{role:/^swimlane/,scan:(svg,out,kind)=>scanGraph(svg,out,kind,{id:/^flowchart-(.+)-\d+$/})},
  flowchart:{role:/^flowchart/,...graph({id:/^flowchart-(.+)-\d+$/})},
  agentflow:{role:/^agentflow/,...graph({id:/^agentflow-(.+)-\d+$/})},
  sequence:{role:/^sequence/,scan:scanSequence},
  zenuml:{role:/^zenuml/,scan:scanSequence},
  class:{role:/^class/,move:true,scan(svg,out,kind){
    scanGraph(svg,out,kind,{id:/^classId-(.+)-\d+$/,title:el=>{const t=all(el,'.label-group,.title');return t.length?t:all(el,direct).slice(0,1)}});
    for(const n of out.nodes)out.texts.push(...all(n.el,'.member,.members-group > .label,.methods-group > .label'));
  }},
  state:{role:/^state/,move:true,scan(svg,out,kind){
    scanGraph(svg,out,kind,{id:/^state-(.+)-\d+$/,state:true,link:null,more:(el,raw)=>
      // The source writes [*] for both ends. Notes have no id at all.
      /_(?:start|end)$/.test(raw)&&el.querySelector('.state-start,.state-end,circle,.outer-path')&&!el.textContent.trim()?{alias:'[*]'}:
      el.matches('.statediagram-note')?{target:null}:{}});
    const rank=n=>n.raw==='root_start'?0:n.raw==='root_end'?1:2;
    out.nodes=out.nodes.map((n,i)=>[rank(n),i,n]).sort((a,b)=>a[0]-b[0]||a[1]-b[1]).map(q=>q[2]);
  }},
  er:{role:/^er$/,...graph({id:/^entity-(.+)-\d+$/,title:el=>el.querySelector('.name')??el.querySelector(direct),link:/^id_(entity-.+-\d+_entity-.+-\d+)_(\d+)$/,ends:/^entity-(.+)-\d+$/})},
  usecase:{role:/^usecase/,...graph({id:/^usecase-(.+)$/,link:null,more:el=>el.matches('.usecase-actor')?{flat:true}:{}})},
  requirement:{role:/^requirement/,...graph({link:/^(.+)-(\d+)$/,sep:'-',title:el=>all(el,'.label').find(l=>!/^<</.test(l.textContent.trim()))})},
  block:{role:/^block/,...graph({link:/^\d+-(.+)$/,sep:'-',edges:'.block > path.flowchart-link'})},
  c4:{role:/^c4/i,move:true,direct:true,scan(svg,out,kind){
    scanGraph(svg,out,kind,{title:el=>el.querySelector('.c4-name'),more:el=>el.matches('.c4-person,.c4-external_person')?{flat:true}:{}});
    // Version 12 lists each line and then its captions, without a group.
    const boundaries=all(svg,'.c4-boundary');
    for(const g of boundaries)group(out,null,g,[g.querySelector('.c4-boundary-label')],{shape:g.querySelector('rect'),titles:[...g.children].slice(1),raw:g.getAttribute('data-id')});
    if(!boundaries.length)for(const r of all(svg,'g > rect'))if(!r.closest('.node,.edgeLabel')&&r.parentNode.querySelector(':scope > text')&&!r.parentNode.querySelector(':scope > line,:scope > path'))
      group(out,null,r.parentNode,[r.parentNode.querySelector(':scope > text')],{shape:r,titles:[...r.parentNode.children].filter(e=>e!==r)});
    const byRaw=rawMap(out);
    for(const el of all(svg,'.c4-rel'))wire(out,el,[el.parentNode.querySelector('.edgeLabel')],{markers:markersOf(el,el),fits:pairOfAst(relationOf(el)??'',byRaw)});
    if(!out.edges.length)for(const el of all(svg,'g > line,g > path'))if(!el.closest('.node,defs,marker,symbol')&&!el.closest('.c4-boundary')){
      const labels=[];
      for(let t=el.nextElementSibling;t?.tagName==='text';t=t.nextElementSibling)labels.push(t);
      wire(out,el,labels);
    }
  }},
  architecture:{role:/^architecture/,move:true,scan(svg,out){
    const raw=(el,k)=>el?.getAttribute('data-id')?.replace(k+':','')??bareId(svg,el?.id??'').replace(new RegExp('^(?:'+k+'|node)-'),'');
    for(const el of all(svg,'.architecture-service')){
      const id=raw(el,'service'),label=all(el,'text').find(t=>t.closest('svg')===svg);
      // The icon carries the connectors. The name stands below it.
      const icon=el.querySelector('svg rect')??all(el,'rect').find(r=>r.getAttribute('width')>=40)??el.querySelector('path');
      node(out,nameOf(id),el,[label],{shape:icon,raw:id,within:true});
    }
    for(const el of all(svg,'.architecture-junction')){
      const id=raw(el.hasAttribute('data-id')?el:el.querySelector('[id]'),'junction');
      if(id)node(out,nameOf(id),el,[],{raw:id,dot:true});
    }
    for(const r of all(svg,'.architecture-groups rect.node-bkg')){
      const g=r.closest('.architecture-group'),id=raw(g??r,'group'),after=g?null:r.nextElementSibling;
      const titles=g?[...g.children].filter(e=>e!==r):after?.tagName==='g'?[after]:[];
      group(out,nameOf(id),g??r,[titles.flatMap(t=>t.tagName==='text'?[t]:all(t,'text')).find(t=>t.closest('svg')===svg)],{shape:r,rects:[r],titles,raw:id});
    }
    const byRaw=rawMap(out);
    for(const el of all(svg,'.architecture-edges path.edge')){
      const id=bareId(svg,el.id).match(/^L_(.+)_\d+$/)?.[1],given=relationOf(el);
      const label=[...el.parentNode.children].find(e=>e.tagName==='g'&&e.textContent.trim());
      wire(out,el,[label],{markers:all(el.parentNode,':scope > .arrow'),fits:given!=null?pairOfAst(given,byRaw):id?pairsIn(id,'_',byRaw):[]});
    }
  }},
  mindmap:{role:/^mindmap/,move:true,stretch:true,scan(svg,out){
    for(const el of all(svg,'g.mindmap-node'))node(out,null,el,[el.querySelector('.mindmap-node-label')??el.querySelector('.label')],{raw:bareId(svg,el.id).match(/^node_(\d+)$/)?.[1]});
    const byRaw=rawMap(out);
    for(const el of all(svg,'.edgePaths path[data-id],.mindmap-edges path.edge')){
      const id=el.getAttribute('data-id').match(/^edge_(\d+_\d+)$/)?.[1];
      wire(out,el,[],{fits:id?pairsIn(id,'_',byRaw):[]});
    }
  }},
  kanban:{role:/^kanban/,scan(svg,out){
    const raw=el=>el.getAttribute('data-id')?.replace(/^n:/,'')??bareId(svg,el.id);
    for(const el of all(svg,'.items g.node'))node(out,nameOf(raw(el)),el,[el.querySelector('.label')]);
    for(const el of all(svg,'.sections g.cluster'))group(out,nameOf(raw(el)),el,[el.querySelector('.cluster-label')],{shape:el.querySelector('rect')});
  }},
  eventmodeling:{role:/^eventmodeling/,scan(svg,out){
    for(const el of all(svg,'g.em-box')){
      node(out,null,el,[el.querySelector('b')??el.querySelector('text')]);
      out.texts.push(...all(el,'code'));
    }
    for(const el of all(svg,'g.em-swimlane'))group(out,null,el,[el.querySelector('text')],{shape:el.querySelector('rect')});
    for(const el of all(svg,'path.em-relation'))wire(out,el);
  }},
  packet:{role:/^packet/,scan(svg,out){
    for(const el of all(svg,'.packetBlock'))node(out,null,el,[nextOf(el,'.packetLabel')]);
  }},
  railroad:{role:/^railroad/,scan(svg,out){
    for(const el of all(svg,'.railroad-terminal,.railroad-nonterminal,.railroad-special'))node(out,null,el,[el.querySelector('text')]);
    for(const el of all(svg,'g.railroad-rule')){
      const label=el.querySelector('.railroad-rule-name');
      group(out,null,el,[label],{name:(label?.textContent??'').replace(/\s*(?:::=|=|<-)?\s*$/,'')});
    }
  }},
  treeview:{role:/^treeview/i,scan(svg,out){
    for(const el of all(svg,'.treeView-node-label'))node(out,null,el,[el],{shape:null});
  }},
  json:{role:/^(?:json|yaml)/,scan(svg,out){
    // A row is named by its path. A box repeats the key it belongs to.
    for(const el of all(svg,'g.json-row'))node(out,nameOf(el.getAttribute('data-id')),el,[el.querySelector('.json-key')]);
    for(const el of all(svg,'g.json-box')){
      const id=el.getAttribute('data-id');
      group(out,id==='$'?'$':null,el,[el.querySelector('.json-header')],{shape:el.querySelector('.json-box-outline')});
    }
  }},
  gantt:{role:/^gantt/,scan(svg,out){
    for(const el of all(svg,'rect.task')){
      const id=el.getAttribute('data-id')??bareId(svg,el.id);
      const label=svg.ownerDocument.getElementById(el.id&&el.id+'-text')??all(svg,'text.taskText,text.taskTextOutsideRight,text.taskTextOutsideLeft').find(t=>t.getAttribute('data-id')===id);
      // Mermaid numbers a task without an id by itself.
      node(out,/^task\d+$/.test(id)&&label?null:nameOf(id),el,[label],{turned:el.matches('.milestone')});
    }
  }},
  timeline:{role:/^timeline/,scan(svg,out){
    const wrapped=el=>el.closest('.taskWrapper,.eventWrapper');
    for(const el of all(svg,'.timeline-node').sort((a,b)=>!!wrapped(a)-!!wrapped(b)))node(out,null,el,[el.querySelector('text')]);
  }},
  journey:{role:/^journey/,scan(svg,out){
    const label=el=>el.parentNode.querySelector(':scope > .task-label,:scope > .section-label')??nextOf(el,'switch')?.querySelector('foreignObject,text')??nextOf(el,'text');
    for(const el of all(svg,'rect.task,g.task > rect'))node(out,null,el,[label(el)]);
    for(const el of all(svg,'rect.journey-section,g.journey-section > rect'))group(out,null,el,[label(el)]);
  }},
  gitgraph:{role:/^gitgraph/i,scan(svg,out){
    const labels=all(svg,'.commit-labels .commit-label');
    let last=null,order=0;
    for(const el of all(svg,'.commit-bullets .commit')){
      const g=el.closest('.commit-bullet'),id=g?.getAttribute('data-id')??el.getAttribute('class').match(/^commit (?:commit-\S+ )*(.+?) commit(?:\d|-)/)?.[1];
      if(!id||id===last)continue;
      last=id;order++;
      // An omitted id is random, so count: commit#3 is the third commit.
      const auto=/^\d+-[0-9a-f]{7}$/.test(id),label=labels.find(t=>t.textContent.trim()===id);
      node(out,auto?'commit'+(order>1?'#'+order:''):nameOf(id),g??el,[label]);
    }
    for(const el of all(svg,'.branchLabelBkg')){
      const label=nextOf(el,'.branchLabel');
      node(out,nameOf(tidy(label?.textContent??'')||'branch'),el,[label]);
    }
    for(const el of all(svg,'.commit-arrows path.arrow'))wire(out,el);
  }},
  quadrant:{role:/^quadrant/,scan(svg,out){
    for(const el of all(svg,'g.data-point'))node(out,null,el,[el.querySelector('text')]);
    all(svg,'g.quadrant').forEach((el,i)=>group(out,'quadrant-'+(i+1),el,[el.querySelector('text')],{shape:el.querySelector('rect')}));
  }},
  ishikawa:{role:/^ishikawa/,scan(svg,out){
    for(const el of all(svg,'.ishikawa-head-group,.ishikawa-label-group,.ishikawa-sub-group > .ishikawa-label'))
      node(out,null,el,[el.matches('text')?el:el.querySelector('text')]);
  }},
  venn:{role:/^venn/,scan(svg,out){
    const areas=all(svg,'.venn-area'),sets=areas.filter(a=>a.matches('.venn-circle')).map(a=>a.getAttribute('data-venn-sets'));
    // The names of the sets are joined with _, which a name may contain too.
    const split=(s,from=0)=>{
      if(!s)return [];
      for(let i=0;i<sets.length;i++)if(s===sets[i]||s.startsWith(sets[i]+'_')){
        const rest=split(s.slice(sets[i].length+1));
        if(rest)return [i,...rest];
      }
      return null;
    };
    for(const el of areas){
      const own=el.getAttribute('data-venn-sets'),ids=split(own);
      node(out,el.matches('.venn-circle')||!ids?nameOf(own):nameOf(ids.sort((a,b)=>a-b).map(i=>sets[i]).join(',')),el,[el.querySelector('text')],{shape:el.querySelector('path'),pin:'area'});
    }
  }},
  wardley:{role:/^wardley/,scan(svg,out){
    for(const el of all(svg,'.wardley-node')){
      const dot=all(el,'circle,rect').at(-1);
      node(out,null,el,[el.querySelector('.wardley-node-label')],{shape:dot??null,port:dot,raw:ast(el,'node')});
    }
    const byRaw=rawMap(out);
    for(const el of all(svg,'.wardley-link'))wire(out,el,[],{fits:pairOfAst(relationOf(el)??'',byRaw)});
  }},
  cynefin:{role:/^cynefin/,scan(svg,out){
    for(const el of all(svg,'.cynefin-items > g'))node(out,null,el,[el.querySelector('text')]);
    const labels=all(svg,'.cynefinDomainLabel');
    const names=['complex','complicated','chaotic','clear'];
    all(svg,'rect.cynefinDomain').forEach((el,i)=>group(out,el.getAttribute('data-id')??names[i],el,[labels[i]]));
    const middle=svg.querySelector('.cynefinConfusion');
    if(middle)group(out,'confusion',middle,[labels[4]]);
  }},
  pie:{role:/^pie/,scan(svg,out){
    const slices=all(svg,'.pieCircle'),fill=el=>el&&el.ownerDocument.defaultView.getComputedStyle(el).fill;
    for(const g of all(svg,'g.legend')){
      const text=g.querySelector('text'),id=g.getAttribute('data-id'),box=g.querySelector('rect');
      // Slices follow their size, not the source. Without an id, match colors.
      const i=slices.findIndex(s=>id!==null?s.getAttribute('data-id')===id:fill(s)===fill(box));
      const slice=i<0?null:slices.splice(i,1)[0];
      // A share below 1% is not drawn. Its entry in the legend stands for it.
      node(out,null,slice??g,[text],{name:text.textContent.replace(/\s*\[[^[\]]*\]\s*$/,''),...(slice?{pin:'area'}:{})});
    }
  }},
  xychart:{role:/^xychart/,scan(svg,out){
    // The categories are on whichever axis has one label for every bar.
    const axes=['.bottom-axis','.left-axis','.top-axis','.right-axis'].map(css=>all(svg,css+' .label text'));
    const count={bar:0,line:0};
    const series=all(svg,'.plot > g').filter(g=>/^(?:bar|line)-plot/.test(g.getAttribute('class')));
    const pointsOf=el=>[...(el.getAttribute('d')??'').matchAll(/[ML]\s*(-?[\d.]+(?:e-?\d+)?)[\s,]+(-?[\d.]+(?:e-?\d+)?)/gi)].map(m=>[+m[1],+m[2]]);
    for(const g of series){
      const line=g.getAttribute('class').startsWith('line'),path=line&&g.querySelector('path');
      const items=line?path?pointsOf(path).map(point=>({el:path,point})):[]:all(g,'rect').map(el=>({el}));
      const wide=new Set(items.map(q=>q.point?.[0]??Math.round(+q.el.getAttribute('x')))).size>1;
      const labels=axes.filter((a,i)=>a.length===items.length&&(items.length<2||wide===(i===0||i===2)))[0];
      items.forEach(({el,point},i)=>{
        const word=line?'line':'bar',k=++count[word];
        node(out,labels?null:word+(k>1?'#'+k:''),el,labels?[labels[i]]:[],point?{point,shape:null}:{});
      });
    }
  }},
  radar:{role:/^radar/,scan(svg,out){
    all(svg,'.radarLegendText').forEach((t,i)=>node(out,null,svg.querySelector('.radarCurve-'+i),[t],{pin:'line'}));
  }},
  sankey:{role:/^sankey/,scan(svg,out){
    const labels=all(svg,'.node-labels text');
    all(svg,'.nodes .node').forEach((el,i)=>{
      const raw=ast(el,'node'),text=labels[i]?.textContent??'';
      // The amount stands on a line of its own below the name.
      node(out,null,el,[labels[i]],{name:raw??text.split('\n')[0],raw});
    });
    const byRaw=rawMap(out);
    for(const el of all(svg,'.links .link'))wire(out,el.querySelector('path'),[],{fits:pairOfAst(relationOf(el)??'',byRaw)});
  }},
  treemap:{role:/^treemap/,scan(svg,out,kind,source){
    // A narrow box shows only the start of its name. Look for the one name in
    // the source that is not on the drawing.
    const shown=new Set(all(svg,'.treemapLabel,.treemapSectionLabel').map(t=>t.textContent.trim()));
    const hidden=[...source.matchAll(/^\s*"((?:\\.|[^"\\])*)"/gm)].map(m=>m[1]).filter(s=>!shown.has(s));
    const full=(el,label)=>{
      const text=label?.textContent.trim()??'',cut=text.match(/^(.*?)\s*(?:\.\.\.|…)$/),fits=cut?hidden.filter(s=>s.startsWith(cut[1])):[];
      return ast(el,'node')?.split('/').at(-1)??(fits.length===1?fits[0]:text);
    };
    for(const el of all(svg,'.treemapLeafGroup')){
      const label=el.querySelector('.treemapLabel');
      node(out,null,el,[label],{shape:el.querySelector('rect'),name:full(el,label)});
    }
    for(const el of all(svg,'g.treemapSection')){
      const label=el.querySelector('.treemapSectionLabel');
      if(label?.textContent.trim())group(out,null,el,[label],{shape:el.querySelector('rect.treemapSection'),name:full(el,label)});
    }
  }}
};
