const OrbfinMermaid=/* Orbfin 0.10.0 | MIT License */
(()=>{
'use strict';
// Light fill, contour / solid fill, text.
const palette = {
  blue:   ['#e2edff','#386fd9','#1c4a9a'],
  navy:   ['#dfe6f1','#203855','#1b324e'],
  mint:   ['#d8f5ef','#118476','#096559'],
  amber:  ['#fff1cf','#d88b16','#915006'],
  red:    ['#ffebe6','#e45142','#b72e22'],
  purple: ['#ede8ff','#7853d3','#5837a8'],
  gray:   ['#f1f4f8','#8b9aae','#465872'],
  yellow: ['#fff7bb','#ffdf50','#654600'],
  pink:   ['#fee2f4','#ed70b5','#9e2266'],
  black:  ['#222222','#111111','#111111'],
  white:  ['#ffffff','#ffffff','#162943']
};

const sum=a=>a.reduce((t,x)=>t+x,0);

function advance(c){
  if(/[\u0300-\u036f\ufe0e\ufe0f\u200d]/u.test(c))return 0;
  if(/[MW@%]/.test(c))return 1.04;
  if(/[A-Z]/.test(c))return .81;
  return c.charCodeAt(0)<128 ? .66 : 1.06;
}

function textInfo(text,fs,limit=Infinity){
  const lines=[];
  for(const line of String(text??'').split('\n')){
    let row='',width=0;
    for(const token of line.match(/[A-Za-z0-9_.-]+|./gu)||[]){
      const chars=Array.from(token);
      const units=sum(chars.map(advance))*fs;
      if(units<=limit){
        if(row && width+units>limit){lines.push(row.trimEnd());width=0;row=''}
        if(!row&&token===' '&&lines.length)continue;
        row+=token;width+=units;
      }else for(const ch of chars){
        const cw=advance(ch)*fs;
        if(row&&width+cw>limit){lines.push(row);width=0;row=''}
        row+=ch;width+=cw;
      }
    }
    lines.push(row);
  }
  const value=lines.join('\n');
  return {display:value.length<=500?value:String(text??''),w:Math.ceil(Math.max(...lines.map(t=>sum(Array.from(t).map(advance))))*fs),
    h:Math.ceil(lines.length*fs*1.35)};
}

// One annotation vocabulary for Orbfin figures and for Mermaid diagrams.
// Both readers validate against this table and both renderers use the same
// geometry, so a line means the same thing in either kind of code block.
//   note1: note "Check this" labels judge offset=[120,-60] color=red
const annotationSpec={
  note:  {verb:'labels',text:true, keys:['at','offset','color']},
  badge: {verb:'labels',text:true, keys:['at','offset','color']},
  frame: {verb:'labels',text:false,keys:['at','size','color','dashed']},
  image: {verb:'shows', text:false,keys:['src','alt','at','offset','size','color']}
};
const annotationStyle={
  note:{font:15,limit:210,padX:12,padY:8}, badge:{font:15,size:30},
  frame:{pad:11,region:['30%','30%']}, image:{width:160,height:120}
};
const percentValue=v=>typeof v==='string'&&/^(?:\d+\.?\d*|\.\d+)%$/.test(v)&&parseFloat(v)<=100;
const pairOf=(v,test)=>Array.isArray(v)&&v.length===2&&v.every(test);

// Returns a message for the first problem, or an empty string. onImage says
// whether the target is a picture, the only place where a region has a size.
function annotationError(n,colorOK,onImage) {
  const spec=annotationSpec[n.type];
  if(spec.text?typeof n.text!=='string'||!n.text.trim():n.text!==undefined)
    return spec.text?n.type+' needs quoted text before '+spec.verb+'.':n.type+' does not take text. Add a note instead.';
  if(n.type==='image'&&(typeof n.src!=='string'||!n.src.trim()))return 'An image needs src="asset".';
  if(n.alt!==undefined&&typeof n.alt!=='string')return 'alt must be quoted text.';
  if(n.at!==undefined&&!pairOf(n.at,percentValue))return 'at is a point inside the target, such as at=[40%,50%].';
  if(n.offset!==undefined&&!pairOf(n.offset,Number.isFinite))return 'Use offset=[dx,dy].';
  if(n.color!==undefined&&!(typeof n.color==='string'&&colorOK(n.color)))return 'Unknown color.';
  if(n.dashed!==undefined&&typeof n.dashed!=='boolean')return 'dashed is a flag.';
  if(n.type==='frame'){
    if(!onImage&&(n.at!==undefined||n.size!==undefined))return 'A frame takes at and size only on an image. Elsewhere it surrounds its target.';
    if(n.size!==undefined&&(!pairOf(n.size,percentValue)||n.size.some(v=>parseFloat(v)<=0)))return 'Use size=[width%,height%] for a frame on an image.';
  }else if(n.size!==undefined&&(!pairOf(n.size,Number.isFinite)||n.size.some(v=>v<=0)))return 'Use size=[width,height].';
  return '';
}

// Wrap like the rest of the engine, but never start a line with a closing mark.
function annotationText(text,font,limit) {
  const rows=textInfo(text,font,limit).display.split('\n');
  for(let i=1;i<rows.length;i++){
    const m=rows[i].match(/^[、。，．,.!?！？」』）)\]ー]+/);
    if(m){rows[i-1]+=m[0];rows[i]=rows[i].slice(m[0].length)}
  }
  return textInfo(rows.filter((s,i)=>s||!i||text.includes('\n')).join('\n'),font);
}
const overlaps=(a,b,air=0)=>Math.abs(a.x-b.x)<(a.w+b.w)/2+air&&Math.abs(a.y-b.y)<(a.h+b.h)/2+air;
// The point that at=[x%,y%] selects. Without at, the center.
function annotationPoint(n,target) {
  if(n.at===undefined)return {x:target.x,y:target.y};
  const [u,v]=n.at.map(s=>parseFloat(s)/100);
  return {x:target.x+(u-.5)*target.w,y:target.y+(v-.5)*target.h};
}
// Pick free space near the target. Prefer above, then below, then the corners.
// An obstacle with a weight is a wire or a caption. It costs less to cover.
function annotationSpot(target,w,h,obstacles,area) {
  let best=null;
  const holds=(o,x,y)=>Math.abs(x-o.x)<=o.w/2&&Math.abs(y-o.y)<=o.h/2;
  const inWay=obstacles.filter(o=>!o.weight||o.weight>=500).filter(o=>!holds(o,target.x,target.y));
  // The leader should not run through other shapes or their text either.
  const crossed=q=>inWay.filter(o=>[.2,.3,.4,.5,.6,.7,.8].some(t=>holds(o,target.x+(q.x-target.x)*t,target.y+(q.y-target.y)*t))).length;
  const around=[[0,-1],[0,1],[1,-1],[-1,-1],[1,1],[-1,1],[1,0],[-1,0]].filter(([,v])=>!target.beside||!v);
  for(const gap of [34,70,120,190])
    for(const [u,v] of around){
      const q={x:target.x+u*(target.w/2+w/2+gap),y:target.y+v*(target.h/2+h/2+gap),w,h};
      const outside=area?(Math.abs(q.x-area.x)+w/2>area.w/2?260:0)+(Math.abs(q.y-area.y)+h/2>area.h/2?40:0):0;
      const cost=sum(obstacles.map(o=>overlaps(o,q,o.weight?2:8)?o.weight??900:0))+crossed(q)*300+gap*2+(u&&v?25:0)+outside;
      if(!best||cost<best.cost)best={cost,q};
    }
  return best.q;
}
// Place an annotation. obstacles exclude the target. asset is {w,h} or null.
// around is the shape that a small target sits in, such as a class around a
// member. Automatic placement keeps clear of it.
function annotationBox(n,target,obstacles=[],area=null,asset=null,around=target) {
  const p=annotationPoint(n,target),[dx,dy]=n.offset??[0,0];
  if(n.type==='frame'){
    if(target.image){
      const [w,h]=(n.size??annotationStyle.frame.region).map(v=>parseFloat(v)/100);
      return {x:p.x,y:p.y,w:w*target.w,h:h*target.h};
    }
    const pad=2*annotationStyle.frame.pad;
    return {x:target.x,y:target.y,w:target.w+pad,h:target.h+pad};
  }
  if(n.type==='badge'){
    const {font,size}=annotationStyle.badge,m=textInfo(n.text,font);
    const w=Math.max(size,m.w+16),h=Math.max(size,m.h+8);
    const corner=n.at===undefined&&n.offset===undefined;
    // On a caption, sit beside the text instead of covering its last letter.
    const beside=corner&&target.h<size*1.2&&target.w?w/2:0;
    return {x:p.x+(corner?target.w/2+beside:dx),y:p.y-(corner?target.h/2:-dy),w,h};
  }
  let w,h,display;
  if(n.type==='note'){
    const {font,limit,padX,padY}=annotationStyle.note,m=annotationText(n.text,font,limit);
    w=m.w+2*padX;h=m.h+2*padY;display=m.display;
  }else if(n.size)[w,h]=n.size;
  else{
    const {width,height}=annotationStyle.image,k=asset?Math.min(width/asset.w,height/asset.h):1;
    w=Math.round(asset?asset.w*k:width);h=Math.round(asset?asset.h*k:height);
  }
  const q=n.offset?{x:p.x+dx,y:p.y+dy}:annotationSpot(around,w,h,obstacles,area);
  return {x:q.x,y:q.y,w,h,...(display===undefined?{}:{display})};
}
// The end of a leader. A named point stays exact. Otherwise stop at the edge.
// reach(u,v) is the distance from the target center to its contour.
function annotationTip(n,target,box,reach) {
  const p=annotationPoint(n,target);
  if(n.at!==undefined||!target.w||!target.h)return p;
  const x=box.x-target.x,y=box.y-target.y,l=Math.hypot(x,y);
  if(!l)return p;
  // Leave air around a caption so that the dot does not cover its letters.
  const air=target.caption?12:0,u=x/l,v=y/l;
  const d=Math.min(reach?reach(u,v):1/Math.max(2*Math.abs(u)/(target.w+air),2*Math.abs(v)/(target.h+air)),l);
  return {x:target.x+u*d,y:target.y+v*d};
}
// A leader is needed only when the tip lies outside the annotation.
const annotationLeader=(box,tip)=>Math.abs(tip.x-box.x)>box.w/2+3||Math.abs(tip.y-box.y)>box.h/2+3;
// Visit an annotation after the one it refers to. loop reports a cycle.
function annotationOrder(list,loop) {
  const byId=new Map(list.map(n=>[n.id,n])),done=new Set(),open=new Set(),out=[];
  const visit=n=>{
    if(done.has(n))return;
    if(open.has(n)){loop(n);return}
    open.add(n);
    const parent=byId.get(n[annotationSpec[n.type].verb]);
    if(parent)visit(parent);
    open.delete(n);done.add(n);out.push(n);
  };
  list.forEach(visit);
  return out;
}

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

// Redraw connectors after a part has moved. Boxes are {x,y,w,h} with a center.
const sides={e:[1,0],w:[-1,0],s:[0,1],n:[0,-1]};
const fmt=n=>Math.round(n*100)/100;
const segmentBox=(a,b)=>({x:(a[0]+b[0])/2,y:(a[1]+b[1])/2,w:Math.abs(a[0]-b[0]),h:Math.abs(a[1]-b[1])});

// One right-angled path from side sa of a to side sb of b. oa and ob shift the
// ports along their sides. Returns the points and a cost.
function tracePath(e,sa,sb,oa,ob,scene) {
  // Parts that face each other closely leave less room for the first bend.
  const [fx,fy]=sides[sa],facing=sides[sb][0]===-fx&&sides[sb][1]===-fy;
  const room=(fx?fx*(e.b.now.x-e.a.now.x)-(e.a.now.w+e.b.now.w)/2:fy*(e.b.now.y-e.a.now.y)-(e.a.now.h+e.b.now.h)/2)-e.gap[0]-e.gap[1];
  const stub=facing&&room>8?Math.min(18,room/2):18;
  const port=(n,s,o,gap)=>{
    const [u,v]=sides[s];
    let x=n.now.x+u*n.now.w/2+(u?0:o),y=n.now.y+v*n.now.h/2+(u?o:0);
    const near=scene.contour(n,x,y,-u,-v);
    return {end:[near[0]+u*gap,near[1]+v*gap],out:[x+u*(gap+stub),y+v*(gap+stub)]};
  };
  const a=port(e.a,sa,oa,e.gap[0]),b=port(e.b,sb,ob,e.gap[1]),A=a.out,B=b.out;
  const mx=(A[0]+B[0])/2,my=(A[1]+B[1])/2;
  const detours=[];
  if(sa===sb){
    // Leave on the same side and pass clear of whatever stands in between.
    const across=sides[sa][0]?'y':'x',along=across==='x'?'y':'x',size={x:'w',y:'h'},sign=sides[sa][0]||sides[sa][1];
    const lo=Math.min(e.a.now[across],e.b.now[across]),hi=Math.max(e.a.now[across],e.b.now[across]);
    const between=scene.nodes.filter(n=>n.now[across]+n.now[size[across]]/2>lo&&n.now[across]-n.now[size[across]]/2<hi);
    const level=sign*Math.max(...between.map(n=>sign*n.now[along]+n.now[size[along]]/2))+sign*26+oa/2;
    detours.push(across==='x'?[[A[0],level],[B[0],level]]:[[level,A[1]],[level,B[1]]]);
  }
  let best=null;
  for(const via of [...detours,[],[[B[0],A[1]]],[[A[0],B[1]]],[[mx,A[1]],[mx,B[1]]],[[A[0],my],[B[0],my]]]){
    const p=[];let bad=0,cost=0;
    for(const q of [a.end,A,...via,B,b.end]){
      const last=p.at(-1),prev=p.at(-2);
      if(last&&Math.abs(last[0]-q[0])<.5&&Math.abs(last[1]-q[1])<.5)continue;
      if(prev){
        const u=[last[0]-prev[0],last[1]-prev[1]],v=[q[0]-last[0],q[1]-last[1]];
        if(Math.abs(u[0]*v[1]-u[1]*v[0])<.5){if(u[0]*v[0]+u[1]*v[1]<0)bad++;else p.pop()}
      }
      p.push(q);
    }
    for(let i=1;i<p.length;i++){
      const s=segmentBox(p[i-1],p[i]);
      if(s.w>.6&&s.h>.6)bad++;
      cost+=s.w+s.h;
      for(const n of scene.nodes){
        const own=n===e.a||n===e.b,air=own?-4:12;
        if(overlaps({...n.now,w:n.now.w+air,h:n.now.h+air},s))cost+=own?1500:700;
      }
      // Running on top of another connector would hide where each one leads.
      for(const line of scene.lines)for(let k=1;k<line.length;k++){
        const t=segmentBox(line[k-1],line[k]);
        if(s.w>s.h!==t.w>t.h)continue;
        const [near,size]=s.w>s.h?[Math.abs(s.y-t.y),(s.w+t.w)/2-Math.abs(s.x-t.x)]:[Math.abs(s.x-t.x),(s.h+t.h)/2-Math.abs(s.y-t.y)];
        if(near<6&&size>12)cost+=240;
      }
      for(const c of scene.clusters){
        if(c.titleNow&&overlaps(c.titleNow,s,4))cost+=260;
        if(c!==e.a&&c!==e.b&&!c.inner.includes(e.a)&&!c.inner.includes(e.b)&&overlaps(c.now,s))cost+=160;
      }
    }
    cost+=(p.length-2)*34+bad*4000;
    if(!best||cost<best.cost)best={points:p,cost};
  }
  return best;
}

// Choose sides, spread the ports of connectors that share a side, then trace.
function routeEdges(edges,scene) {
  const plans=new Map(),use=new Map();
  for(const e of edges){
    let best=null;
    for(const sa in sides)for(const sb in sides){
      const {cost}=tracePath(e,sa,sb,0,0,scene);
      if(!best||cost<best.cost)best={cost,sa,sb,oa:0,ob:0,na:1,nb:1};
    }
    plans.set(e,best);
    for(const [n,s,other,o,k] of [[e.a,best.sa,e.b,'oa','na'],[e.b,best.sb,e.a,'ob','nb']]){
      if(!use.has(n))use.set(n,{});
      (use.get(n)[s]??=[]).push({plan:best,n,o,k,at:sides[s][0]?other.now.y:other.now.x});
    }
  }
  for(const bySide of use.values())for(const [s,list] of Object.entries(bySide)){
    list.sort((p,q)=>p.at-q.at);
    const n=list[0].n,length=sides[s][0]?n.now.h:n.now.w;
    const step=Math.min(scene.pointed(n)?14:26,length/(list.length+1));
    list.forEach((q,i)=>{q.plan[q.o]=(i-(list.length-1)/2)*step;q.plan[q.k]=list.length});
  }
  const out=new Map();
  for(const [e,p] of plans){
    const [u,v]=sides[p.sa],[x,y]=sides[p.sb];
    if(u===-x&&v===-y){
      // Facing sides with a common span get one straight line.
      const axis=u?'y':'x',size=u?'h':'w',a=e.a.now,b=e.b.now;
      const lo=Math.max(a[axis]-a[size]/2,b[axis]-b[size]/2)+9,hi=Math.min(a[axis]+a[size]/2,b[axis]+b[size]/2)-9;
      const pa=scene.pointed(e.a),pb=scene.pointed(e.b);
      const at=p.na>1&&(!pb||p.nb>1)?a[axis]+p.oa:p.nb>1&&!pa?b[axis]+p.ob:pa&&p.na<2?a[axis]:pb&&p.nb<2?b[axis]:(lo+hi)/2;
      if(at>=lo&&at<=hi&&!(p.na>1&&p.nb>1&&p.oa!==p.ob)){p.oa=at-a[axis];p.ob=at-b[axis]}
    }
    out.set(e,tracePath(e,p.sa,p.sb,p.oa,p.ob,scene).points);
  }
  return out;
}
// The corners of a line that runs straight or at right angles, or null for a
// curve. trace holds points at small steps along the line.
function cornersOf(trace) {
  const [p,q]=[trace[0],trace.at(-1)],l=Math.hypot(q[0]-p[0],q[1]-p[1])||1;
  if(trace.every(t=>Math.abs((q[0]-p[0])*(t[1]-p[1])-(q[1]-p[1])*(t[0]-p[0]))/l<.6))return [p,q];
  const runs=[];
  for(let i=1;i<trace.length;i++){
    const [a,b]=[trace[i-1],trace[i]],dx=Math.abs(b[0]-a[0]),dy=Math.abs(b[1]-a[1]);
    const flat=dy<dx*.02?0:dx<dy*.02?1:-1;
    if(flat<0)continue;
    const at=flat?b[0]:b[1],last=runs.at(-1);
    if(last?.flat===flat&&Math.abs(last.at-at)<.6){last.steps+=1;last.end=i}
    else runs.push({flat,at,steps:1,start:i-1,end:i});
  }
  const kept=runs.filter(r=>r.steps>1);
  // Rounded corners are short. Anything longer in between is a curve.
  if(kept.length<2||kept[0].start>1||kept.at(-1).end<trace.length-2)return null;
  const out=[p];
  for(let i=1;i<kept.length;i++){
    const [a,b]=[kept[i-1],kept[i]],from=trace[a.end],to=trace[b.start];
    if(a.flat===b.flat||Math.hypot(to[0]-from[0],to[1]-from[1])>18)return null;
    out.push(a.flat?[a.at,b.at]:[b.at,a.at]);
  }
  return [...out,q];
}
// Let the corners follow two ends that moved. Every bend stays as it was, or
// the answer is null and the connector needs a new route.
function followCorners(corners,p,q,least) {
  const c=corners.map(v=>[...v]),n=c.length-1,run=(v,i)=>[v[i][0]-v[i-1][0],v[i][1]-v[i-1][1]];
  const upright=i=>{const [x,y]=run(corners,i);return Math.abs(x)<Math.abs(y)};
  c[0]=[...p];c[n]=[...q];
  if(n===1){
    const k=upright(1)?0:1;
    if(Math.abs(p[k]-q[k])>.6){
      // A step in the middle joins two ends that no longer line up.
      const m=(p[1-k]+q[1-k])/2,at=v=>k?[m,v[1]]:[v[0],m];
      c.splice(1,0,at(p),at(q));
      if(Math.abs(p[k]-q[k])<4||Math.abs(m-p[1-k])<least)return null;
    }
    return Math.sign(q[1-k]-p[1-k])===Math.sign(run(corners,1)[1-k])&&Math.abs(q[1-k]-p[1-k])>=least?c:null;
  }
  c[1][upright(1)?0:1]=p[upright(1)?0:1];
  c[n-1][upright(n)?0:1]=q[upright(n)?0:1];
  for(let i=1;i<=n;i++){
    const k=upright(i)?1:0,was=run(corners,i)[k],now=run(c,i)[k];
    if(Math.abs(now)<Math.min(Math.abs(was),i===1||i===n?least:0)-.6||was*now<0&&(i===1||i===n))return null;
  }
  return c;
}
// Round the corners of a polyline.
function pathData(points,radius=8) {
  let d='M'+points[0].map(fmt);
  for(let i=1;i<points.length-1;i++){
    const [a,b,c]=points.slice(i-1,i+2),l=Math.hypot(b[0]-a[0],b[1]-a[1]),m=Math.hypot(c[0]-b[0],c[1]-b[1]),r=Math.min(radius,l/2,m/2);
    d+='L'+[b[0]-(b[0]-a[0])/l*r,b[1]-(b[1]-a[1])/l*r].map(fmt)+'Q'+b.map(fmt)+' '+[b[0]+(c[0]-b[0])/m*r,b[1]+(c[1]-b[1])/m*r].map(fmt);
  }
  return d+'L'+points.at(-1).map(fmt);
}

// Apply the lines to a diagram that Mermaid has already drawn. The view keeps
// Mermaid's own geometry, so update() can run on every pointer move.
const svgNS='http://www.w3.org/2000/svg';
const views=new WeakMap();
const assetOK=a=>!!a&&typeof a.url==='string'&&/^(?:data:image\/(?:png|jpeg|webp);base64,[a-zA-Z0-9+/]+=*|blob:\S+)$/.test(a.url)&&a.w>0&&a.h>0;
const paint=c=>palette[c]??[c,c,c];

class View {
  constructor(svg,options,source) {
    this.svg=svg;this.options=options;this.source=null;this.problems=[];
    if(!svg.isConnected||!svg.getScreenCTM())throw new Error('Put the Mermaid SVG in a visible document before applying annotations.');
    this.scene=scan(svg,source);this.kind=this.scene.kind;
    const {nodes,clusters,edges}=this.scene,traits=diagramKinds[this.kind]??{};
    this.movable=!!traits.move;this.stretch=!!traits.stretch;this.direct=!!traits.direct;
    const v=svg.viewBox.baseVal;
    this.view={x:v.x+v.width/2,y:v.y+v.height/2,w:v.width,h:v.height};
    this.maxWidth=svg.style.maxWidth;
    for(const p of [...nodes,...clusters]){
      p.base=this.baseOf(p);p.now={...p.base};
      p.transform=p.el.getAttribute('transform');
    }
    for(const e of edges)this.settle(e);
    nameParts(svg,this.scene);
    if(this.movable)this.prepare(nodes,clusters,edges);
    this.scene.contour=(n,x,y,u,v)=>this.contour(n,x,y,u,v);
    this.scene.pointed=n=>n.type!=='group'&&!!n.shape&&!this.square(n);
    this.layer=this.make('g',{class:'orbfin-annotations'});
    svg.append(this.layer);
  }
  make(tag,attrs={},style='') {
    const el=this.svg.ownerDocument.createElementNS(svgNS,tag);
    for(const [k,v] of Object.entries(attrs))el.setAttribute(k,v);
    // Inline style wins over the diagram's own CSS rules.
    if(style)el.setAttribute('style',style);
    return el;
  }
  matrix(el){return this.svg.getScreenCTM().inverse().multiply(el.getScreenCTM())}
  measure(el,screen=!el.getBBox) {
    // Text inside a foreignObject is HTML and only knows its place on screen.
    // So does a shape that CSS turns around its own center.
    const b=screen?el.getBoundingClientRect():el.getBBox(),m=screen?this.svg.getScreenCTM().inverse():this.matrix(el);
    const p=[[b.x,b.y],[b.x+b.width,b.y],[b.x,b.y+b.height],[b.x+b.width,b.y+b.height]].map(([x,y])=>new DOMPoint(x,y).matrixTransform(m));
    const x=p.map(q=>q.x),y=p.map(q=>q.y),l=Math.min(...x),t=Math.min(...y),r=Math.max(...x),d=Math.max(...y);
    return {x:(l+r)/2,y:(t+d)/2,w:r-l,h:d-t};
  }
  along(path,length){const p=path.getPointAtLength(length).matrixTransform(this.matrix(path));return [p.x,p.y]}
  square(n){return !n.within&&n.shape.tagName==='rect'&&!(+n.shape.getAttribute('rx')>8)||n.flat===true}

  // The box of a part before anything moves.
  baseOf(p) {
    if(p.type==='group')return this.measure(p.shape);
    if(p.point){const q=new DOMPoint(...p.point).matrixTransform(this.matrix(p.el));return {x:q.x,y:q.y,w:14,h:14}}
    const outer=this.movable&&p.shape?.tagName!=='rect'&&p.shape?.closest('.outer-path');
    const b=this.measure(outer&&outer!==p.shape?outer:p.el,p.turned);
    // Connectors meet in the middle of a junction, which shows nothing itself.
    if(p.dot)return {x:b.x,y:b.y,w:1,h:1};
    return p.el.tagName==='text'?{...b,caption:true}:b;
  }
  // Find the two parts that a connector joins. Its id may name them. When it
  // does not, or can be read in several ways, the drawn ends decide.
  settle(e) {
    if(e.from!==undefined)return;
    if(e.path.tagName==='line'){
      // A line cannot bend, so a part that moves needs a path in its place.
      const v=k=>+e.path.getAttribute(k)||0,path=this.make('path',{d:'M'+v('x1')+','+v('y1')+'L'+v('x2')+','+v('y2')});
      for(const {name,value} of e.path.attributes)if(!/^[xy][12]$/.test(name))path.setAttribute(name,value);
      path.style.fill='none';
      e.path.replaceWith(path);
      if(e.el===e.path)e.el=path;
      e.path=path;
    }
    const length=e.path.getTotalLength();
    if(!length){[e.a,e.b]=e.fits[0]??[];return}
    const {nodes,clusters}=this.scene,ends=[this.along(e.path,0),this.along(e.path,length)];
    const boxOf=n=>n.port?n.portBox??=this.measure(n.port):n.base;
    const away=(p,n)=>{const b=boxOf(n);return Math.hypot(Math.max(0,Math.abs(p[0]-b.x)-b.w/2),Math.max(0,Math.abs(p[1]-b.y)-b.h/2))};
    // An end inside a group does not touch it. Measure to its outline.
    const rim=(p,c)=>{const b=c.base,u=Math.abs(p[0]-b.x)-b.w/2,v=Math.abs(p[1]-b.y)-b.h/2;return u>0||v>0?Math.hypot(Math.max(0,u),Math.max(0,v)):Math.min(-u,-v)};
    if(e.fits.length){
      const score=f=>f.reduce((v,n,i)=>v+(n.type==='group'?rim:away)(ends[i],n),0);
      [e.a,e.b]=e.fits.length>1?[...e.fits].sort((p,q)=>score(p)-score(q))[0]:e.fits[0];
      return;
    }
    const near=p=>[...nodes.map(n=>[away(p,n),n]),...(this.movable?clusters.map(c=>[rim(p,c)+3,c]):[])].filter(([d])=>d<30).sort((a,b)=>a[0]-b[0])[0]?.[1];
    e.a=near(ends[0]);e.b=near(ends[1]);
  }

  prepare(nodes,clusters,edges) {
    // Version 12 draws plain boxes as sketch paths. Test the corners once.
    for(const n of nodes)if(n.shape&&n.shape.tagName!=='rect'&&n.flat===undefined){
      const b=n.base;
      n.flat=[[-1,-1],[1,-1],[1,1],[-1,1]].every(([u,v])=>this.inside(n,b.x+u*(b.w/2-3),b.y+v*(b.h/2-3)));
    }
    const holds=(c,n)=>n!==c&&Math.abs(n.base.x-c.base.x)+n.base.w/2<=c.base.w/2+1&&Math.abs(n.base.y-c.base.y)+n.base.h/2<=c.base.h/2+1;
    for(const c of clusters){
      c.inner=[...nodes,...clusters].filter(n=>holds(c,n));
      c.rects=(c.rects??[...c.el.querySelectorAll(':scope > rect')]).map(el=>({el,...Object.fromEntries(['x','y','width','height'].map(k=>[k,+el.getAttribute(k)||0]))}));
      c.titles=(c.titles??c.labels.slice(0,1)).map(el=>({el,transform:el.getAttribute('transform')}));
      c.titleBase=c.titles.length?this.measure(c.labels[0]??c.titles[0].el):null;
      // A title in the corner keeps its distance to the left side.
      c.left=!!c.titleBase&&Math.abs(c.titleBase.x-c.base.x)>12;
    }
    clusters.sort((a,b)=>a.base.w*a.base.h-b.base.w*b.base.h);
    for(const c of clusters)if(c.inner.length){
      const u=this.union(c.inner.map(n=>n.base)),b=c.base;
      c.pad=[u.x-u.w/2-b.x+b.w/2,u.y-u.h/2-b.y+b.h/2,b.x+b.w/2-u.x-u.w/2,b.y+b.h/2-u.y-u.h/2];
    }
    for(const e of edges){
      e.length=e.path.getTotalLength();
      if(!e.length)continue;
      e.d=e.path.getAttribute('d');e.style=e.path.getAttribute('style');
      e.end=[this.along(e.path,0),this.along(e.path,e.length)];
      const step=Math.min(4,e.length/4),q=[this.along(e.path,step),this.along(e.path,e.length-step)];
      e.dir=e.end.map((p,i)=>{const l=Math.hypot(p[0]-q[i][0],p[1]-q[i][1])||1;return [(p[0]-q[i][0])/l,(p[1]-q[i][1])/l]});
      e.middle=this.along(e.path,e.length/2);
      e.gap=e.end.map((p,i)=>this.gap([e.a,e.b][i],p,e.dir[i]));
      e.fixed=[...e.markers.map(el=>({el,end:this.nearest(el,e.end)})),...e.labels.map(el=>({el,label:true})),...e.ends.map(el=>({el,end:this.nearest(el,e.end)}))]
        .map(q=>({...q,base:this.measure(q.el),transform:q.el.getAttribute('transform')}));
      // The dash pattern of version 12 hides the line under the arrowhead.
      e.dash=e.style?.match(/stroke-dasharray:\s*0\s+([\d.]+)\s+[\d.]+\s+([\d.]+)\s*(?:;|$)/)?.slice(1).map(Number);
    }
    for(const el of this.scene.loose){
      const b=this.measure(el);let best=null;
      for(const e of edges)if(e.end)e.end.forEach((p,end)=>{const d=Math.hypot(p[0]-b.x,p[1]-b.y);if(!best||d<best.d)best={d,e,end}});
      best?.e.fixed.push({el,end:best.end,base:b,transform:el.getAttribute('transform'),terminal:true});
    }
    for(const e of edges)for(const q of e.fixed??[])if(e.ends.includes(q.el))q.terminal=true;
  }
  nearest(el,ends){const b=this.measure(el);const d=ends.map(p=>Math.hypot(p[0]-b.x,p[1]-b.y));return d[0]<d[1]?0:1}
  inside(n,x,y) {
    if(typeof n.shape?.isPointInFill!=='function')return true;
    return n.shape.isPointInFill(new DOMPoint(x,y).matrixTransform(this.matrix(n.shape).inverse()));
  }
  // Walk from the bounding box towards the center until the shape begins.
  contour(n,x,y,u,v) {
    if(n.type==='group'||!n.shape||this.square(n))return [x,y];
    const far=Math.max(n.now.w,n.now.h)/2;
    for(let i=0;i<=far;i++)if(this.inside(n,x+u*i,y+v*i))return [x+u*i,y+v*i];
    return [x,y];
  }
  // How far a connector stopped short of the shape, for its arrowhead.
  gap(n,p,dir) {
    if(!n)return 0;
    const within=(x,y)=>n.type==='group'||!n.shape||this.square(n)?Math.abs(x-n.base.x)<=n.base.w/2&&Math.abs(y-n.base.y)<=n.base.h/2:this.inside(n,x,y);
    for(let i=0;i<=30;i++)if(within(p[0]+dir[0]*i,p[1]+dir[1]*i))return i;
    return 0;
  }
  union(list) {
    const l=Math.min(...list.map(b=>b.x-b.w/2)),r=Math.max(...list.map(b=>b.x+b.w/2)),t=Math.min(...list.map(b=>b.y-b.h/2)),d=Math.max(...list.map(b=>b.y+b.h/2));
    return {x:(l+r)/2,y:(t+d)/2,w:r-l,h:d-t};
  }

  // ---- Targets ----
  find(name) {
    const {nodes,clusters,edges}=this.scene,named=t=>[nodes,clusters,edges].map(l=>l.find(p=>p.target===t)).find(Boolean);
    const exact=named(canonicalTarget(name));
    if(exact)return exact;
    const {ends,number}=targetEnds(name);
    if(ends.length===2){
      // The ends may be written differently, such as "Buy" and Buy.
      const [a,b]=ends.map(t=>this.find(t));
      return a?.target&&b?.target?edges.find(e=>e.target===canonicalTarget((a.alias??a.target)+'->'+(b.alias??b.target)+number)):undefined;
    }
    // Quotes are for the text on screen. A diagram without ids in its source
    // does not need them.
    const [,raw,word,k]=name.match(/^(?:("(?:\\.|[^"\\])*")|(.+?))(?:#(\d+))?$/)??[];
    if(!raw&&!nodes.some(n=>n.target?.[0]==='"'))return undefined;
    const text=plain(raw?JSON.parse(raw):word),hit=this.scene.texts.filter(t=>t.text===text)[(k??1)-1];
    return hit?.part??(hit&&{type:'text',target:name,el:hit.el});
  }
  boxOf(p) {
    if(p.type==='node'||p.type==='group')return p.now;
    if(p.type==='edge'){
      if(p.labels.length)return {...this.union(p.labels.map(l=>this.measure(l))),caption:true};
      const length=p.path.getTotalLength(),[x,y]=this.along(p.path,length/2);
      return {x,y,w:0,h:0};
    }
    return {...this.measure(p.el),caption:true};
  }
  // Everything an annotation can name, for menus and completion.
  targets() {
    const {nodes,clusters,edges}=this.scene;
    return [...nodes,...clusters,...edges].filter(p=>p.target!=null).map(p=>({target:p.target,type:p.type,label:p.labels.length>1?p.labels.map(l=>l.textContent.trim()).join('\n'):p.name,
      movable:this.movable&&p.type!=='edge',box:(({x,y,w,h})=>({x,y,w,h}))(this.boxOf(p))}));
  }
  local(clientX,clientY){const p=new DOMPoint(clientX,clientY).matrixTransform(this.svg.getScreenCTM().inverse());return [p.x,p.y]}
  // The part or annotation under the pointer, or null.
  targetAt(clientX,clientY) {
    const {nodes,clusters,edges}=this.scene;
    for(const el of this.svg.ownerDocument.elementsFromPoint(clientX,clientY)){
      if(!this.svg.contains(el)||el===this.svg)continue;
      const mark=el.closest('[data-orbfin-id]');
      if(mark)return {target:mark.getAttribute('data-orbfin-id'),type:'annotation'};
      // Points on one line share its element. Those are found by distance.
      const p=[...nodes,...edges].find(q=>!q.point&&(q.el.contains(el)||q.labels.some(l=>l.contains(el))));
      if(p?.target!=null)return {target:p.target,type:p.type};
    }
    const at=this.local(clientX,clientY),reach=9/(this.svg.getScreenCTM().a||1);let best=null;
    const dot=nodes.filter(n=>n.point).map(n=>[Math.hypot(n.now.x-at[0],n.now.y-at[1]),n]).sort((a,b)=>a[0]-b[0])[0];
    if(dot&&dot[0]<reach+5)return {target:dot[1].target,type:'node'};
    for(const e of edges)if(e.target!=null){
      const length=e.path.getTotalLength();
      for(let l=0;l<=length;l+=6){const [x,y]=this.along(e.path,l),d=Math.hypot(x-at[0],y-at[1]);if(d<reach&&(!best||d<best.d))best={d,e}}
    }
    if(best)return {target:best.e.target,type:'edge'};
    const inside=[...clusters].sort((a,b)=>a.now.w*a.now.h-b.now.w*b.now.h).find(c=>Math.abs(at[0]-c.now.x)<=c.now.w/2&&Math.abs(at[1]-c.now.y)<=c.now.h/2);
    return inside?{target:inside.target,type:'group'}:null;
  }
  // The point as at=[x%,y%] inside an annotation or a part.
  percentAt(name,clientX,clientY) {
    const b=this.boxes?.get(name)??(this.find(name)&&this.boxOf(this.find(name)));
    if(!b?.w||!b.h)return null;
    const p=this.local(clientX,clientY),cut=v=>Math.round(Math.max(0,Math.min(100,v*100+50))*10)/10+'%';
    return [cut((p[0]-b.x)/b.w),cut((p[1]-b.y)/b.h)];
  }
  // A new source in which a part or an annotation is dx, dy further on.
  move(name,dx,dy,source=this.source) {
    const doc=parse(source),n=doc.items.find(q=>q.id===name);
    if(n){
      const from=n.offset??this.offsets.get(name);
      if(n.type==='frame'||!from)throw new Error('This annotation follows its target.');
      return setItem(source,name,{offset:[Math.round(from[0]+dx),Math.round(from[1]+dy)]});
    }
    const p=this.find(name);
    if(!p||!this.movable||!['node','group'].includes(p.type))throw new Error('This part cannot be moved.');
    const old=doc.parts.find(q=>canonicalTarget(q.target)===canonicalTarget(name))?.move??[0,0],next=[Math.round(old[0]+dx),Math.round(old[1]+dy)];
    return setPart(source,name,{move:next[0]||next[1]?next:null});
  }

  // ---- Drawing ----
  update(source) {
    const doc=parse(source);
    if(this.source!==null&&doc.body.trim()!==parse(this.source).body.trim())
      throw new Error('The diagram itself has changed. Render it with Mermaid again, then apply.');
    this.source=source;this.problems=[...doc.problems];
    const report=(code,message,o,more)=>this.problems.push(problem(code,message,{line:doc.marks.get(o)?.line,...(o?.id?{id:o.id}:{}),...more}));
    this.layer.replaceChildren();this.boxes=new Map();this.offsets=new Map();
    const lines=[...doc.parts,...doc.items];
    // A type that is not known yet still offers every text on it.
    const {nodes,clusters,texts}=this.scene;
    if(lines.length&&!(this.kind?nodes.length||clusters.length:texts.length))
      this.problems.push(problem('unreadable-diagram','No parts were recognized in the output of this Mermaid version. Nothing was applied.'));
    else this.draw(doc,report);
    this.frame();
    return this;
  }
  draw(doc,report) {
    const missing=t=>/^[^"]*--|==|-\.|~/.test(t)?' Write a connector as from->to, whatever its line looks like.':' Check the name, or use the displayed "text".';
    const moves=new Map(),looks=[];
    for(const o of doc.parts){
      const p=this.find(o.target);
      if(!p){report('missing-target','No part '+o.target+' in this diagram.'+missing(o.target),o,{target:o.target});continue}
      if(o.move){
        if(this.movable&&['node','group'].includes(p.type))moves.set(p,o.move);
        else report('immovable',this.movable?'Only nodes and groups can move.':'Positions carry meaning in this diagram. move is ignored.',o,{target:o.target});
      }
      if(o.icon||o.image)looks.push([p,o]);
    }
    if(this.movable)this.arrange(moves);
    for(const [p,o] of looks)this.decorate(p,o,report);

    const {nodes,clusters,edges}=this.scene,ids=new Map(doc.items.map(n=>[n.id,n]));
    const solid=nodes.map(n=>n.now);
    const wires=edges.flatMap(e=>{
      const b=this.boxOf(e),length=e.path.getTotalLength(),n=Math.max(1,Math.min(24,Math.ceil(length/40))),list=[];
      for(let i=0;i<n;i++)list.push({...segmentBox(this.along(e.path,length*i/n),this.along(e.path,length*(i+1)/n)),weight:60});
      return b.w?[...list,{...b,weight:500}]:list;
    }).concat(clusters.filter(c=>c.titleNow).map(c=>({...c.titleNow,weight:500})),
      this.movable?[]:[...this.scene.texts.filter(t=>t.el).map(t=>t.el),...nodes.flatMap(n=>n.labels.filter(l=>!n.el.contains(l)))].map(el=>({...this.measure(el),weight:900})));
    for(const n of ids.values())if(this.find(n.id))report('ambiguous-id','The diagram also has a part named '+n.id+'. Choose another id.',n);
    const cycles=new Set();
    for(const n of annotationOrder(doc.items,q=>cycles.add(q))){
      const to=n[annotationSpec[n.type].verb],parent=ids.get(to);
      if(cycles.has(n)){report('circular','Annotations refer to each other in a circle.',n,{target:to});continue}
      const p=parent?null:this.find(to);
      if(parent&&!this.boxes.has(to)){report('missing-target','The target '+to+' is not shown.',n,{target:to});continue}
      if(!parent&&!p){report('missing-target','No part '+to+' in this diagram.'+missing(to),n,{target:to});continue}
      const target=parent?this.boxes.get(to):this.boxOf(p);
      const others=[...solid,...this.boxes.values()].filter(b=>b!==target).concat(wires.filter(b=>b.x!==target.x||b.y!==target.y));
      const asset=n.type==='image'?this.asset(n.src,report,n):null;
      const holder=p?.type==='text'&&nodes.find(q=>q.el.contains(p.el));
      const around=holder?{...target,x:holder.now.x,w:holder.now.w,beside:true}:target;
      const box=annotationBox(n,target,others,this.view,asset,around),point=annotationPoint(n,target);
      const pin=p&&n.at===undefined?this.pinOf(p):null;
      if(pin&&n.type==='badge'&&!n.offset){box.x=pin.x;box.y=pin.y}
      box.image=n.type==='image';
      this.boxes.set(n.id,box);
      if(n.type!=='frame')this.offsets.set(n.id,[box.x-point.x,box.y-point.y]);
      const reach=p?.shape&&this.movable&&!(p.type==='group')&&!this.square(p)?(u,v)=>{
        const far=Math.min(p.now.w/2/(Math.abs(u)||1e-9),p.now.h/2/(Math.abs(v)||1e-9)),q=this.contour(p,p.now.x+u*far,p.now.y+v*far,-u,-v);
        return Math.hypot(q[0]-p.now.x,q[1]-p.now.y);
      }:null;
      this.paint(n,box,pin??annotationTip(n,target,box,reach),asset,!!target.image,to,pin&&p.shape);
    }
  }
  // The point that stands for a shape which is not a box: the widest clear spot
  // of an area, or the most separate point of an outline.
  pinOf(p) {
    if(!p.pin||!p.shape)return null;
    if(p.pinned)return p.pinned;
    this.words??=this.scene.texts.flatMap(t=>t.el?[t.el]:t.part.labels).map(el=>this.measure(el));
    const b=p.base,rivals=this.scene.nodes.filter(q=>q!==p&&q.pin&&q.shape);
    const off=(x,y)=>Math.min(1e9,...this.words.map(w=>Math.hypot(Math.max(0,Math.abs(x-w.x)-w.w/2),Math.max(0,Math.abs(y-w.y)-w.h/2))));
    let points=[],bad=[];
    if(p.pin==='line'){
      const trace=q=>q.trace??=Array.from({length:72},(_,i)=>this.along(q.shape,q.shape.getTotalLength()*i/72));
      points=trace(p);bad=rivals.flatMap(trace);
    }else{
      // Smaller areas on top, such as the overlap of two sets, are not its own.
      const over=rivals.filter(q=>q.base.w*q.base.h<b.w*b.h||q.el.matches('.venn-circle')&&p.el.matches('.venn-circle')),n=26;
      const own=[];
      for(let i=0;i<=n;i++)for(let j=0;j<=n;j++){
        const x=b.x+(i/n-.5)*b.w,y=b.y+(j/n-.5)*b.h;
        if(!this.inside(p,x,y)){bad.push([x,y]);continue}
        own.push([x,y]);
        (over.some(q=>this.inside(q,x,y))?bad:points).push([x,y]);
      }
      if(!points.length)points=own;
    }
    let best=null;
    for(const [x,y] of points){
      const room=Math.min(off(x,y),...bad.map(q=>Math.hypot(q[0]-x,q[1]-y)));
      if(!best||room>best.room)best={x,y,room};
    }
    return p.pinned=best?{x:best.x,y:best.y}:{x:b.x,y:b.y};
  }
  asset(name,report,o) {
    const a=has(this.options.assets??{},name)?this.options.assets[name]:null;
    if(assetOK(a))return a;
    report('missing-asset','No image named '+name+'.',o);return null;
  }

  arrange(moves) {
    const {nodes,clusters,edges}=this.scene,parts=[...nodes,...clusters],set=(el,t)=>t?el.setAttribute('transform',t):el.removeAttribute('transform');
    const prefix=(q,x,y)=>set(q.el,[x||y?'translate('+fmt(x)+','+fmt(y)+')':'',q.transform??''].filter(Boolean).join(' '));
    for(const p of parts)p.shift=[...(moves.get(p)??[0,0])];
    // Moving a group carries everything inside it.
    for(const p of parts)for(const c of clusters)if(c.inner.includes(p)&&moves.has(c)){p.shift[0]+=moves.get(c)[0];p.shift[1]+=moves.get(c)[1]}
    for(const n of nodes){
      n.now={...n.base,x:n.base.x+n.shift[0],y:n.base.y+n.shift[1]};
      prefix(n,...n.shift);
    }
    for(const c of clusters){
      const b=c.base,rigid=!c.pad||c.inner.every(n=>n.shift[0]===c.shift[0]&&n.shift[1]===c.shift[1]);
      if(rigid)c.now={...b,x:b.x+c.shift[0],y:b.y+c.shift[1]};
      else{
        // Keep the original margins around parts that moved individually.
        const u=this.union(c.inner.map(n=>n.now)),[l,t,r,d]=c.pad;
        const x=[u.x-u.w/2-l,u.x+u.w/2+r],y=[u.y-u.h/2-t,u.y+u.h/2+d];
        c.now={x:(x[0]+x[1])/2,y:(y[0]+y[1])/2,w:x[1]-x[0],h:y[1]-y[0]};
      }
      const left=c.now.x-c.now.w/2-b.x+b.w/2,top=c.now.y-c.now.h/2-b.y+b.h/2;
      for(const r of c.rects){
        const v={x:r.x+left,y:r.y+top,width:Math.max(1,r.width+c.now.w-b.w),height:Math.max(1,r.height+c.now.h-b.h)};
        for(const k in v)r.el.setAttribute(k,fmt(v[k]));
      }
      if(c.titleBase){
        const dx=c.left?left:c.now.x-b.x;
        for(const q of c.titles)prefix(q,dx,top);
        c.titleNow={...c.titleBase,x:c.titleBase.x+dx,y:c.titleBase.y+top};
      }
    }
    const delta=n=>n?['x','y','w','h'].map(k=>n.now[k]-n.base[k]):[0,0,0,0];
    const open=[];
    for(const e of edges){
      if(!e.end)continue;
      const a=delta(e.a),b=delta(e.b),still=a.every((v,i)=>Math.abs(v-b[i])<.01)&&Math.abs(a[2])<.01&&Math.abs(a[3])<.01;
      if(!still&&e.a&&e.b&&e.a!==e.b){
        if(this.stretch)this.follow(e,a,b);
        else open.push(e);
        continue;
      }
      const [x,y]=still||e.a===e.b?a:[0,0];
      e.moved=!!(x||y);
      e.path.setAttribute('d',e.d);
      e.style===null?e.path.removeAttribute('style'):e.path.setAttribute('style',e.style);
      set(e.path,x||y?'translate('+fmt(x)+','+fmt(y)+')':'');
      for(const q of e.fixed)prefix(q,x,y);
    }
    const taken=edges.filter(e=>e.end&&!open.includes(e)).flatMap(e=>e.labels.map(l=>this.measure(l)));
    // Keep the course that Mermaid chose while it still works.
    const rest=[];
    this.scene.lines=edges.filter(e=>e.end&&!open.includes(e)&&!this.stretch).map(e=>{
      const [x,y]=e.a?.shift??[0,0];
      return this.cornersOf(e)?.map(p=>[p[0]+(e.moved?x:0),p[1]+(e.moved?y:0)]);
    }).filter(Boolean);
    for(const e of open){
      const points=this.direct?this.straight(e):this.keep(e);
      if(points){this.scene.lines.push(points);this.redraw(e,points,prefix,taken,!this.direct)}
      else rest.push(e);
    }
    for(const [e,points] of routeEdges(rest,this.scene))this.redraw(e,points,prefix,taken);
  }
  cornersOf(e) {
    if(e.corners!==undefined)return e.corners;
    // Read the original line, wherever it is now.
    const now=e.path.getAttribute('d'),place=e.path.getAttribute('transform');
    e.path.setAttribute('d',e.d);e.path.removeAttribute('transform');
    const n=Math.min(1500,Math.ceil(e.length*2));
    e.corners=cornersOf(Array.from({length:n+1},(_,i)=>this.along(e.path,e.length*i/n)));
    e.path.setAttribute('d',now);
    if(place!==null)e.path.setAttribute('transform',place);
    return e.corners;
  }
  keep(e) {
    const corners=this.cornersOf(e);
    if(!corners||corners.length===2&&Math.min(...[0,1].map(k=>Math.abs(corners[0][k]-corners[1][k])))>.6)return null;
    // A group may also have changed its size.
    const [p,q]=[e.a,e.b].map((n,i)=>['x','y'].map((k,j)=>n.now[k]+(e.end[i][j]-n.base[k])*(n.now['wh'[j]]/(n.base['wh'[j]]||1))));
    const points=followCorners(corners,p,q,12);
    if(!points)return null;
    // The new course must not cross parts that the old one avoided.
    const hits=(list,box,air)=>list.some((v,i)=>i&&overlaps({...box,w:box.w+air,h:box.h+air},segmentBox(list[i-1],v)));
    for(const n of this.scene.nodes)if(!n.dot){
      const air=n===e.a||n===e.b?-4:4;
      if(hits(points,n.now,air)&&!hits(corners,n.base,air))return null;
    }
    return points;
  }
  // The line between two centers, from outline to outline.
  straight(e) {
    const {x,y}=e.a.now,l=Math.hypot(e.b.now.x-x,e.b.now.y-y)||1,dir=[(e.b.now.x-x)/l,(e.b.now.y-y)/l];
    const end=(n,s,gap)=>{
      const [u,v]=[dir[0]*s,dir[1]*s],far=Math.min(n.now.w/2/(Math.abs(u)||1e-9),n.now.h/2/(Math.abs(v)||1e-9));
      const q=this.contour(n,n.now.x+u*far,n.now.y+v*far,-u,-v);
      return [q[0]+u*gap,q[1]+v*gap];
    };
    return [end(e.a,1,e.gap[0]),end(e.b,-1,e.gap[1])];
  }
  // Shift every point of a line by its share of what its two ends moved.
  follow(e,a,b) {
    const {e:x,f:y}=this.matrix(e.path),[p,q]=e.end;
    e.path.setAttribute('d',e.d.replace(/(-?[\d.]+(?:e-?\d+)?)[\s,]+(-?[\d.]+(?:e-?\d+)?)/gi,(m,u,v)=>{
      const near=Math.hypot(+u+x-p[0],+v+y-p[1]),far=Math.hypot(+u+x-q[0],+v+y-q[1]),t=near/(near+far||1);
      return fmt(+u+a[0]+(b[0]-a[0])*t)+','+fmt(+v+a[1]+(b[1]-a[1])*t);
    }));
  }
  redraw(e,points,prefix,taken,kept=false) {
    e.path.removeAttribute('transform');
    const back=this.matrix(e.path).inverse(),local=p=>{const q=new DOMPoint(p[0],p[1]).matrixTransform(back);return [q.x,q.y]};
    e.path.setAttribute('d',pathData(points.map(local)));
    if(e.style!==null)e.path.setAttribute('style',e.style.replace(/stroke-dash(?:array|offset):[^;]*;?/g,''));
    if(e.dash){
      const [head,tail]=e.dash;
      e.path.style.strokeDasharray=[0,head,fmt(Math.max(1,e.path.getTotalLength()-head-tail)),tail].join(' ');
    }
    const ends=[[points[0],points[1]],[points.at(-1),points.at(-2)]].map(([p,q])=>{const l=Math.hypot(p[0]-q[0],p[1]-q[1])||1;return {p,dir:[(p[0]-q[0])/l,(p[1]-q[1])/l]}});
    // Put captions on the longest straight run, clear of the other captions.
    const runs=[];
    for(let i=1;i<points.length;i++){
      const [p,q]=[points[i-1],points[i]],s=segmentBox(p,q),l=(s.w+s.h)*(s.h<1?1.2:1);
      for(const t of [.5,.25,.75])runs.push({x:p[0]+(q[0]-p[0])*t,y:p[1]+(q[1]-p[1])*t,l:t===.5?l:l*.6});
    }
    const label=e.fixed.find(q=>q.label)?.base;
    const covered=s=>label?taken.reduce((v,b)=>v+Math.max(0,(label.w+b.w)/2+4-Math.abs(s.x-b.x))*Math.max(0,(label.h+b.h)/2+4-Math.abs(s.y-b.y)),0):0;
    const run=runs.map(s=>({...s,covered:covered(s)})).sort((a,b)=>a.covered-b.covered||b.l-a.l)[0];
    if(kept&&label&&e.corners.length===points.length){
      // A caption stays on the same stretch of the line.
      let best=null;
      for(let i=1;i<points.length;i++){
        const [p,q]=[e.corners[i-1],e.corners[i]],u=[q[0]-p[0],q[1]-p[1]],t=Math.max(0,Math.min(1,((label.x-p[0])*u[0]+(label.y-p[1])*u[1])/(u[0]**2+u[1]**2||1)));
        const off=[label.x-p[0]-u[0]*t,label.y-p[1]-u[1]*t],d=Math.hypot(...off);
        if(!best||d<best.d)best={d,x:points[i-1][0]+(points[i][0]-points[i-1][0])*t+off[0],y:points[i-1][1]+(points[i][1]-points[i-1][1])*t+off[1]};
      }
      if(!covered(best))Object.assign(run,best);
    }
    if(label)taken.push({...label,x:run.x,y:run.y});
    for(const q of e.fixed){
      if(q.label){prefix(q,run.x-q.base.x,run.y-q.base.y);continue}
      const {p,dir}=ends[q.end];
      if(q.terminal){
        prefix(q,p[0]-dir[0]*14+Math.abs(dir[1])*14-q.base.x,p[1]-dir[1]*14-Math.abs(dir[0])*14-q.base.y);
        continue;
      }
      // Carry an arrowhead from the old end of the line to the new one.
      const o=e.end[q.end],d=e.dir[q.end],turn=(Math.atan2(dir[1],dir[0])-Math.atan2(d[1],d[0]))*180/Math.PI;
      const from=local(o),to=local(p);
      q.el.setAttribute('transform',['translate('+to.map(fmt)+')','rotate('+fmt(turn)+')','translate('+from.map(v=>fmt(-v))+')',q.transform??''].filter(Boolean).join(' '));
    }
  }

  // An icon or a small picture on the corner of a part.
  decorate(p,o,report) {
    const b=this.boxOf(p),size=o.image?40:28,pin=this.pinOf(p);
    // On a low part the corner would cover the text. Stand in front of it.
    const low=!this.movable&&b.h<34;
    const x=pin?pin.x-size/2:low?b.x-b.w/2-size-3:b.x-b.w/2-(o.image?14:9),y=pin||low?(pin??b).y-size/2:b.y-b.h/2-(o.image?18:11);
    const g=this.make('g',{'data-orbfin-look':o.target,transform:'translate('+fmt(x)+','+fmt(y)+')'},'pointer-events:none');
    const color=palette.navy[1];
    if(o.image){
      const a=this.asset(o.image,report,o);
      if(!a)return;
      g.append(this.make('image',{href:a.url,width:size,height:size,preserveAspectRatio:'xMidYMid slice'},'clip-path:inset(0 round 8px)'),
        this.make('rect',{width:size,height:size,rx:8},'fill:none;stroke:'+color+';stroke-width:2px'));
    }else{
      const art=has(this.options.icons??{},o.icon)?this.options.icons[o.icon]:null;
      if(!art){report('missing-icon','No icon named '+o.icon+'.',o);return}
      const inner=this.make('svg',{x:5,y:5,width:18,height:18,viewBox:'0 0 24 24'},'width:18px;height:18px;fill:none;stroke:#fff;stroke-width:2.1px;stroke-linecap:round;stroke-linejoin:round');
      inner.innerHTML=art;
      g.append(this.make('rect',{width:size,height:size,rx:7},'fill:'+color+';stroke:var(--orbfin-paper,#fff);stroke-width:2px'),inner);
    }
    this.layer.append(g);
  }
  paint(n,b,tip,asset,onImage,to,outline) {
    const [,strong,ink]=paint(n.color??(n.type==='image'?'gray':'red')),paper='var(--orbfin-paper,#fff)';
    const g=this.make('g',{'data-orbfin-id':n.id,'data-orbfin-target':to});
    const rect=(style,more={})=>this.make('rect',{x:fmt(b.x-b.w/2),y:fmt(b.y-b.h/2),width:fmt(b.w),height:fmt(b.h),...more},style);
    const write=(text,font,fill)=>{
      const rows=text.split('\n'),line=font*1.35;
      return rows.map((s,i)=>{
        const t=this.make('text',{x:fmt(b.x),y:fmt(b.y+(i-(rows.length-1)/2)*line+font*.36)},
          'font:700 '+font+'px system-ui,Yu Gothic,Hiragino Sans,Noto Sans CJK JP,sans-serif;fill:'+fill+';stroke:none;text-anchor:middle;dominant-baseline:auto;pointer-events:none');
        t.textContent=s;return t;
      });
    };
    if(n.type!=='frame'&&n.type!=='badge'){
      const leader=annotationLeader(b,tip),thin=n.type==='image';
      if(leader){
        const d=Math.hypot(b.x-tip.x,b.y-tip.y),u=(tip.x-b.x)/d,v=(tip.y-b.y)/d,k=1/Math.max(2*Math.abs(u)/b.w,2*Math.abs(v)/b.h);
        g.append(this.make('path',{d:'M'+[b.x+u*k,b.y+v*k].map(fmt)+'L'+[tip.x,tip.y].map(fmt)},'fill:none;stroke:'+strong+';stroke-width:'+(thin?1.5:2)+'px;pointer-events:none'+(thin?';stroke-dasharray:6 4':'')));
      }
      if(leader||n.at!==undefined)g.append(this.make('circle',{cx:fmt(tip.x),cy:fmt(tip.y),r:thin?3:4.5},'fill:'+strong+';stroke:'+paper+';stroke-width:1.5px;pointer-events:none'));
    }
    if(n.type==='note')g.append(rect('fill:'+paper+';stroke:'+strong+';stroke-width:2px',{rx:6}),...write(b.display,annotationStyle.note.font,'var(--orbfin-ink-'+(n.color??'red').replace('#','')+','+ink+')'));
    else if(n.type==='badge')g.append(rect('fill:'+strong+';stroke:'+paper+';stroke-width:2px',{rx:fmt(b.h/2)}),...write(n.text,annotationStyle.badge.font,light(strong)?'#152a43':'#fff'));
    else if(n.type==='frame'){
      const style='fill:none;stroke:'+strong+';stroke-width:3px;pointer-events:stroke'+(n.dashed?';stroke-dasharray:8 6':'');
      if(outline){
        // Follow the shape. A box around a slice would cut through the others.
        const m=this.matrix(outline);
        g.append(this.make('path',{d:outline.getAttribute('d'),transform:'matrix('+[m.a,m.b,m.c,m.d,m.e,m.f]+')'},style+';vector-effect:non-scaling-stroke'));
      }else g.append(rect(style,{rx:onImage?2:10}));
    }
    else{
      if(asset){
        const pic=this.make('image',{x:fmt(b.x-b.w/2),y:fmt(b.y-b.h/2),width:fmt(b.w),height:fmt(b.h),href:asset.url,preserveAspectRatio:'xMidYMid meet'});
        if(n.alt){const t=this.make('title');t.textContent=n.alt;pic.append(t)}
        g.append(pic);
      }else g.append(rect('fill:#f1f4f8;stroke:none'));
      g.append(rect('fill:transparent;stroke:'+strong+';stroke-width:1.5px'));
    }
    this.layer.append(g);
  }
  // Extend the page only as far as the content needs.
  frame() {
    const {nodes,clusters,edges}=this.scene,list=[this.view],pad=(b,k)=>({...b,w:b.w+k,h:b.h+k});
    if(this.movable){
      for(const p of [...nodes,...clusters])if(p.shift&&(p.now.x!==p.base.x||p.now.y!==p.base.y||p.now.w!==p.base.w||p.now.h!==p.base.h))list.push(pad(p.now,20));
      for(const e of edges)if(e.end&&(e.path.getAttribute('d')!==e.d||e.path.hasAttribute('transform')))list.push(pad(this.measure(e.path),20),...e.labels.map(l=>this.measure(l)));
    }
    for(const b of this.boxes.values())list.push(pad(b,12));
    for(const g of this.layer.querySelectorAll('[data-orbfin-look]'))list.push(pad(this.measure(g),6));
    const u=this.union(list);
    this.svg.setAttribute('viewBox',[u.x-u.w/2,u.y-u.h/2,u.w,u.h].map(fmt).join(' '));
    // Mermaid caps the width in pixels. Grow the cap to keep the text size.
    if(this.maxWidth.endsWith('px'))this.svg.style.maxWidth=fmt(parseFloat(this.maxWidth)*u.w/this.view.w)+'px';
  }
}
const light=hex=>{const [r,g,b]=hex.slice(1).match(/../g).map(v=>parseInt(v,16));return r*.299+g*.587+b*.114>161};

// Apply the lines in source to an SVG that Mermaid drew from the same source.
function apply(svg,source,options={}) {
  let view=views.get(svg);
  if(!view)views.set(svg,view=new View(svg,options,source));
  else view.options={...view.options,...options};
  return view.update(source);
}
let serial=0;
// Render with the host's own Mermaid and apply. Returns the view.
async function render(mermaid,container,source,options={}) {
  const {svg,bindFunctions}=await mermaid.render(options.id??'orbfin-mermaid-'+(++serial),source);
  container.innerHTML=svg;
  const el=container.querySelector('svg');
  bindFunctions?.(container);
  return apply(el,source,options);
}
return Object.freeze({version:'0.10.0',kinds:Object.freeze(Object.keys(diagramKinds)),parse,describe,strip,add,setPart,setItem,remove,rename,apply,render});

})();
export default OrbfinMermaid;
export const {version,kinds,parse,describe,strip,add,setPart,setItem,remove,rename,apply,render}=OrbfinMermaid;
