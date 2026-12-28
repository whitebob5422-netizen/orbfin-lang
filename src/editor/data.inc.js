// JSON and YAML diagrams show a document, so read where each value stands and
// replace only that. Entries: {path, at, end, key, value, list}, with key and
// value as [from, to] in the source. at and end cover the whole entry.
const joinPath=(path,k)=>typeof k==='number'?path+'['+k+']':path?path+'.'+k:k;
const dataHead=source=>source.match(/^(?:\s*---\n[\s\S]*?\n---\s*\n)?(?:\s*%%.*\n|\s*\n)*\s*(json|yaml)\b[^\n{[]*\n?/);
function readJSON(source,i) {
  const out=[],space=()=>{while(/\s/.test(source[i]??''))i++},fail=()=>{throw new Error('Expected JSON')};
  const word=()=>{const m=/"(?:[^"\\]|\\.)*"|[^\s,\]}:{["]+/y;m.lastIndex=i;const r=m.exec(source);if(!r)fail();i+=r[0].length;return [i-r[0].length,i]};
  const value=path=>{
    space();
    const from=i,close={'{':'}','[':']'}[source[i]];
    if(!close)return {value:word(),list:null};
    const list=source[i]==='[',me={value:null,list,open:++i,items:[]};
    for(let n=0;;n++){
      space();
      if(source[i]===close){me.close=i++;me.value=[from,i];return me}
      if(n&&(source[i++]!==','||(space(),false)))fail();
      const at=i,e={at,key:null,i:n};out.push(e);me.items.push(e);
      let k=n;
      if(!list){e.key=word();k=JSON.parse(source.slice(...e.key));space();if(source[i++]!==':')fail()}
      e.name=k;e.path=joinPath(path,k);e.parent=me;const own=value(e.path);
      if(own.items){Object.assign(own,{at,i:n,key:e.key,name:k,path:e.path,parent:me});out[out.indexOf(e)]=me.items[n]=own;own.end=i}
      else{e.value=own.value;e.end=i}
    }
  };
  const root=value('');root.path='$';return {root,entries:out};
}
function readYAML(source,start) {
  const entries=[],root={path:'$',depth:-1,items:[],list:null},stack=[root];let offset=start;
  for(const line of source.slice(start).split('\n')){
    const from=offset;offset+=line.length+1;
    if(!line.trim()||/^\s*(#|---|\.\.\.)/.test(line))continue;
    let at=indentOf(line).length,rest=line.slice(at).replace(/\s+#.*$/,'').trimEnd();
    const open=(depth,list,key,value)=>{
      while(stack.at(-1).depth>=depth)stack.pop();
      const up=stack.at(-1),e={at:from,end:from+line.length,depth,parent:up,i:up.items.length,key,value,list:null,items:[]};
      up.list=list;e.name=list?e.i:source.slice(...key).replace(/^(["'])(.*)\1$/,'$2');e.path=joinPath(up===root?'':up.path,e.name);
      up.items.push(e);entries.push(e);stack.push(e);
      for(const s of stack)if(s!==root)s.end=from+line.length;
    };
    // A dash may share its line with the first key of the item. A list may
    // stand at the depth of its key.
    while(/^-(\s|$)/.test(rest)){
      const gap=rest.match(/^-\s*/)[0].length,text=rest.slice(gap),nestedKey=/^("[^"]*"|'[^']*'|[^\s"'[{][^:]*):(\s|$)/.test(text)||/^-\s/.test(text);
      open(at+.5,true,null,text&&!nestedKey?[from+at+gap,from+at+rest.length]:null);
      at+=gap;rest=text;
      if(!nestedKey){rest='';break}
    }
    const m=rest.match(/^("[^"]*"|'[^']*'|[^\s"'[{][^:]*):(\s+|$)/);
    if(m)open(at,false,[from+at,from+at+m[1].length],rest.length>m[0].length?[from+at+m[0].length,from+at+rest.length]:null);
  }
  return {root,entries};
}
const dataAdapter={
  parse(source) {
    const m=dataHead(source),yaml=m?.[1]==='yaml';let r={root:null,entries:[]};
    try{r=(yaml?readYAML:readJSON)(source,m[0].length)}catch{}
    const line=e=>source.slice(0,e.at).split('\n').length-1;
    return {source,yaml,...r,byPath:new Map(r.entries.map(e=>[e.path,Object.assign(e,{line:line(e)})]))};
  },
  items(M,view) {
    const {nodes,clusters}=view.scene,out=[];
    for(const n of nodes){
      const path=n.target?.replace(/^"(.*)"$/,'$1'),e=M.byPath.get(path);
      if(!e)continue;
      const own=n.labels[0],other=view.scene.texts.map(t=>t.el).find(el=>el&&el!==own&&n.el.contains(el));
      out.push({key:{k:'key',id:e.path},line:e.line,part:n,target:n.target});
      if(other&&e.value&&!e.items)out.push({key:{k:'value',id:e.path},line:e.line,part:n,el:other});
      else if(other&&M.yaml&&e.value&&!e.items.length)out.push({key:{k:'value',id:e.path},line:e.line,part:n,el:other});
    }
    for(const c of clusters)if(c.target)out.push({key:{k:'part',id:c.target},line:null,part:c,target:c.target});
    return out;
  },
  targets:M=>['$',...M.entries.flatMap(e=>[e.path,JSON.stringify(e.path)])],
  at:(M,key)=>M.byPath.get(key.id),
  bare:s=>{s=s.trim();if(s[0]==='"')try{return JSON.parse(s)}catch{}return s.replace(/^'(.*)'$/,'$1')},
  name(M,key){const e=this.at(M,key);return !e?'':key.k==='key'?String(e.name):this.bare(M.source.slice(...e.value))},
  // Numbers, true, false and null stay what they are.
  write(M,text,old) {
    const plain=/^(-?(0|[1-9]\d*)(\.\d+)?([eE][+-]?\d+)?|true|false|null)$/.test(text);
    if(plain&&!/^["']/.test(old??''))return text;
    return M.yaml&&!plain&&/^[\p{L}_/][^\n:#"'{}[\],&*!|>%@`]*$/u.test(text)&&!/^(yes|no|on|off)$/i.test(text)?text:JSON.stringify(text);
  },
  rename(source,key,name) {
    const M=this.parse(source),e=this.at(M,key),put=([a,b],t)=>source.slice(0,a)+t+source.slice(b);
    if(!e)return null;
    if(key.k==='value')return {source:put(e.value,this.write(M,name,source.slice(...e.value))),select:key};
    if(!name.trim()||typeof e.name==='number'||e.parent.items.some(o=>o!==e&&o.name===name))return {source};
    const path=e.path.slice(0,e.path.length-String(e.name).length)+name;
    return {source:put(e.key,M.yaml?this.write(M,name):JSON.stringify(name)),select:{...key,id:path},
      renamed:Object.fromEntries(M.entries.filter(o=>o.path===e.path||o.path.startsWith(e.path)&&/^[.[]/.test(o.path.slice(e.path.length))).map(o=>[o.path,path+o.path.slice(e.path.length)]))};
  },
  fresh(M,group){let i=1;while(group.items.some(o=>o.name==='item'+i))i++;return 'item'+i},
  // Put a new entry after another one, or into an empty group.
  add(source,key,inside=false) {
    const M=this.parse(source);if(!M.root)return null;
    let after=key&&this.at(M,key),group=inside&&after?.items?after:after?.parent??M.root;
    if(group!==after?.parent)after=group.items.at(-1);
    const name=group.list?group.items.length&&after?after.i+1:0:this.fresh(M,group),text=T('New item'),base=group===M.root?'':group.path,path=joinPath(base,name),put=(at,t)=>({source:source.slice(0,at)+t+source.slice(at),select:{k:'value',id:path},edit:true});
    if(M.yaml){
      const depth=after?indentOf(source.slice(after.at)).length:indentOf(source.slice(group.at)).length+2;
      if(!after)return null;
      return put(after.end,'\n'+' '.repeat(depth)+(group.list?'- ':name+': ')+text);
    }
    const entry=(group.list?'':JSON.stringify(name)+': ')+JSON.stringify(text);
    if(!after)return put(group.open,entry);
    const gap=source.slice(0,after.at).match(/\s*$/)[0];
    return put(after.end,','+(gap||' ')+entry);
  },
  remove(source,key) {
    const M=this.parse(source),e=this.at(M,key);
    if(!e)return null;
    if(!M.yaml){
      const {items}=e.parent,n=items[e.i+1],p=items[e.i-1];
      return {source:n?source.slice(0,e.at)+source.slice(n.at):source.slice(0,p?p.end:e.at)+source.slice(e.end)};
    }
    if(e.parent.items.length<2)return null;
    // The dash moves to the next key when its first key goes.
    const lead=source.slice(e.at).match(/^\s*(?:-\s+)+/)?.[0],next=e.parent.items[1];
    if(lead&&!e.parent.list&&e.i===0)return {source:source.slice(0,e.at)+lead+source.slice(next.at).trimStart()};
    return {source:source.slice(0,e.at-1)+source.slice(e.end)};
  },
  joins:()=>false,connect:()=>null,handles:()=>[],
  tools(M,key) {
    const e=key.k!=='part'&&this.at(M,key);
    if(!e)return [];
    return [...(key.k==='key'&&typeof e.name==='number'?[]:[{label:T('Text'),icon:'text',rename:true}]),{label:T('Add below'),icon:'plus',run:s=>this.add(s,key)},
      ...(e.items&&(e.items.length||!M.yaml)?[{label:T('Add inside'),icon:'plus',run:s=>this.add(s,key,true)}]:[]),{label:T('Delete'),icon:'delete',remove:true,run:s=>this.remove(s,key)}];
  },
  adds(M){return M.root?.items?[{label:T('Item'),icon:'plus',run:s=>this.add(s)}]:[]}
};
