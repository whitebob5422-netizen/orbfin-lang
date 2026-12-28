// Lines that Mermaid skips as comments. They hold everything Orbfin adds to a
// Mermaid diagram, so the same source still renders in any Mermaid host.
//   %% orbfin judge move=[40,-20] icon=camera
//   %% orbfin note1: note "0.2 mm or wider" labels judge offset=[120,-60]
// An annotation uses the statement of an Orbfin figure. Only the targets are
// wider: a Mermaid id, a connector from->to, or the displayed "text". Either
// end of a connector may be a text too: "Add to cart"->Buy.
// The yaml diagram has YAML comments, so its lines start with # %% orbfin.
const linePattern=/^(\s*(?:#[ \t]*)?)%%\s*orbfin(?=\s|$)[ \t]*(.*)$/;
const partKeys=['move','icon','image'];
const colorOK=c=>/^#[0-9a-f]{6}$/i.test(c)||Object.prototype.hasOwnProperty.call(palette,c);
const has=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
const mark=source=>/^\s*yaml\b/.test(source.replace(/^\s*---[ \t]*\r?\n[^]*?\n[ \t]*---[ \t]*\r?\n/,'').replace(/^(?:[ \t]*%%.*(?:\r?\n|$)|\s+)*/,''))?'# %% orbfin ':'%% orbfin ';
const isAnnotationType=t=>has(annotationSpec,t);
const splitLines=s=>s.split(/\r\n?|\n/);
const lineEnd=s=>s.match(/\r\n?|\n/)?.[0]??'\n';

// Read one statement. Throws an Error with a plain message.
function readStatement(text) {
  let p=0;
  const fail=m=>{throw new Error(m)};
  const space=()=>{while(p<text.length&&/\s/.test(text[p]))p++};
  const take=re=>{re.lastIndex=p;const m=re.exec(text);if(!m)return '';p=re.lastIndex;return m[0]};
  const comment=()=>text.startsWith('//',p);
  function string(){
    const s=take(/"(?:\\.|[^"\\])*"/y)||fail('Close the text with a straight double quote (").');
    try{return JSON.parse(s)}catch{fail('Invalid escape sequence in the text.')}
  }
  function target(){
    space();
    let out='';
    for(;;){
      if(text[p]==='"'){
        const name=string();
        if(!name.trim())fail('Name the target.');
        out+=JSON.stringify(name)+take(/#[1-9]\d*/y);
        const arrow=take(/->/y);
        if(!arrow)return out;
        out+=arrow;
      }else{
        // An id may hold almost anything. It also covers a whole from->to.
        const word=take(/(?:(?!\/\/)[^\s"])+/y);
        out+=word;
        if(!word||!word.endsWith('->')||text[p]!=='"')return word?out:fail('Name the target.');
      }
    }
  }
  function value(depth=0){
    space();
    if(text[p]==='"')return string();
    if(text[p]==='['){
      if(depth)fail('Use a pair such as [40,-20].');
      p++;const a=[];
      for(;;){
        a.push(value(1));space();
        if(text[p]!==',')break;
        p++;
      }
      if(text[p++]!==']')fail('Close the pair with ].');
      return a;
    }
    const v=take(/(?:(?!\/\/)[^\s,[\]"=])+/y)||fail('Missing value.');
    return /^-?(?:\d+\.?\d*|\.\d+)$/.test(v)?Number(v):v;
  }
  space();
  const item=text.slice(p).match(/^([^\s":=]+)\s*:(?=\s|$)\s*(\S*)/);
  const out={};
  let spec=null;
  if(item){
    [,out.id,out.type]=item;p+=item[0].length;
    if(!/^[A-Za-z_]\w*$/.test(out.id))fail('Use an ASCII id for an annotation, such as note1.');
    if(!isAnnotationType(out.type))fail('Unknown annotation '+(out.type||'type')+'. Use note, badge, frame or image.');
    spec=annotationSpec[out.type];space();
    if(text[p]==='"')out.text=string();
  }else out.target=target();
  for(space();p<text.length&&!comment();space()){
    const k=take(/[A-Za-z_]\w*/y)||fail('Unexpected '+text.slice(p).split(/\s/)[0]+'.');
    if(k!=='id'&&k!=='type'&&k!=='target'&&has(out,k))fail('Duplicate '+k+'.');
    if(spec&&(k==='labels'||k==='shows')){
      if(k!==spec.verb)fail(out.type+' uses '+spec.verb+'.');
      out[k]=target();continue;
    }
    if(!(spec?spec.keys:partKeys).includes(k))fail('Unknown property '+k+'.');
    space();
    if(text[p]==='='){p++;out[k]=value()}
    else if(k==='dashed')out[k]=true;
    else fail('Use '+k+'=value.');
    if(k==='dashed'&&['true','false'].includes(out[k]))out[k]=out[k]==='true';
  }
  return {statement:out,comment:text.slice(p)};
}
function checkStatement(o,onImage=true) {
  if(o.type){
    const verb=annotationSpec[o.type].verb;
    if(!o[verb])return o.type+' needs '+verb+' and a target.';
    if(o[verb]===o.id)return 'An annotation cannot refer to itself.';
    return annotationError(o,colorOK,onImage);
  }
  if(!partKeys.some(k=>o[k]!==undefined))return 'Add move, icon or image after the target.';
  if(o.move!==undefined&&!pairOf(o.move,Number.isFinite))return 'Use move=[dx,dy].';
  if(o.icon!==undefined&&typeof o.icon!=='string')return 'Use icon=name.';
  if(o.image!==undefined&&typeof o.image!=='string')return 'Use image="asset".';
  if(o.icon&&o.image)return 'Choose either icon or image.';
  return '';
}
// The canonical form. Property order follows Orbfin's own formatter.
function writeStatement(o) {
  const value=(k,v)=>['src','alt','image'].includes(k)?JSON.stringify(v):Array.isArray(v)?'['+v.join(',')+']':String(v);
  const keys=o.type?annotationSpec[o.type].keys:partKeys;
  const row=o.type?[o.id+':',o.type]:[o.target];
  if(o.text!==undefined)row.push(JSON.stringify(o.text));
  if(o.src!==undefined)row.push('src='+value('src',o.src));
  if(o.type)row.push(annotationSpec[o.type].verb,o[annotationSpec[o.type].verb]);
  for(const k of keys){
    if(k==='src'||o[k]===undefined||o[k]===null||o[k]===false)continue;
    row.push(o[k]===true?k:k+'='+value(k,o[k]));
  }
  return row.join(' ');
}
const problem=(code,message,more={})=>({code,message,...more});

function parse(source) {
  if(typeof source!=='string')throw new TypeError('Pass a Mermaid source string.');
  const parts=[],items=[],problems=[],body=[],marks=new Map(),seen=new Set();
  for(const [i,raw] of splitLines(source).entries()){
    const m=raw.match(linePattern);
    if(!m){body.push(raw);continue}
    const line=i+1;
    try{
      const {statement:o,comment}=readStatement(m[2]);
      const image=items.find(q=>q.id===o.labels)?.type==='image';
      // A frame may name an image that is declared further down.
      const msg=checkStatement(o,image||o.type==='frame');
      if(msg)throw new Error(msg);
      const key=o.type?'id '+o.id:'target '+canonicalTarget(o.target);
      if(seen.has(key))throw Object.assign(new Error('Duplicate '+key+'.'),{code:'duplicate'});
      seen.add(key);(o.type?items:parts).push(o);marks.set(o,{line,indent:m[1],comment});
    }catch(e){problems.push(problem(e.code??'syntax',e.message,{line}))}
  }
  for(const n of items)if(n.type==='frame'&&items.find(q=>q.id===n.labels)?.type!=='image'){
    const msg=annotationError(n,colorOK,false);
    if(msg)problems.push(problem('syntax',msg,{line:marks.get(n).line,id:n.id}));
  }
  return {parts,items,problems,body:body.join('\n'),marks};
}
// a->b and a->b#1 name the same connector.
const canonicalTarget=t=>t.replace(/#1$/,'');
// The names at both ends of a connector, and its number. Other targets have
// one end. An arrow inside quotes belongs to the text.
function targetEnds(t) {
  const out=[''];
  for(const q of t.match(/"(?:\\.|[^"\\])*"|->|[^"-]+|-|"/g)??[])q==='->'?out.push(''):out[out.length-1]+=q;
  if(out.length<2)return {ends:out,number:''};
  const number=out.at(-1).match(/#\d+$/)?.[0]??'';
  out.push(out.pop().slice(0,-number.length||undefined));
  return {ends:out,number};
}
const strip=source=>parse(source).body;
// The meaning of the annotations in the form that Orbfin.describe returns.
const describe=source=>parse(source).items.map(n=>{
  const {verb}=annotationSpec[n.type];
  return {id:n.id,type:n.type,...(n.text?{text:n.text}:{}),kind:verb,to:n[verb],...(n.at?{at:n.at}:{}),...(n.offset?{offset:n.offset}:{})};
});

// ---- Edits. Each returns a new source and touches only its own line. ----
function rewrite(source,o,next) {
  const rows=source.split(/(\r\n?|\n)/),{line,indent,comment}=o,at=2*(line-1);
  if(next)rows[at]=indent+'%% orbfin '+next+(comment?' '+comment:'');
  else if(at)rows.splice(at-1,2);
  else rows.splice(0,2);
  return rows.join('');
}
function append(source,text) {
  const eol=lineEnd(source),tail=source.match(/\s*$/)[0];
  return source.slice(0,source.length-tail.length)+eol+mark(source)+text+(/[\r\n]/.test(tail)?eol:'');
}
function merge(o,props,keys) {
  const next={...o};
  for(const [k,v] of Object.entries(props)){
    if(!keys.includes(k))throw new Error('Cannot set '+k+'.');
    if(v===null||v===undefined)delete next[k];else next[k]=v;
  }
  return next;
}
// Adjust a Mermaid part. null removes a property, and the last one the line.
function setPart(source,target,props) {
  const doc=parse(source),old=doc.parts.find(q=>canonicalTarget(q.target)===canonicalTarget(target));
  const next=merge(old??{target},props,partKeys);
  if(!partKeys.some(k=>next[k]!==undefined))return old?rewrite(source,doc.marks.get(old),null):source;
  verify(next);
  return old?rewrite(source,doc.marks.get(old),writeStatement(next)):append(source,writeStatement(next));
}
function verify(o,onImage=true) {
  const msg=checkStatement(o,onImage);
  if(msg)throw new Error(msg);
  const back=readStatement(writeStatement(o)).statement;
  if((back.target??back.id)!==(o.target??o.id))throw new Error('Check the name of the target.');
}
function add(source,item) {
  const doc=parse(source);
  if(!isAnnotationType(item?.type))throw new Error('Use note, badge, frame or image.');
  const stem={note:'note',badge:'num',frame:'mark',image:'img'}[item.type];
  let id=item.id,i=1;
  // Skip ids that occur anywhere, including Mermaid ids.
  if(!id){while(new RegExp('\\b'+stem+i+'\\b').test(source))i++;id=stem+i}
  if(doc.items.some(q=>q.id===id))throw new Error('Duplicate id '+id+'.');
  const spec=annotationSpec[item.type],n=merge({id,type:item.type},Object.fromEntries(Object.entries(item).filter(([k])=>k!=='id'&&k!=='type')),['text',spec.verb,...spec.keys]);
  verify(n,doc.items.some(q=>q.id===n.labels&&q.type==='image'));
  return {source:append(source,writeStatement(n)),id};
}
function setItem(source,id,props) {
  const doc=parse(source),old=doc.items.find(q=>q.id===id);
  if(!old)throw new Error('No annotation has the id '+id+'.');
  const spec=annotationSpec[old.type],next=merge(old,props,['text',spec.verb,...spec.keys]);
  verify(next,doc.items.some(q=>q.id===next.labels&&q.type==='image'));
  return rewrite(source,doc.marks.get(old),writeStatement(next));
}
const pointsTo=(t,name)=>{
  if(canonicalTarget(t)===canonicalTarget(name))return true;
  const {ends}=targetEnds(t);
  return ends.length>1&&ends.some(e=>canonicalTarget(e)===canonicalTarget(name));
};
// Remove an annotation, or everything attached to a deleted Mermaid part.
function remove(source,name) {
  const doc=parse(source),gone=new Set(doc.items.filter(q=>q.id===name)),names=[name];
  const lines=doc.parts.filter(q=>pointsTo(q.target,name));
  while(names.length){
    const t=names.pop();
    for(const q of doc.items)if(!gone.has(q)&&pointsTo(q[annotationSpec[q.type].verb],t)){gone.add(q);names.push(q.id)}
  }
  let out=source;
  for(const o of [...lines,...gone].map(q=>doc.marks.get(q)).sort((a,b)=>b.line-a.line))out=rewrite(out,o,null);
  return out;
}
// Follow a renamed Mermaid part. Connectors that end at it are included.
function rename(source,from,to) {
  const doc=parse(source);let out=source;
  const swap=t=>{
    if(canonicalTarget(t)===canonicalTarget(from))return to;
    if(!pointsTo(t,from))return t;
    const {ends,number}=targetEnds(t);
    return ends.map(s=>canonicalTarget(s)===canonicalTarget(from)?to:s).join('->')+number;
  };
  for(const q of [...doc.parts,...doc.items]){
    const key=q.type?annotationSpec[q.type].verb:'target',t=swap(q[key]);
    if(t!==q[key])out=rewrite(out,doc.marks.get(q),writeStatement({...q,[key]:t}));
  }
  return out;
}
