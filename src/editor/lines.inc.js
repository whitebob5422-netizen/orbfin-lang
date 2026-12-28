// Every other kind of diagram. Pair the text on screen with the line it came
// from, and edit whole lines.
const kindPatterns=[[/^(flowchart|graph)\b/,'flowchart'],[/^swimlane/,'swimlane'],[/^sequenceDiagram/,'sequence'],[/^classDiagram/,'class'],[/^agentflow/,'agentflow'],[/^stateDiagram/,'state'],
  [/^erDiagram/,'er'],[/^usecase/,'usecase'],[/^requirement/,'requirement'],[/^C4/,'c4'],[/^architecture/,'architecture'],[/^block/,'block'],[/^eventmodeling/,'eventmodeling'],
  [/^packet/,'packet'],[/^railroad/,'railroad'],[/^treeView/,'treeview'],[/^gantt/,'gantt'],[/^timeline/,'timeline'],[/^kanban/,'kanban'],[/^journey/,'journey'],[/^gitGraph/,'gitgraph'],
  [/^mindmap/,'mindmap'],[/^quadrant/,'quadrant'],[/^ishikawa/,'ishikawa'],[/^venn/,'venn'],[/^wardley/,'wardley'],[/^cynefin/,'cynefin'],[/^pie/,'pie'],[/^xychart/,'xychart'],
  [/^radar/,'radar'],[/^sankey/,'sankey'],[/^treemap/,'treemap'],[/^zenuml/,'zenuml'],[/^(json|yaml)\b/,'json']];
function mermaidKind(source) {
  // Skip front matter, directives and comments.
  const body=source.replace(/^\s*---\n[\s\S]*?\n---\s*(?=\n)/,'').split('\n').find(l=>l.trim()&&!isComment(l))?.trim()??'';
  return kindPatterns.find(([re])=>re.test(body))?.[1]??'other';
}
const nested=['mindmap','ishikawa','treeview','treemap','kanban'];
const hasIds=['state','er','usecase','c4','architecture','requirement','agentflow','venn'];
// Kinds in which one name appears on several lines.
const repeated=['sankey','wardley','eventmodeling','railroad','gitgraph','requirement'];
// The line that connects two parts, for kinds with free connections.
const connections={
  state:(a,b)=>'  '+a+' --> '+b, er:(a,b)=>'  '+a+' ||--o{ '+b+' : "'+T('has')+'"', usecase:(a,b)=>'  '+a+' --> '+b, agentflow:(a,b)=>'  '+a+' --> '+b,
  block:(a,b)=>'  '+a+' --> '+b, c4:(a,b)=>'  Rel('+a+', '+b+', "'+T('uses')+'")', architecture:(a,b)=>'  '+a+':R --> L:'+b, requirement:(a,b)=>'  '+a+' - satisfies -> '+b, zenuml:(a,b)=>'  '+a+'->'+b+': '+T('New message')
};
// New lines for each kind. s is the source, l the line above, id its part.
const additions={
  zenuml:(s,l)=>{const w=freshId(s,'P'),a=l.match(/^\s*([\p{L}\p{N}_]+)\s*->/u)?.[1];return a?['  '+a+'->'+w+': '+T('New message')]:null},
  state:(s,l,id)=>{const w=freshId(s,'s');return ['  '+w+': '+T('New state'),...(id?['  '+id+' --> '+w]:[])]},
  er:(s,l,id)=>{const w=freshId(s,'T');return [...(id?['  '+id+' ||--o{ '+w+' : "'+T('has')+'"']:[]),'  '+w+'["'+T('New table')+'"] {','    int id PK','  }']},
  gantt:(s,l)=>{const p=l.match(/:\s*(?:(?:milestone|active|done|crit),\s*)*(\w+),/)?.[1];return ['  '+T('New task')+' :'+freshId(s,'n')+', '+(p?'after '+p:new Date().toISOString().slice(0,10))+', 3d']},
  timeline:()=>['  '+T('Period')+' : '+T('New event')], kanban:s=>['    '+freshId(s,'k')+'['+T('New card')+']'], journey:s=>['    '+T('New step')+': 3: '+(s.match(/:\s*\d+\s*:\s*([^,\n]+)/)?.[1].trim()??T('Person'))],
  gitgraph:()=>['  commit id: "'+T('New commit')+'"'], mindmap:(s,l)=>[(indentOf(l).length>2?indentOf(l):'    ')+T('New branch')], ishikawa:(s,l)=>[(indentOf(l).length>2?indentOf(l):'    ')+T('New cause')],
  radar:(s,l)=>{const n=l.match(/\{(.*)\}/)?.[1].split(',').length;return n?['  curve '+freshId(s,'c')+'["'+T('New series')+'"]{'+Array(n).fill(50).join(', ')+'}']:null},
  quadrant:()=>['  '+T('New item')+': [0.5, 0.5]'], pie:()=>['  "'+T('New item')+'" : 10'], treemap:(s,l)=>[(indentOf(l)||'  ')+'"'+T('New item')+'": 20'],
  cynefin:(s,l)=>/"/.test(l)?[indentOf(l)+'"'+T('New item')+'"']:null, wardley:()=>['component "'+T('New part')+'" [0.5, 0.5]'], usecase:s=>['  '+freshId(s,'U')+'("'+T('New use case')+'")'],
  treeview:(s,l)=>[l.replace(/[^│├└─\s].*$/,T('New file')).replace('└','├')], packet:()=>['+16: "'+T('New field')+'"'], sankey:(s,l,id,text)=>text?[text+',New item,100']:null,
  c4:(s,l,id)=>{const w=freshId(s,'n');return ['  System('+w+', "'+T('New system')+'", "")',...(id?['  Rel('+id+', '+w+', "'+T('uses')+'")']:[])]},
  block:s=>['  '+freshId(s,'n')+'["'+T('New part')+'"]'], architecture:(s,l)=>['  service '+freshId(s,'n')+'(server)['+T('New part')+']'+(l.match(/\sin\s\w+/)?.[0]??'')],
  agentflow:(s,l,id)=>{const w=freshId(s,'n');return ['  '+w+'["'+T('New part')+'"]@{ shape: task }',...(id?['  '+id+' --> '+w]:[])]},
  requirement:s=>['  element '+freshId(s,'part')+' {','    type: "'+T('New part')+'"','  }'], venn:s=>['  set '+freshId(s,'S')+'["'+T('New set')+'"]'],
  eventmodeling:s=>['tf '+String(Math.max(0,...[...s.matchAll(/^\s*tf\s+(\d+)/gm)].map(m=>+m[1]))+1).padStart(2,'0')+' evt NewEvent']
};
// The first and last bit of a packet field, and a shift of all later fields.
const packetBits=l=>{const m=l.match(/^\s*(\d+)(?:\s*-\s*(\d+))?\s*:/);return m&&[+m[1],+(m[2]??m[1])]};
const movePackets=(rows,from,by)=>rows.map((l,i)=>i>=from&&by&&packetBits(l)?l.replace(/^(\s*)(\d+)(?:(\s*-\s*)(\d+))?/,(_,s,a,d,b)=>s+(+a+by)+(b?d+(+b+by):'')):l);
const depthOf=line=>line.match(/^[\s│├└─]*/)[0].length;
const partId=line=>line.match(/^\s*[A-Z]\w+\((\w+),/)?.[1]??line.match(/^\s*(?:(?:service|group|junction|actor|set|element|\w*[rR]equirement|flow|state)\s+)?([\p{L}_][\p{L}\p{N}_]*)\s*(?:[[({:@]|$)/u)?.[1];
const headline=(line,type)=>/^\s*(title|y-axis|quadrant-\d|axis|section)\b/.test(line)&&!(type==='gantt'||type==='journey'||type==='timeline')||/^\s*title\b/.test(line)||(type==='xychart'?/^\s*xychart/:/^\s*x-axis/).test(line);

const lines=kind=>({
  parse:source=>({lines:source.split('\n'),source}),
  items(M,view) {
    const {nodes,clusters,edges,texts}=view.scene,used=new Map(),out=[],covered=new Set();
    const skip=['treeview','mindmap'].includes(kind)?1:0,entries=[];
    for(const t of texts)for(const el of t.el?[t.el]:t.part.labels)if(!entries.some(e=>e.el===el))entries.push({el,part:t.part??nodes.find(n=>n.el.contains(el))});
    // Read top to bottom in document order, the order of the source.
    entries.sort((a,b)=>a.el.compareDocumentPosition(b.el)&4?-1:1);
    for(const {el,part} of entries){
      const text=this.shown(el);
      if(!text||/^[\d.,:%/+-]+$/.test(text)&&kind!=='timeline'||kind==='er'&&/^(PK|FK|UK)$/.test(text))continue;
      const at=[];
      M.lines.forEach((l,i)=>{if(i>=skip&&!isComment(l)&&!/^\s*(style\s|classDef|dateFormat|axisFormat)/.test(l)&&wholeWord(text).test(l))at.push(i)});
      if(!at.length)continue;
      const n=used.get(text)??0;used.set(text,n+1);
      const line=['sankey','xychart'].includes(kind)?at[0]:at[Math.min(n,at.length-1)];
      out.push({key:{k:'line',line,text},el,part,line});covered.add(part);
    }
    for(const e of edges)if(e.target!=null&&!covered.has(e))out.push({key:{k:'wire',id:e.target},target:e.target,line:this.wire(M,e)});
    for(const n of [...clusters,...nodes])if(n.target!=null&&!covered.has(n))out.push({key:{k:'part',id:n.target},target:n.target,line:null});
    return out;
  },
  // The words of the source inside a caption that Mermaid has decorated.
  shown(el) {
    let s=el.textContent.replace(/\s+/g,' ').trim();
    if(kind==='pie'&&el.closest('.legend'))s=s.replace(/\s*\[[\d.,]+\]$/,'');
    if(kind==='sankey')s=[...el.childNodes].map(n=>n.textContent).join('\n').split('\n')[0].trim().replace(/\s*[\d.,]+$/,'');
    if(kind==='railroad')s=s.replace(/\s*=$/,'');
    return kind==='gitgraph'&&s==='main'?'':s;
  },
  wire(M,e) {
    const bare=s=>s?.startsWith('"')?JSON.parse(s.replace(/#\d+$/,'')):s,a=bare(e.from),b=bare(e.to),k=Number(e.target.match(/#(\d+)$/)?.[1]??1);
    if(a==null||b==null)return null;
    const at=M.lines.flatMap((l,i)=>{
      if(isComment(l)||!/--|->|\.\.|,|==/.test(l))return [];
      const p=l.indexOf(a),q=l.lastIndexOf(b);return p>=0&&q>=0&&p<q&&[a,b].every(s=>/^\[\*\]/.test(s)||wholeWord(s).test(l))?[i]:[];
    });
    return at[k-1]??null;
  },
  name:(M,key)=>key.text??'',
  rename(source,key,name) {
    name=name.trim().replace(/["\n]/g,' ');
    if(!name)return {source};
    const rows=source.split('\n'),all=repeated.includes(kind)||kind==='journey'&&this.person(rows[key.line],key.text),re=wholeWord(key.text,all?'g':'');
    return {source:rows.map((l,i)=>!isComment(l)&&(all&&i||i===key.line)?l.replace(re,()=>name):l).join('\n'),
      select:{...key,text:name},renamed:{[JSON.stringify(key.text)]:JSON.stringify(name),[key.text]:name}};
  },
  ascii:['sankey','eventmodeling','railroad','requirement','gitgraph'].includes(kind),
  person:(line,text)=>line.split(':').length>2&&line.split(':')[0].trim()!==text,
  column:(rows,text)=>(rows.find(l=>/^\s*x-axis/.test(l))?.match(/\[(.*)\]/)?.[1].split(',')??[]).findIndex(s=>s.trim().replace(/"/g,'')===text),
  segment:(line,text)=>kind==='timeline'?line.split(/\s+:\s+/).findIndex(s=>s.trim()===text):0,
  // The line after a statement and everything that belongs to it.
  end(rows,line) {
    let i=line+1;
    const until=test=>{while(i<rows.length&&!test(rows[i]))i++;return Math.min(rows.length,i+1)};
    if(/^\s*(flow|systemBoundary)\s/.test(rows[line]))return until(l=>l.trim()==='end');
    if(/\{\s*$/.test(rows[line]))return until(l=>l.trim()==='}');
    if(!nested.includes(kind))return i;
    const depth=depthOf(rows[line]);
    while(i<rows.length&&rows[i].trim()&&!isComment(rows[i])&&depthOf(rows[i])>depth)i++;
    return i;
  },
  remove(source,key) {
    const rows=source.split('\n');
    if(key.k==='wire')return null;
    if(kind==='xychart'){
      const n=this.column(rows,key.text);
      return n<0?null:{source:rows.map(l=>/^\s*(x-axis|bar|line)/.test(l)?l.replace(/\[(.*)\]/,(_,a)=>'['+a.split(',').filter((_,j)=>j!==n).join(',').trim()+']'):l).join('\n')};
    }
    if(kind==='packet'){
      // The fields after a removed one move up.
      const m=packetBits(rows[key.line]);
      return {source:movePackets(rows,key.line+1,m?m[0]-m[1]-1:0).filter((_,i)=>i!==key.line).join('\n')};
    }
    const n=this.segment(rows[key.line],key.text);
    if(kind==='architecture'&&/^\s*group\s/.test(rows[key.line])){
      const id=partId(rows[key.line]),up=rows[key.line].match(/\sin\s+\w+\s*$/)?.[0]??'';
      return {source:rows.filter((_,i)=>i!==key.line).map(l=>l.replace(new RegExp('\\sin\\s+'+escapeRegExp(id)+'\\s*$'),up)).join('\n')};
    }
    if(kind==='gantt'){
      // Tasks that waited for this one take over its start.
      const parts=rows[key.line].slice(rows[key.line].indexOf(':')+1).split(',').map(s=>s.trim()).filter(s=>!/^(milestone|active|done|crit|vert)$/.test(s)),id=/^[\w-]+$/.test(parts[0])&&parts.length>1&&!/^\d/.test(parts[0])?parts.shift():null,start=parts.length>1?parts[0]:'';
      if(id)return {source:rows.filter((_,i)=>i!==key.line).map(l=>l.replace(/(:|,)(\s*)after\s+([^,]+)(,?)/,(all,a,gap,ids,b)=>{
        const list=ids.trim().split(/\s+/),rest=list.filter(s=>s!==id);
        return rest.length===list.length?all:rest.length?a+gap+'after '+rest.join(' ')+b:start?a+gap+start+b:a===':'?a:b;
      })).join('\n')};
    }
    if(n>0){const a=rows[key.line].split(/\s+:\s+/);a.splice(n,1);return {source:splice(source,key.line,1,a.join(' : '))}}
    if(kind==='sankey')return {source:rows.filter(l=>isComment(l)||!l.split(',').map(s=>s.trim()).includes(key.text)).join('\n')};
    const relation=kind==='c4'&&/^\s*(Bi)?Rel/.test(rows[key.line])||/-->|--/.test(rows[key.line]);
    const id=relation?null:hasIds.includes(kind)?partId(rows[key.line]):kind==='wardley'?key.text:null,end=this.end(rows,key.line);let n2=0;
    const out=rows.filter((l,i)=>{
      if(i>=key.line&&i<end)return false;
      if(!id||!i||isComment(l)||!wholeWord(id).test(l)||!/->|--|,|-\s|evolve/.test(l))return true;
      n2++;return false;
    });
    return {source:out.join('\n'),say:n2?T('Also removed {n} connectors.',n2):''};
  },
  add(source,key) {
    const rows=source.split('\n');
    if(kind==='xychart')return {find:T('New month'),source:rows.map(l=>/^\s*x-axis/.test(l)?l.replace(/\]\s*$/,', "'+T('New month')+'"]'):/^\s*(bar|line)/.test(l)?l.replace(/([\d.]+)\s*\]\s*$/,'$1, $1]'):l).join('\n')};
    if(key&&this.segment(rows[key.line],key.text)>0)return {source:splice(source,key.line,1,rows[key.line]+' : '+T('New event')),find:T('New event')};
    const bits=kind==='packet'&&key&&packetBits(rows[key.line]);
    if(bits)return {source:splice(movePackets(rows,key.line+1,16).join('\n'),key.line+1,0,(bits[1]+1)+'-'+(bits[1]+16)+': "'+T('New field')+'"'),find:T('New field')};
    const tail=tailOf(source),line=key?.line??tail-1,added=additions[kind]?.(source,rows[line],key?partId(rows[line]):null,key?.text);
    if(!added)return null;
    let at=['block','architecture','c4','er','state','agentflow','requirement','eventmodeling','usecase'].includes(kind)?tail:this.end(rows,line);
    if(kind==='c4'){const u=rows.findIndex(l=>/^\s*Update/.test(l));if(u>=0)at=u}
    if(kind==='treeview'&&/└/.test(rows[line]))at=line;
    if(kind==='architecture'){const w=rows.findIndex(l=>/--/.test(l)&&!isComment(l));if(w>=0)at=w}
    const label=Object.values(newTexts()).find(s=>added.some(l=>l.includes(s)));
    return {source:splice(source,at,0,...added),find:label??'',target:added.map(partId).find(Boolean)};
  },
  joins:(key,hit)=>!!connections[kind]&&!!hit?.node,
  connect(source,a,b,from,to) {
    if(!connections[kind]||!from||!to||from===to||[from,to].some(t=>t[0]==='"'||t.includes('->')))return null;
    return {source:splice(source,tailOf(source),0,connections[kind](from,to)),select:a,say:T('Connected.')};
  },
  tools(M,key) {
    if(key.k==='part')return [];
    if(key.k==='wire')return [];
    const line=M.lines[key.line],name={label:T('Text'),icon:'text',rename:true};
    if(headline(line,kind)||kind==='journey'&&this.person(line,key.text))return [name];
    const block=kind==='er'&&/\{\s*$/.test(line),fixed=kind==='er'&&!block||kind==='state'&&/-->/.test(line)||kind==='c4'&&!/^\s*(Person|System|Container|Component)/.test(line)||connections[kind]&&/--|->/.test(line);
    return [name,...(additions[kind]&&!fixed?[{label:connections[kind]?T('Add next'):T('Add below'),icon:'plus',run:s=>this.add(s,key)}]:[]),
      ...(['mindmap','ishikawa'].includes(kind)?[{label:T('Extend'),icon:'right',run:s=>{const rows=s.split('\n');return {source:splice(s,this.end(rows,key.line),0,indentOf(rows[key.line])+'  '+T('New branch')),find:T('New branch')}}}]:[]),
      ...(block?[{label:T('Column'),icon:'plus',run:s=>{const c=freshId(s,'column');return {source:splice(s,this.end(s.split('\n'),key.line)-1,0,'    string '+c),find:c}}}]:[]),
      ...(['mindmap','ishikawa'].includes(kind)&&key.line===M.lines.findIndex((l,i)=>i>M.lines.findIndex(l=>/^\s*(mindmap|ishikawa)/.test(l))&&l.trim()&&!isComment(l))?[]:[{label:T('Delete'),icon:'delete',remove:true,run:s=>this.remove(s,key)}])];
  },
  adds(){return additions[kind]&&!['sankey','treeview','cynefin','radar'].includes(kind)?[{label:T('Item'),icon:'plus',run:s=>this.add(s)}]:[]},
  handles(M,key,hit) {
    if(!this.joins(key,hit))return [];
    const next=this.tools(M,key).find(t=>t.icon==='plus');
    return ['n','e','s','w'].map(at=>({at,connect:true,label:T(next?'Press to add. Pull to a part to connect.':'Pull to a part to connect.'),run:next?.run??(s=>({source:s,select:key,say:T('Pull to a part to connect.')}))}));
  }
});
