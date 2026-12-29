// Token-level edits for the visual editor. Keep the authored source, including
// comments and line breaks. Never round-trip through a flattened SVG or scene.
const GuiSource = (() => {
  const identifier = /^[A-Za-z_]\w*$/;
  const shape = /^(\s*)([A-Za-z_]\w*)(\s*:\s*)([A-Za-z_]\w*)/;
  const wire = /^(\s*)([A-Za-z_]\w*)(\s*)(<->|->|--)(\s*)([A-Za-z_]\w*)/;
  const quoted = /^"(?:\\.|[^"\\])*"/;
  const continued = /^\s+[A-Za-z_]\w*\s*=/;
  const labels = {
    box:'図形', line:'直線', circle:'円', ellipse:'楕円', text:'テキスト', diamond:'判断', chevron:'工程',
    triangle:'三角形', pentagon:'五角形', hexagon:'六角形', octagon:'八角形', polygon:'多角形',
    trapezoid:'台形', parallelogram:'平行四辺形', arrow:'矢印', doubleArrow:'両矢印',
    corner:'コーナー', star:'星', burst:'強調', cross:'十字', heart:'ハート', lightning:'稲妻',
    cloud:'クラウド', callout:'吹き出し', cylinder:'データ', ring:'リング', flag:'旗', pin:'1'
  };
  const fail = msg => { throw new Error(msg); };
  const own = (o,k) => Object.prototype.hasOwnProperty.call(o,k);
  const selected = (source,id=null) => ({source,id});
  const selectedEdge = (source,edge) => ({source,id:null,edge});
  const nodeProps = new Set('type text color bold solid font size border fill alt offset at ink dashed highlight outline shadow stroke radius rotate weights wrap leading rich widths maxHeight'.split(' '));
  const edgeProps = new Set('text kind fromNode toNode color dashed stroke'.split(' '));

  function literal(key,value) {
    if (key==='text'||key==='alt') {
      if(typeof value!=='string')fail('文字列を入力してください。');
      return JSON.stringify(value);
    }
    if (typeof value==='boolean' || Number.isFinite(value)) return String(value);
    if (Array.isArray(value) && value.every(v=>Number.isFinite(v)||typeof v==='string'&&/^\d*\.?\d+%$/.test(v))) {
      return '['+value.join(',')+']';
    }
    if (typeof value==='string' && /^(?:[a-zA-Z_]\w*(?:\.\w+)?|#[\da-fA-F]{6}|\d*\.?\d+%)$/.test(value)) return value;
    fail('「'+key+'」の値を確認してください。');
  }

  // Read only the boundaries of a previously parsed field. Quoted strings and
  // point lists may contain spaces, brackets, option names, or comment markers.
  function valueEnd(s,p) {
    if(s[p]==='"')return p+s.slice(p).match(quoted)[0].length;
    if(s[p]==='['){
      let level=0;
      do {
        if(p>=s.length)fail('配列の末尾が見つかりません。');
        if(s[p]==='"'){p=valueEnd(s,p);continue}
        if(s[p]==='[')level++;
        if(s[p]===']')level--;
        p++;
      }while(level);
      return p;
    }
    while(p<s.length&&!/\s|\{/.test(s[p])&&!s.startsWith('//',p))p++;
    return p;
  }

  // Edit just the requested string in cells=[...], including when a previous
  // string contains a comma, comment marker, escaped quote or closing bracket.
  function replaceCell(raw,{column,text}){
    let p=1;
    for(let i=0;i<=column;i++){
      while(/[\s,]/.test(raw[p]))p++;
      const length=raw.slice(p).match(quoted)?.[0].length??raw.slice(p).match(/^[^\s,\]]+/)?.[0].length;
      if(!length)fail('セルの位置を確認してください。');
      if(i===column)return raw.slice(0,p)+JSON.stringify(text)+raw.slice(p+length);
      p+=length;
    }
  }

  function rewrite(rows,entry,props,isEdge=false,cell=null) {
    const node=entry.node, fields=isEdge?edgeProps:nodeProps;
    const pending=new Map();
    for(const [key,value] of Object.entries(props)){
      if(!fields.has(key))fail('編集できない項目です。');
      if(value===null?!own(node,key):JSON.stringify(node[key])===JSON.stringify(value))continue;
      pending.set(key,value===null?null:key==='kind'?value:literal(key,value));
    }
    if(!pending.size&&!cell)return;
    const head=entry.line-1, raw=rows[head], m=raw.match(isEdge?wire:shape);
    let header=isEdge
      ? m[1]+(pending.get('fromNode')??m[2])+m[3]+(pending.get('kind')??m[4])+m[5]+(pending.get('toNode')??m[6])
      : m[1]+m[2]+m[3]+(pending.get('type')??m[4]);
    for(const key of ['fromNode','kind','toNode','type'])pending.delete(key);
    let p=m[0].length;
    const match=raw.slice(p).match(/^(\s*)("(?:\\.|[^"\\])*")/);
    if(pending.has('text')){
      if(pending.get('text')!==null)header+=(match?match[1]:' ')+pending.get('text');
      pending.delete('text');
    }else if(match)header+=match[0];
    if(match)p+=match[0].length;

    const body=[], trailing=[];
    let headSuffix='';
    for(let i=head;i<=head||i<entry.end&&continued.test(rows[i]);i++){
      const s=rows[i];
      if(i!==head)p=0;
      let attrs='';
      for(;;){
        const keyMatch=s.slice(p).match(/^(\s*)([A-Za-z_]\w*)/);
        if(!keyMatch)break;
        const [,gap,key]=keyMatch;
        p+=keyMatch[0].length;
        // An annotation names its target as a bare word: labels judge->ok#2
        const target=['labels','shows'].includes(key)&&s.slice(p).match(/^\s+[A-Za-z_]\w*(?:->[A-Za-z_]\w*)?(?:#\d+)?/);
        if(target){attrs+=gap+key+target[0];p+=target[0].length;continue}
        const eq=s.slice(p).match(/^\s*=\s*/)?.[0]||'';
        p+=eq.length;
        const stop=eq?valueEnd(s,p):p;
        const next=cell&&key==='cells'?replaceCell(s.slice(p,stop),cell):
          pending.has(key)?pending.get(key):eq?s.slice(p,stop):'true';
        if(next!==null){
          // A continuation must start with key=value even if the preceding
          // assignment was removed and a boolean is now first on the line.
          const bare=!eq&&next==='true'&&(i===head||attrs);
          const separator=gap||(/["\]]$/.test(attrs||header)?'':' ');
          attrs+=separator+key+(bare?'':(eq||'=')+next);
        }
        pending.delete(key);
        p=stop;
      }
      const rest=s.slice(p);
      if(i===head){header+=attrs;headSuffix=rest}
      else if(attrs)body.push(attrs+rest);
      else if(rest.trim())trailing.push(s.match(/^\s*/)[0]+rest.trimStart());
    }
    for(const [key,next] of pending){
      if(next!==null)header+=' '+key+(next==='true'?'':'='+next);
    }
    // A comment on a cleared continuation line cannot split later continuations.
    let count=1;
    while(head+count<entry.end&&continued.test(rows[head+count]))count++;
    rows.splice(head,count,header+headSuffix,...body,...trailing);
  }

  // The label field exposes the actual inline notation. Re-coloring a whole
  // run must retain its other styles. Never insert nested style directives.
  function colorRange(text,start,end,color,rich=false){
    if(start<0||end>text.length||start>=end||!/^#[\da-f]{6}$/i.test(color))return null;
    if(rich){
      const tokens=/\\[\\[\]]|\[((?:\\[\s\S]|[^\\[\]])*)\]\(([^)]*)\)/gu;
      for(const m of text.matchAll(tokens)){
        const a=m.index,b=a+m[0].length;
        if(b<=start||a>=end)continue;
        if(m[1]==null){
          if(a<start||b>end)return null;
        }else if(start===a+1&&end===start+m[1].length||start===a&&end===b){
          const keep=m[2].split(',').map(v=>v.trim()).filter(v=>v==='bold'||v==='mono');
          return text.slice(0,a)+'['+m[1]+']('+[color,...keep].join(',')+')'+text.slice(b);
        }else return null;
      }
    }
    const escape=s=>s.replace(/[\\[\]]/g,'\\$&');
    const rest=s=>rich?s:escape(s);
    const range=text.slice(start,end);
    const span=escape(rich?range.replace(/\\([\\[\]])/gu,'$1'):range);
    return rest(text.slice(0,start))+'['+span+']('+color+')'+rest(text.slice(end));
  }

  function read(engine,source) {
    if(typeof source!=='string'||/^\s*\{/.test(source))fail('図を直接編集するには Orbfin のコードを開いてください。');
    let doc;
    try { doc=engine.toJSON(source); }
    catch { fail('コードのエラーを修正してから編集してください。'); }
    const bom=source.startsWith('\uFEFF')?'\uFEFF':'';
    const lines=source.slice(bom.length).split(/\r\n?|\n/);
    const eols=source.match(/\r\n?|\n/g)||[], eol=eols[0]||'\n';
    const join=rows=>bom+rows.map((s,i)=>i?(eols[i-1]||eol)+s:s).join('');
    const nodes=new Map(), edges=[];
    const entry=(node,parent,siblings)=>({node,parent,siblings,line:0,end:0});
    function index(list,parent=null){
      const siblings=list.map(n=>n.id);
      for(const node of list){
        nodes.set(node.id,entry(node,parent,siblings));
        if(node.children)index(node.children,node.id);
      }
    }
    index(doc.nodes);
    const get=id=>nodes.get(id)||fail('図形を選び直してください。');
    const edgeAt=i=>Number.isInteger(i)&&edges[i]||fail('接続を選び直してください。');
    const blocks=[];
    let current=null;
    for(let i=0;i<lines.length;i++){
      const row=lines[i], id=row.match(shape)?.[2];
      if(id){
        current=get(id);
        if(current.node.children)blocks.push(current);
      }else if(wire.test(row)){
        current=entry(doc.edges[edges.length],null,[]);
        edges.push(current);
      }else{
        if(/^\s*}/.test(row))blocks.pop().end=i+1;
        if(current&&continued.test(row))current.end=i+1;
        else current=null;
        continue;
      }
      current.line=current.end=i+1;
    }
    function patch(id,props){
      const rows=lines.slice(), target=get(id);
      if(own(props,'type')&&(!identifier.test(props.type)||!engine.types.includes(props.type)))fail('図形の種類を確認してください。');
      rewrite(rows,target,props);
      return selected(join(rows),id);
    }
    function patchCell(id,column,text,tableProps={}){
      const target=get(id), cells=target.node.cells, rows=lines.slice();
      if(!Number.isInteger(column)||!Array.isArray(cells)||column<0||column>=cells.length)
        fail('編集するセルを選び直してください。');
      if(typeof text!=='string'||text.length>500)fail('セルの文字数は500字までです。');
      if(text!==cells[column])rewrite(rows,target,{},false,{column,text});
      rewrite(rows,get(target.parent),tableProps);
      return {source:join(rows),id,column};
    }
    function editWeights(rows,target,mutate){
      const parent=nodes.get(target.parent);
      if(parent?.node.weights){
        const w=parent.node.weights.slice();
        mutate(w,target.siblings.indexOf(target.node.id));
        rewrite(rows,parent,{weights:w});
      }
    }
    function append(rows,line){
      let at=rows.length;
      while(at&&!rows[at-1].trim())at--;
      if(!at&&rows.length===1)rows[0]=line;
      else rows.splice(at,0,line);
    }
    function unique(type){
      let i=1;
      while(nodes.has(type+i)||doc.groups?.some(g=>g.id===type+i))i++;
      return type+i;
    }
    function addRow(afterId){
      const rows=lines.slice(), target=get(afterId), id=unique('tr');
      if(!Array.isArray(target.node.cells))fail('追加先の行を選択してください。');
      const cells=target.node.cells.map((_,i)=>i?'':'項目');
      rows.splice(target.end,0,lines[target.line-1].match(/^\s*/)[0]+id+': tr cells='+JSON.stringify(cells));
      return {source:join(rows),id,column:0};
    }
    function add(afterId,type='box',tableTop=100){
      const rows=lines.slice(), id=unique(type);
      if(type==='table'){
        if(afterId&&get(afterId).parent)fail('表の追加先にページの末尾を選んでください。');
        const head=unique('head'), body=unique('tr');
        const block=[id+': table "表" at='+literal('at',[64,tableTop])+' widths=[180,320,220] {',
          '  '+head+': head cells=["項目","説明","備考"]',
          '  '+body+': tr cells=["項目1","内容",""]','}'].join(eol);
        if(afterId)rows.splice(get(afterId).end,0,block);
        else append(rows,block);
        return {source:join(rows),id:body,column:0};
      }
      if(!own(labels,type))fail('この図形はコードから追加してください。');
      const line=id+': '+type+' '+JSON.stringify(labels[type]);
      if(afterId==null)append(rows,line);
      else{
        const target=get(afterId);
        rows.splice(target.end,0,lines[target.line-1].match(/^\s*/)[0]+line);
        editWeights(rows,target,(w,k)=>w.splice(k+1,0,1));
      }
      return selected(join(rows),id);
    }
    function cut(rows,e){return rows.splice(e.line-1,e.end-e.line+1)}
    function remove(id){
      const rows=lines.slice(), target=get(id);
      const ids=new Set([...nodes.values()].filter(n=>n.line>=target.line&&n.end<=target.end).map(n=>n.node.id));
      if(doc.edges.some(e=>ids.has(e.fromNode)||ids.has(e.toNode)))fail('先にこの図形につながる接続線を削除してください。');
      if(doc.relations?.some(r=>ids.has(r.from)||ids.has(r.to)))fail('この図形を参照する rel を先に変更してください。');
      for(const {node:n} of nodes.values()){
        if(ids.has(n.id))continue;
        if([n.labels,n.shows].some(t=>t?.includes('->')&&t.split(/->|#/).slice(0,2).some(v=>ids.has(v))))fail('「'+n.id+'」からの参照を先に変更してください。');
        if(['ref','of','from','labels','shows','left','right','above','below'].some(k=>ids.has(n[k]))||
           typeof n.at==='string'&&ids.has(n.at.split('.')[0]))fail('「'+n.id+'」からの参照を先に変更してください。');
      }
      if(target.parent&&target.siblings.length===1)fail('ブロックには少なくとも一つの図形が必要です。');
      cut(rows,target);
      editWeights(rows,target,(w,k)=>w.splice(k,1));
      return selected(join(rows));
    }
    function move(id,toId,side){
      const a=get(id), b=get(toId);
      if(a.parent!==b.parent)fail('同じ階層にある図形どうしで並べ替えてください。');
      if(side!=='before'&&side!=='after')fail('並べ替える位置を確認してください。');
      if(a===b)return selected(source,id);
      const rows=lines.slice(), block=cut(rows,a);
      const position=side==='before'?b.line-1:b.end;
      rows.splice(position-(a.line<b.line?block.length:0),0,...block);
      editWeights(rows,a,(w,k)=>{
        const weight=w.splice(k,1)[0], j=a.siblings.indexOf(toId);
        w.splice(j-(k<j?1:0)+(side==='after'?1:0),0,weight);
      });
      return selected(join(rows),id);
    }
    function endpoints(from,to,except=-1){
      get(from);get(to);
      if(from===to)fail('別の図形を接続先にしてください。');
      if(edges.some(({node},i)=>i!==except&&node.fromNode===from&&node.toNode===to))fail('この接続はすでにあります。');
    }
    function connect(from,to){
      endpoints(from,to);
      const rows=lines.slice();
      append(rows,from+' -> '+to);
      return selectedEdge(join(rows),edges.length);
    }
    function patchEdge(i,props){
      const target=edgeAt(i), e=target.node;
      if(own(props,'kind')&&!['->','--','<->'].includes(props.kind))fail('線の種類を確認してください。');
      const next={...e,...props};
      if(next.fromNode!==e.fromNode||next.toNode!==e.toNode)endpoints(next.fromNode,next.toNode,i);
      const rows=lines.slice();
      rewrite(rows,target,props,true);
      return selectedEdge(join(rows),i);
    }
    function removeEdge(i){
      const rows=lines.slice();
      cut(rows,edgeAt(i));
      return selected(join(rows));
    }
    return {nodes,edges,patch,patchCell,add,addRow,remove,move,connect,patchEdge,removeEdge};
  }
  return {read,colorRange};
})();
