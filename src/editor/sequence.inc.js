// Sequence diagrams. Order carries meaning, so parts move by swapping lines.
const sequence={
  parse(source) {
    const M={actors:[],messages:[],notes:[],lines:source.split('\n')},seen=new Map();
    const see=id=>{
      if(!seen.has(id)){const a={id,label:id,line:null,type:'participant'};seen.set(id,a);M.actors.push(a)}
      return seen.get(id);
    };
    M.lines.forEach((raw,line)=>{
      const s=raw.trim();let m;
      if(/^(%%|sequenceDiagram|autonumber|(loop|alt|else|opt|par|and|end|rect|activate|deactivate|box|title|critical|break|option)\b)/.test(s))return;
      if(m=s.match(/^(?:create\s+)?(participant|actor)\s+(.+?)(?:\s+as\s+(.+))?$/)){Object.assign(see(m[2]),{type:m[1],label:readLabel(m[3]??m[2]),line});return}
      if(m=s.match(/^note\s+(over|left of|right of)\s+([^:]+?)\s*:\s*(.*)$/i)){
        const who=m[2].split(',').map(x=>x.trim());who.forEach(see);
        M.notes.push({line,i:M.notes.length,head:raw.slice(0,raw.indexOf(':')+1),who,text:readLabel(m[3])});return;
      }
      if(m=s.match(/^([^:]+?)\s*(<<-->>|<<->>|-->>|->>|-->|->|--x|-x|--\)|-\))\s*([+-]?)\s*([^:]+?)\s*:\s*(.*)$/)){
        see(m[1]);see(m[4]);
        M.messages.push({line,i:M.messages.length,from:m[1],to:m[4],arrow:m[2],active:m[3],text:readLabel(m[5])});
      }
    });
    return M;
  },
  items(M) {
    const targets=pairs(M.messages),nth=new Map();
    return [...M.messages.map((m,i)=>({key:{k:'message',i},target:targets[i],line:m.line})),
      ...M.actors.map(a=>({key:{k:'actor',id:a.id},target:a.id,line:a.line})),
      ...M.notes.map((n,i)=>{const c=(nth.get(n.text)??0)+1;nth.set(n.text,c);return {key:{k:'note',i},text:n.text,nth:c,line:n.line}})];
  },
  at:(M,key)=>key.k==='actor'?M.actors.find(a=>a.id===key.id):M[key.k==='message'?'messages':'notes'][key.i],
  name(M,key){const x=this.at(M,key);return x?.label??x?.text},
  text:s=>s.replace(/;/g,'#59;').replace(/\n/g,'<br/>').trim()||' ',
  put(source,i,change) {
    const M=this.parse(source),m=change(M.messages[i]);
    return splice(source,m.line,1,indentOf(M.lines[m.line])+m.from+m.arrow+m.active+m.to+': '+this.text(m.text));
  },
  rename(source,key,name) {
    const x=this.at(this.parse(source),key);
    if(key.k==='message')return {source:this.put(source,key.i,m=>({...m,text:name}))};
    if(key.k==='note')return {source:splice(source,x.line,1,x.head+' '+this.text(name)),renamed:{[JSON.stringify(x.text)]:JSON.stringify(name)}};
    if(!name.trim())return {source};
    const out=this.declare(source),a=this.at(this.parse(out),key);
    return {source:splice(out,a.line,1,indentOf(out.split('\n')[a.line])+a.type+' '+key.id+' as '+this.text(name))};
  },
  // Write out every participant, so that their order can be edited.
  declare(source) {
    const M=this.parse(source);
    if(M.actors.every(a=>a.line!==null))return source;
    const rows=M.lines.filter((_,i)=>!M.actors.some(a=>a.line===i));
    rows.splice(rows.findIndex(l=>/^\s*sequenceDiagram/.test(l))+1,0,...M.actors.map(a=>a.line===null?'  participant '+a.id:M.lines[a.line]));
    return rows.join('\n');
  },
  addActor(source,id) {
    const s=this.declare(source),M=this.parse(s),a=M.actors.find(x=>x.id===id)??M.actors.at(-1),w=freshId(s,'p');
    const at=(a?.line??M.lines.findIndex(l=>/^\s*sequenceDiagram/.test(l)))+1;
    return {source:splice(s,at,0,'  participant '+w+' as '+T('New participant')),select:{k:'actor',id:w},edit:true};
  },
  addMessage(source,i,from,to) {
    const M=this.parse(source),p=i===null?null:M.messages[i],at=p?p.line+1:tailOf(source);
    from??=p?.from??M.actors[0]?.id;to??=p?.to??(M.actors[1]??M.actors[0])?.id;
    if(!from)return {...this.addActor(source),say:T('Added a participant first.')};
    const out=splice(source,at,0,(p?indentOf(M.lines[p.line]):'  ')+from+'->>'+to+': '+T('New message'));
    return {source:out,select:{k:'message',i:this.parse(out).messages.findIndex(m=>m.line===at)},edit:true};
  },
  addNote(source,key) {
    const M=this.parse(source),x=this.at(M,key),message=key.k==='message',at=message?x.line+1:tailOf(source);
    const who=message?x.from===x.to?x.from:x.from+','+x.to:key.id;
    const out=splice(source,at,0,(message?indentOf(M.lines[x.line]):'  ')+'Note over '+who+': '+T('Memo'));
    return {source:out,select:{k:'note',i:this.parse(out).notes.findIndex(n=>n.line===at)},edit:true};
  },
  joins:key=>key.k==='actor',
  connect(source,a,b){return a.k==='actor'&&b.k==='actor'?this.addMessage(source,null,a.id,b.id):null},
  reconnect(source,i,end,key) {
    if(key.k!=='actor')return null;
    const before=pairs(this.parse(source).messages)[i],out=this.put(source,i,m=>({...m,[end==='a'?'from':'to']:key.id}));
    return {source:out,select:{k:'message',i},renamed:{[before]:pairs(this.parse(out).messages)[i]}};
  },
  remove(source,key) {
    const M=this.parse(source),x=this.at(M,key);
    if(key.k!=='actor')return {source:splice(source,x.line,1)};
    const gone=[...M.messages.filter(m=>m.from===key.id||m.to===key.id),...M.notes.filter(n=>n.who.includes(key.id))].map(q=>q.line);
    const activation=new RegExp('^\\s*(activate|deactivate|destroy)\\s+'+escapeRegExp(key.id)+'\\s*$');
    const rows=this.declare(source).split('\n'),D=this.parse(rows.join('\n')),cut=new Set([D.actors.find(a=>a.id===key.id).line,
      ...D.messages.filter(m=>m.from===key.id||m.to===key.id).map(m=>m.line),...D.notes.filter(n=>n.who.includes(key.id)).map(n=>n.line)]);
    return {source:rows.filter((l,i)=>!cut.has(i)&&!activation.test(l)).join('\n'),say:gone.length?T('Also removed {n} messages and notes.',gone.length):''};
  },
  swap(source,key,step) {
    const s=key.k==='actor'?this.declare(source):source,M=this.parse(s),list=key.k==='actor'?M.actors:M.messages;
    const i=key.k==='actor'?list.findIndex(a=>a.id===key.id):key.i,other=list[i+step];
    if(!other)return null;
    const rows=s.split('\n'),a=list[i].line,b=other.line;[rows[a],rows[b]]=[rows[b],rows[a]];
    return {source:rows.join('\n'),select:key.k==='actor'?key:{k:'message',i:i+step}};
  },
  tools(M,key) {
    const name={label:T('Text'),icon:'text',rename:true},remove={label:T('Delete'),icon:'delete',remove:true,run:s=>sequence.remove(s,key)};
    const note={label:T('Memo'),icon:'note',run:s=>sequence.addNote(s,key)};
    if(key.k==='note')return [name,remove];
    if(key.k==='actor'){
      const i=M.actors.findIndex(a=>a.id===key.id);
      return [name,{label:T('Add beside'),icon:'plus',run:s=>sequence.addActor(s,key.id)},
        {label:T('Left'),icon:'left',disabled:i===0,run:s=>sequence.swap(s,key,-1)},{label:T('Right'),icon:'right',disabled:i===M.actors.length-1,run:s=>sequence.swap(s,key,1)},
        {label:T('Look'),icon:'person',items:[['participant','Box','box'],['actor','Person','person']].map(([type,label,icon])=>({label:T(label),icon,on:M.actors[i]?.type===type,run:s=>{
          const out=sequence.declare(s),a=sequence.at(sequence.parse(out),key);
          return {source:splice(out,a.line,1,out.split('\n')[a.line].replace(/participant|actor/,type)),select:key};
        }}))},note,remove];
    }
    const put=change=>s=>({source:sequence.put(s,key.i,change),select:key}),now=M.messages[key.i]?.arrow;
    return [name,{label:T('Add below'),icon:'plus',run:s=>sequence.addMessage(s,key.i)},
      {label:T('Reverse'),icon:'flip',run:s=>{
        const out=put(m=>({...m,from:m.to,to:m.from}))(s);
        return {...out,renamed:{[pairs(sequence.parse(s).messages)[key.i]]:pairs(sequence.parse(out.source).messages)[key.i]}};
      }},
      {label:T('Line'),icon:'dash',items:[['->>','Solid'],['-->>','Dashed (reply)'],['-)','Does not wait'],['-x','Lost']].map(([arrow,label])=>({label:T(label),on:now===arrow,run:put(m=>({...m,arrow}))}))},
      {label:T('Up'),icon:'up',disabled:!key.i,run:s=>sequence.swap(s,key,-1)},{label:T('Down'),icon:'down',disabled:key.i===M.messages.length-1,run:s=>sequence.swap(s,key,1)},note,remove];
  },
  adds:()=>[{label:T('Participant'),icon:'box',run:s=>sequence.addActor(s)},{label:T('Message'),icon:'right',run:s=>sequence.addMessage(s,null)}],
  handles(M,key) {
    if(key.k==='message')return [{at:'below',label:T('Add below'),run:s=>sequence.addMessage(s,key.i)}];
    if(key.k!=='actor')return [];
    return [{at:'e',label:T('Add beside'),run:s=>sequence.addActor(s,key.id)},{at:'s',arrow:true,connect:true,label:T('Pull to a participant to add a message.'),run:s=>{
      const M=sequence.parse(s),i=M.actors.findIndex(a=>a.id===key.id);
      return sequence.addMessage(s,null,key.id,(M.actors[i+1]??M.actors[i-1]??M.actors[i]).id);
    }}];
  }
};
