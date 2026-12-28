// Class diagrams.
const relationLine=/^([\p{L}\p{N}_]+)\s*("[^"]*")?\s*(<\|--|--\|>|<\|\.\.|\.\.\|>|\*--|--\*|o--|--o|<--|-->|<\.\.|\.\.>|--|\.\.)\s*("[^"]*")?\s*([\p{L}\p{N}_]+)\s*(?::\s*(.*))?$/u;
const classes={
  parse(source) {
    const M={classes:{},relations:[],lines:source.split('\n')};let open=null;
    const see=(id,line)=>M.classes[id]??={id,label:id,line:null,first:line,attributes:[],methods:[],end:null};
    const member=(c,line,text,head)=>{
      if(/^<<.*>>$/.test(text))c.kind={line,text:text.slice(2,-2)};
      else (/\(/.test(text)?c.methods:c.attributes).push({line,text,head});
    };
    M.lines.forEach((raw,line)=>{
      const s=raw.trim();let m;
      if(!s||/^(%%|classDiagram|(direction|style|note|namespace|classDef|cssClass)\s)/.test(s))return;
      if(open){if(s==='}'){open.end=line;open=null}else member(open,line,s,indentOf(raw));return}
      if(m=s.match(/^class\s+([\p{L}\p{N}_]+)(~[^~]*~)?\s*(?:\["([^"]*)"\])?\s*(:::[\w-]+)?\s*(\{)?\s*(\})?$/u)){
        const c=see(m[1],line);c.line=line;
        if(m[3])c.label=readLabel(m[3]);
        if(m[5]&&!m[6]){open=c;c.body=true}
        return;
      }
      if(m=s.match(/^<<(.+)>>\s+([\p{L}\p{N}_]+)$/u)){see(m[2],line).kind={line,text:m[1]};return}
      if(m=s.match(relationLine)){
        see(m[1],line);see(m[5],line);
        M.relations.push({line,i:M.relations.length,from:m[1],fromCount:m[2]??'',arrow:m[3],toCount:m[4]??'',to:m[5],text:readLabel(m[6]??'')});return;
      }
      if(m=s.match(/^([\p{L}\p{N}_]+)\s*:\s*(.+)$/u))member(see(m[1],line),line,m[2],indentOf(raw)+m[1]+' : ');
    });
    return M;
  },
  items(M) {
    const targets=pairs(M.relations);
    return [...M.relations.map((r,i)=>({key:{k:'relation',i},target:targets[i],line:r.line})),
      ...Object.values(M.classes).flatMap(c=>[...[...c.attributes.map((a,i)=>['attributes',a,i]),...c.methods.map((a,i)=>['methods',a,i])]
        .map(([n,a,i],row)=>({key:{k:'member',id:c.id,n,i},owner:c.id,row,line:a.line})),{key:{k:'class',id:c.id},target:c.id,line:c.line??c.first}])];
  },
  at:(M,key)=>key.k==='relation'?M.relations[key.i]:key.k==='member'?M.classes[key.id]?.[key.n][key.i]:M.classes[key.id],
  name(M,key){const x=this.at(M,key);return key.k==='class'?x?.label:x?.text},
  put(source,i,change) {
    const M=this.parse(source),r=change(M.relations[i]);
    return splice(source,r.line,1,indentOf(M.lines[r.line])+r.from+(r.fromCount&&' '+r.fromCount)+' '+r.arrow+(r.toCount&&' '+r.toCount)+' '+r.to+(r.text?' : '+r.text.replace(/\n/g,' '):''));
  },
  declare(source,id){const c=this.parse(source).classes[id];return c.line===null?splice(source,c.first,0,'  class '+id):source},
  rename(source,key,name) {
    name=name.trim();
    if(key.k==='relation')return {source:this.put(source,key.i,r=>({...r,text:name}))};
    if(!name)return {source};
    if(key.k==='member'){const m=this.at(this.parse(source),key);return {source:splice(source,m.line,1,m.head+name.replace(/[{}\n]/g,' '))}}
    const out=this.declare(source,key.id),{line}=this.parse(out).classes[key.id],row=out.split('\n')[line],label='["'+name.replace(/"/g,"'").replace(/\n/g,' ')+'"]';
    return {source:splice(out,line,1,/\["[^"]*"\]/.test(row)?row.replace(/\["[^"]*"\]/,()=>label):row.replace(new RegExp('class\\s+'+escapeRegExp(key.id)+'(?:~[^~]*~)?'),s=>s+label))};
  },
  addMember(source,id,n) {
    let out=this.declare(source,id);
    const c=this.parse(out).classes[id],row=out.split('\n')[c.line],pad=indentOf(row)+'  ',text=n==='attributes'?'+string '+T('newField'):'+'+T('newMethod')+'()';
    if(c.body)out=splice(out,n==='attributes'?(c.attributes.at(-1)?.line??c.kind?.line??c.line)+1:c.end,0,pad+text);
    else out=splice(out,c.line,1,row.replace(/\s*\{\s*\}\s*$/,'')+' {',pad+text,pad.slice(2)+'}');
    return {source:out,select:{k:'member',id,n,i:c[n].length},edit:true};
  },
  tail:source=>tailOf(source,/^\s*(%%|style\s)/),
  add(source,id,back) {
    const w=freshId(source,'C');
    return {source:splice(source,this.tail(source),0,'  class '+w+'["'+T('New class')+'"]',...(id?['  '+(back?w+' --> '+id:id+' --> '+w)]:[])),select:{k:'class',id:w},edit:true};
  },
  joins:key=>key.k==='class',
  connect(source,a,b) {
    if(![a,b].every(q=>q.k==='class'||q.k==='member'))return null;
    const out=splice(source,this.tail(source),0,'  '+a.id+' --> '+b.id);
    return {source:out,select:{k:'relation',i:this.parse(out).relations.length-1}};
  },
  reconnect(source,i,end,key) {
    if(!key.id)return null;
    const before=pairs(this.parse(source).relations)[i],out=this.put(source,i,r=>({...r,[end==='a'?'from':'to']:key.id}));
    return {source:out,select:{k:'relation',i},renamed:{[before]:pairs(this.parse(out).relations)[i]}};
  },
  remove(source,key) {
    const M=this.parse(source),x=this.at(M,key);
    if(key.k!=='class')return {source:splice(source,x.line,1)};
    const ends=M.relations.filter(r=>r.from===key.id||r.to===key.id),cut=new Set([...ends,...x.attributes,...x.methods,...(x.kind?[x.kind]:[])].map(q=>q.line));
    if(x.line!==null)for(let i=x.line;i<=(x.end??x.line);i++)cut.add(i);
    let out=M.lines.filter((_,i)=>!cut.has(i)).join('\n');
    const left=this.parse(out);
    // A class that only a relation mentioned stays in the diagram.
    for(const id of Object.keys(M.classes))if(id!==key.id&&!left.classes[id])out=splice(out,this.tail(out),0,'  class '+id);
    return {source:partStyle.drop(out,key.id),say:ends.length?T('Also removed {n} relations.',ends.length):''};
  },
  tools(M,key,source) {
    const name={label:T('Text'),icon:'text',rename:true},remove={label:T('Delete'),icon:'delete',remove:true,run:s=>classes.remove(s,key)};
    const member=(n,label)=>({label:T(label),icon:'plus',run:s=>classes.addMember(s,key.id,n)});
    if(key.k==='member')return [name,member(key.n,'Add below'),remove];
    if(key.k==='class'){
      const now=M.classes[key.id]?.kind?.text??'';
      return [name,member('attributes','Attribute'),member('methods','Method'),{label:T('Kind'),icon:'list',items:['','interface','abstract','enumeration'].map(kind=>({label:kind||T('Ordinary'),on:now===kind,run:s=>{
        const c=classes.parse(s).classes[key.id];
        let out=c.kind?splice(s,c.kind.line,1):s;
        if(kind){
          out=classes.declare(out,key.id);
          const d=classes.parse(out).classes[key.id];
          out=splice(out,d.line+1,0,d.body?'    <<'+kind+'>>':'  <<'+kind+'>> '+key.id);
        }
        return {source:out,select:key};
      }}))},partStyle.tool(source,key),remove];
    }
    const r=M.relations[key.i],put=change=>s=>({source:classes.put(s,key.i,change),select:key});
    const count=(f,label)=>({label:T(label),icon:'badge',items:['','1','0..1','*','1..*'].map(v=>({label:v||T('None'),on:r?.[f]===(v&&'"'+v+'"'),run:put(q=>({...q,[f]:v&&'"'+v+'"'}))}))});
    return [name,{label:T('Relation'),icon:'list',items:[['-->','Association'],['--|>','Inheritance'],['..|>','Realization'],['*--','Composition'],['o--','Aggregation'],['..>','Dependency'],['--','Line only']]
      .map(([arrow,label])=>({label:T(label),on:r?.arrow===arrow,run:put(q=>({...q,arrow}))}))},count('fromCount','Count at start'),count('toCount','Count at end'),
      {label:T('Reverse'),icon:'flip',run:s=>{
        const out=put(q=>({...q,from:q.to,to:q.from,fromCount:q.toCount,toCount:q.fromCount}))(s);
        return {...out,renamed:{[pairs(classes.parse(s).relations)[key.i]]:pairs(classes.parse(out.source).relations)[key.i]}};
      }},remove];
  },
  adds:()=>[{label:T('Class'),icon:'class',run:s=>classes.add(s)}],
  handles:(M,key)=>key.k==='class'?['n','e','s','w'].map(at=>({at,connect:true,label:T('Press to add. Pull to a part to connect.'),run:s=>classes.add(s,key.id,at==='n')})):[]
};
