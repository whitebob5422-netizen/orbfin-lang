// Orbfin figures: shapes, photographs, magnified details and annotations.
// Statements keep their tokens and comments. Only the edited ones are rewritten.
const quotedText='"(?:[^"\\\\]|\\\\.)*"';
const annotationTypes={note:'labels',badge:'labels',frame:'labels',image:'shows'};
const pageAir=20;
const near=(a,b,air=0)=>Math.abs(a[0]-b[0])<(a[2]+b[2])/2+air&&Math.abs(a[1]-b[1])<(a[3]+b[3])/2+air;
const numbers=s=>(String(s??'').match(/-?[\d.]+/g)??[]).map(Number);
const list=v=>'['+v.join(',')+']';
const figure={
  // Tokens after the text: key=value, flags, and "labels target".
  tokens(s) {
    const out=[];
    for(const m of s.matchAll(/(?:labels|shows)\s+\S+|[^\s=]+\s*=\s*(?:"(?:[^"\\]|\\.)*"|\[(?:[^[\]]|\[[^\]]*\])*\]|[^\s{]+)|[^\s{]+/g))out.push(m[0]);
    return out;
  },
  cut(s) {
    // Split off a trailing comment, which may not start inside quotes.
    const m=s.match(/^((?:"(?:[^"\\]|\\.)*"|(?!\/\/)[^"])*)(\/\/.*)$/);
    return m?[m[1],m[2]]:[s,''];
  },
  parse(source,engine,assets) {
    const M={items:new Map(),order:[],edges:[],relations:[],lines:source.split('\n'),slide:null,width:900,height:560,bounds:{},area:{},engine,assets};
    const open=[];
    const read=(x,rest)=>{
      const [body,comment]=this.cut(rest),brace=/\{\s*$/.test(body);
      x.comment=comment;x.block=brace;x.tokens=this.tokens(brace?body.replace(/\{\s*$/,''):body);
    };
    for(let i=0;i<M.lines.length;i++){
      const at=i;let text=M.lines[i];
      // A long statement may go on with key=value lines.
      while(/^\s*[A-Za-z_]\w*\s*(:|<->|->|--)/.test(text)&&!this.cut(text)[1]&&/^\s+[A-Za-z_]\w*\s*=/.test(M.lines[i+1]??''))text+=' '+M.lines[++i].trim();
      const s=text.trim();let m;
      if(/^slide\b/.test(s)){M.slide=at;continue}
      if(/^\}/.test(s)){const b=open.pop();if(b)b.end=i;continue}
      if(m=s.match(new RegExp('^([A-Za-z_]\\w*)\\s*:\\s*([A-Za-z_]\\w*)\\s*('+quotedText+')?\\s*(.*)$'))){
        const x={id:m[1],type:m[2],text:m[3]===undefined?undefined:JSON.parse(m[3]),line:at,last:i,end:i,parent:open.at(-1)??null};
        read(x,m[4]);M.items.set(x.id,x);M.order.push(x.id);
        if(x.block)open.push(x);
        continue;
      }
      if(m=s.match(/^rel\s+(\S+)\s+(\w+)\s+(\S+)/)){M.relations.push({line:at,from:m[1],kind:m[2],to:m[3]});continue}
      if(m=s.match(new RegExp('^([A-Za-z_]\\w*)\\s*(<->|->|--)\\s*([A-Za-z_]\\w*)\\s*('+quotedText+')?\\s*(.*)$'))){
        const e={i:M.edges.length,line:at,last:i,from:m[1],arrow:m[2],to:m[3],text:m[4]===undefined?undefined:JSON.parse(m[4])};
        read(e,m[5]);M.edges.push(e);
      }
    }
    for(const x of M.items.values())x.note=annotationTypes[x.type]&&x.tokens.some(t=>/^(labels|shows)\s/.test(t))?x.tokens.find(t=>/^(labels|shows)\s/.test(t)).replace(/^\w+\s+/,''):null;
    try{
      const d=engine.describe(source,assets);
      for(const n of d.nodes)M.bounds[n.id]=n.bounds;
      // Percentages count from the picture itself, which may not fill its box.
      M.area={...M.bounds};
      for(const x of M.items.values()){
        const b=M.bounds[x.id],a=x.type==='image'&&!x.note&&assets?.[JSON.parse(this.get(x,'src')??'null')??x.id];
        if(b&&a?.w){const k=Math[/cover/.test(this.get(x,'fit')??'')?'max':'min'](b[2]/a.w,b[3]/a.h);M.area[x.id]=[b[0],b[1],a.w*k,a.h*k]}
      }
      if(d.slide){M.width=d.slide.w;M.height=d.slide.h}
      M.placed=d.annotations??[];M.drawn=d.edges;
    }catch{M.placed=[]}
    M.photo=M.order.find(id=>M.items.get(id).type==='image'&&!M.items.get(id).note)??null;
    return M;
  },
  get(x,key) {
    const t=x.tokens.find(t=>t===key||t.startsWith(key+'=')||t.startsWith(key+' '));
    return t===undefined?undefined:t===key?true:t.slice(key.length).replace(/^\s*=?\s*/,'');
  },
  set(x,key,value) {
    const tokens=[...x.tokens],i=tokens.findIndex(t=>t===key||t.startsWith(key+'=')||t.startsWith(key+' '));
    const text=value===true?key:/^(labels|shows)$/.test(key)?key+' '+value:key+'='+value;
    if(value===null||value===undefined||value===false){if(i>=0)tokens.splice(i,1)}
    else if(i>=0)tokens[i]=text;else tokens.push(text);
    return {...x,tokens};
  },
  write(x) {
    const text=x.text===undefined?'':' '+JSON.stringify(x.text),rest=x.tokens.length?' '+x.tokens.join(' '):'';
    return (x.arrow?x.from+' '+x.arrow+' '+x.to:x.id+': '+x.type)+text+rest+(x.block?' {':'')+(x.comment?' '+x.comment:'');
  },
  look:(M,key)=>key.k==='edge'?M.edges[key.i]:M.items.get(key.id),
  read(source,M){return this.parse(source,M.engine,M.assets)},
  // Rewrite one statement. M supplies the engine and the pictures.
  put(source,M,key,change) {
    const N=this.read(source,M),x=this.look(N,key);
    return splice(source,x.line,x.last-x.line+1,indentOf(N.lines[x.line])+this.write(change(x)));
  },
  append:(source,...lines)=>{
    const rows=source.split('\n');let i=rows.length;
    while(i>1&&!rows[i-1].trim())i--;
    return splice(source,i,0,...lines);
  },
  hue(x) {
    const v=this.get(x,'color')??this.get(x,'border')??this.get(x,'ink');
    return colorNames.includes(v)?v:colorNames.find(c=>palette[c][1]===v?.toLowerCase?.());
  },

  // ---- A magnified detail is one thing: region, line, enlargement and text ----
  detail(M,id) {
    const x=M.items.get(id);
    if(!x||!['focus','zoom'].includes(x.type))return null;
    const region=x.type==='zoom'?this.get(x,'from'):id,zooms=[...M.items.values()].filter(q=>q.type==='zoom'&&this.get(q,'from')===region).map(q=>q.id);
    const all=new Set([region,...zooms]),notes=[...[...M.items.values()].filter(q=>all.has(q.note)).map(q=>q.id),...M.relations.filter(r=>all.has(r.to)&&M.items.get(r.from)&&!all.has(r.from)).map(r=>r.from)];
    return {region,zooms,notes,edges:M.edges.filter(e=>all.has(e.from)&&all.has(e.to)),caption:notes.find(n=>M.items.get(n).text!==undefined)??null};
  },
  paint(source,M,key,color) {
    const N=this.read(source,M);let out=source;
    const dye=(k,name)=>{out=this.put(out,M,k,x=>this.set(x,name,color))};
    if(key.k==='edge'){
      const e=N.edges[key.i],d=this.detail(N,e.from);
      if(!d)return this.put(source,M,key,x=>this.set(x,'color',color));
      key={k:'item',id:e.from};
    }
    const d=this.detail(N,key.id);
    for(const id of d?[d.region,...d.zooms,...d.notes]:[key.id]){
      const x=N.items.get(id);
      dye({k:'item',id},x.type==='text'?'ink':['focus','zoom'].includes(x.type)||this.get(x,'border')!==undefined&&!x.note?'border':'color');
    }
    for(const e of d?.edges??[])dye({k:'edge',i:e.i},'color');
    return out;
  },
  // Give the enlargement the proportions and the outline of its region.
  match(source,M,region) {
    const N=this.read(source,M),b=N.bounds[region],x=N.items.get(region);
    if(!b)return source;
    for(const id of this.detail(N,region).zooms){
      const z=N.bounds[id],side=Math.sqrt(z[2]*z[3]),k=Math.sqrt(b[2]/b[3]),radius=+this.get(x,'radius');
      source=this.put(source,M,{k:'item',id},q=>this.set(this.set(this.set(q,'size',list([side*k,side/k].map(Math.round))),'round',!!this.get(x,'round')),'radius',radius?Math.round(radius*side*k/b[2]):null));
    }
    return source;
  },

  // ---- Positions ----
  // A line has a length only.
  span:(x,size)=>x.type==='line'?size[0]:list(size),
  // Put the center of a shape exactly at a point, whatever its statement says.
  place(M,x,cx,cy,w=M.bounds[x.id]?.[2]??0) {
    const p=M.area[this.get(x,'ref')],align=x.type==='text'?this.get(x,'align'):null,r=n=>Math.round(n*100)/100;
    cx+=align==='left'?-w/2:align==='right'?w/2:0;
    x=this.set(x,'offset',null);
    if(p){
      const at=[r((cx-p[0]+p[2]/2)/p[2]*100),r((cy-p[1]+p[3]/2)/p[3]*100)],inside=at.map(v=>Math.max(0,Math.min(100,v)));
      if(x.type==='focus'||at.every((v,i)=>v===inside[i]))return this.set(x,'at',list(inside.map(v=>v+'%')));
      // A share of the picture cannot lie outside it. Count from the page instead.
      const size=this.get(x,'size');
      if(/%/.test(size??'')){const s=numbers(size);x=this.set(x,'size',/\[/.test(size)?list(s.map((v,i)=>r(v/100*p[2+i]))):r(s[0]/100*p[2]))}
      x=this.set(x,'ref',null);
    }
    return this.set(x,'at',list([cx,cy].map(v=>x.type==='line'?+v.toFixed(1):Math.round(v*2)/2)));
  },
  measure(M,x,w,h) {
    const p=M.area[this.get(x,'ref')];
    return p&&/%/.test(this.get(x,'size')??'')?list([+(w/p[2]*100).toFixed(2)+'%',+(h/p[3]*100).toFixed(2)+'%']):list([Math.round(w),Math.round(h)]);
  },
  // Write down where the automatic layout has put everything, before the first
  // manual move. Otherwise the rest would rearrange around the moved shape.
  settle(source,M) {
    const N=this.read(source,M);
    for(const x of N.items.values()){
      if(x.parent||x.block||x.note||['at','in','left','right','above','below','ref'].some(k=>this.get(x,k)!==undefined&&(k!=='ref'||this.get(x,'at')!==undefined)))continue;
      const b=N.bounds[x.id];
      if(b)source=this.put(source,M,{k:'item',id:x.id},q=>this.set(this.get(q,'size')===undefined?this.set(q,'size',this.span(q,b.slice(2).map(Math.round))):q,'at',list(b.slice(0,2).map(v=>Math.round(v*2)/2))));
    }
    return source;
  },
  free:(M,x)=>!x.parent&&!x.block,
  move(source,M,id,cx,cy) {
    const b=M.bounds[id],x=M.items.get(id);
    if(x.note)return this.moveNote(source,M,id,cx-b[0],cy-b[1]);
    if(M.slide!==null&&id!==M.photo&&(!this.sized(M)||this.slots(M))){
      // 16:9 and the like have a fixed edge. Any other page follows the shape.
      cx=Math.max(0,Math.min(M.width,cx));cy=Math.max(0,Math.min(M.height,cy));
    }
    source=this.settle(source,M);
    source=this.put(source,M,{k:'item',id},q=>this.place(M,['in','left','right','above','below','gap'].reduce((o,k)=>this.set(o,k,null),q),cx,cy));
    // An older caption is a box of its own. It travels with the enlargement.
    const c=x.type==='zoom'?this.detail(M,id).caption:null;
    if(c&&!M.items.get(c).note){const q=M.bounds[c];source=this.put(source,M,{k:'item',id:c},o=>this.place(M,o,q[0]+cx-b[0],q[1]+cy-b[1]))}
    return source;
  },
  moveNote(source,M,id,dx,dy) {
    const x=M.items.get(id),parent=M.bounds[x.note],now=M.placed.find(q=>q.id===id),b=M.bounds[id];
    if(x.type==='frame'||x.type==='badge'&&this.get(x,'at')!==undefined&&M.items.get(x.note)?.type==='image'){
      const o=numbers(this.get(x,'offset'));
      const u=(b[0]+dx-(o[0]??0)-parent[0])/parent[2]*100+50,v=(b[1]+dy-(o[1]??0)-parent[1])/parent[3]*100+50,hold=n=>Math.max(0,Math.min(100,n));
      // A number may stand beside its picture. The offset takes what is left over.
      const rest=[(u-hold(u))/100*parent[2],(v-hold(v))/100*parent[3]].map(Math.round);
      if(x.type==='badge'&&rest.some(Boolean))return this.put(source,M,{k:'item',id},q=>this.set(this.set(q,'at',list([percent(u),percent(v)])),'offset',list(rest.map((n,i)=>n+(o[i]??0)))));
      return this.put(source,M,{k:'item',id},q=>this.set(q,'at',list([percent((b[0]+dx-(o[0]??0)-parent[0])/parent[2]*100+50),percent((b[1]+dy-(o[1]??0)-parent[1])/parent[3]*100+50)])));
    }
    return this.put(source,M,{k:'item',id},q=>this.set(q,'offset',list([(now?.offset?.[0]??0)+dx,(now?.offset?.[1]??0)+dy].map(Math.round))));
  },
  // ---- The page ----
  // Free pages have a size of their own. 16:9 and the like stay as they are.
  sized:M=>M.slide!==null&&/\bsize\s*=/.test(figure.cut(M.lines[M.slide])[0]),
  slots(M){return [...M.items.values()].some(x=>this.get(x,'in')!==undefined)},
  setPage:(source,w,h)=>source.replace(/^(\s*slide\b)([^\n]*)/m,(_,head,rest)=>{
    const size='size='+list([w,h]);
    return head+(/\bsize\s*=/.test(rest)?rest.replace(/\bsize\s*=\s*\[[^\]]*\]/,()=>size):' '+size+rest.replace(/^\s*\d+:\d+/,''));
  }),
  // The place of the whole figure in the text around it.
  align:M=>(M.slide!==null&&figure.cut(M.lines[M.slide])[0].match(/\balign\s*=\s*(\w+)/)?.[1])||'left',
  setAlign(source,M,to) {
    if(M.slide===null){
      if(to==='left')return source;
      // Without a page there is no line to write it on. Add a page that fits.
      source=this.settle(source,M);
      const N=this.read(source,M),head=N.lines.findIndex(l=>/^\s*figure\s/.test(l));
      source=this.fit(splice(source,head+1,0,'slide size=[900,600]'),M);M=this.read(source,M);
    }
    const line=M.lines[M.slide],[body,comment]=this.cut(line),rest=body.replace(/\s+align\s*=\s*\w+/,'').trimEnd();
    return splice(source,M.slide,1,rest+(to==='left'?'':' align='+to)+(comment?' '+comment:''));
  },
  // Everything visible, with its lines, angles, words and connectors. Only a
  // picture may touch the edge of the page. Other things get some air.
  extent(source,M,air=0) {
    const {flush:p,ink:q}=M.engine.extent(source,M.assets);
    return p||q?[0,1,2,3].map(i=>{const s=i<2?-1:1;return !q?p[i]:p&&p[i]*s>=q[i]*s?p[i]:q[i]+s*air}):null;
  },
  // Change the page by whole units on each side and keep the drawing in place.
  frame(source,M,[left,top,right,bottom]) {
    source=this.settle(source,M);
    const N=this.read(source,M),w=Math.max(40,N.width+left+right),h=Math.max(40,N.height+top+bottom);
    for(const x of N.items.values()){
      const at=this.get(x,'at'),size=this.get(x,'size'),b=N.bounds[x.id];
      if(x.parent||x.note||this.get(x,'ref')!==undefined)continue;
      source=this.put(source,M,{k:'item',id:x.id},q=>{
        // Shares of the page would change along with it.
        if(b&&/%/.test(size??''))q=this.set(q,'size',this.span(q,b.slice(2)));
        return /^\[/.test(at??'')?this.set(q,'at',list(numbers(at).map((v,i)=>+((/%/.test(at)?v/100*[N.width,N.height][i]:v)+[left,top][i]).toFixed(2)))):q;
      });
    }
    source=this.setPage(source,w,h);
    // Notes choose their place by the page. Hold those that would jump.
    const now=this.read(source,M).placed;
    for(const o of N.placed){
      const q=now.find(q=>q.id===o.id);
      if(o.offset&&q?.offset&&Math.hypot(o.offset[0]-q.offset[0],o.offset[1]-q.offset[1])>1)source=this.put(source,M,{k:'item',id:o.id},x=>this.set(x,'offset',list(o.offset.map(Math.round))));
    }
    return source;
  },
  fit(source,M) {
    // A layout may center itself again on the new page, so look twice.
    for(let i=0;i<3;i++){
      const N=this.read(source,M),e=this.extent(source,M,pageAir);
      if(!e)return source;
      const by=[-Math.floor(e[0]),-Math.floor(e[1]),Math.ceil(e[2])-N.width,Math.ceil(e[3])-N.height];
      if(by.every(v=>!v))break;
      source=this.frame(source,M,by);
    }
    return source;
  },
  // Extend the page where a change has pushed something over its edge. What was
  // cut off before stays so, because the author may want it that way.
  room(source,M) {
    try{
      const N=this.read(source,M);
      if(!this.sized(N)||this.slots(N))return source;
      const over=(e,P)=>e?[-e[0],-e[1],e[2]-P.width,e[3]-P.height]:[0,0,0,0];
      const now=over(this.extent(source,M),N),old=over(this.extent(M.lines.join('\n'),M),M),want=over(this.extent(source,M,pageAir),N);
      const by=now.map((v,i)=>v>Math.max(0,old[i])+.5?Math.ceil(want[i]):0);
      // A centered page grows on both sides, so that nothing moves on the screen.
      if(this.align(N)==='center')by[0]=by[2]=Math.max(by[0],by[2]);
      return by.some(Boolean)?this.frame(source,M,by):source;
    }catch{return source}
  },
  // Swap places in an automatic layout.
  reorder(source,M,id,other) {
    const a=M.items.get(id),b=M.items.get(other);
    if(!a||!b||a.parent!==b.parent||a===b)return null;
    const rows=source.split('\n'),[p,q]=a.line<b.line?[a,b]:[b,a],cut=x=>rows.slice(x.line,x.end+1);
    return [...rows.slice(0,p.line),...cut(q),...rows.slice(p.end+1,q.line),...cut(p),...rows.slice(q.end+1)].join('\n');
  }
};
