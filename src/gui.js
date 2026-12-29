// Visual edits are transactions on the current page's source. The generated
// layout and SVG are never serialized back into the document.
gui=(()=>{
 const panel=$('guiPanel'), bounds=$('guiBounds'), line=$('guiLine'), hint=$('guiHint');
 const ghost=$('guiGhost'), drop=$('guiDrop'), label=$('guiLabel'), shape=$('guiShape');
 const colors={
  blue:['青','#386fd9'],navy:['紺','#203855'],mint:['ミント','#118476'],amber:['黄土','#d88b16'],
  red:['赤','#e45142'],purple:['紫','#7853d3'],pink:['ピンク','#e45a98'],gray:['グレー','#8b9aae']
 };
 const types={
  box:['四角形','M4 5h32v22H4Z'],ellipse:['楕円','M3 16a17 12 0 1 0 34 0 17 12 0 1 0-34 0'],
  circle:['円','M7 16a13 13 0 1 0 26 0 13 13 0 1 0-26 0'],diamond:['ひし形','M20 2 38 16 20 30 2 16Z'],
  text:['テキスト','M9 8V4h22v4M20 4v24m-6 0h12'],chevron:['山形矢印','M3 5h25l9 11-9 11H3l8-11Z'],
  cylinder:['円柱','M6 8a14 5 0 1 0 28 0A14 5 0 1 0 6 8v16a14 5 0 0 0 28 0V8'],
  hexagon:['六角形','M3 16 11 4h18l8 12-8 12H11Z'],
  triangle:['三角形','M20 2 37 29H3Z'],arrow:['矢印','M3 11h18V3l16 13-16 13v-8H3Z'],
  star:['星','M20 2 24 12 35 13 27 20 29 30 20 24 11 30 13 20 5 13 16 12Z'],
  callout:['吹き出し','M4 4h32v19H19l-8 6v-6H4Z']
 };
 const square=n=>['circle','pin','ring','star','burst','line'].includes(n.type);
 const numericPair=v=>Array.isArray(v)&&v.length===2&&v.every(Number.isFinite);
 const fixed=n=>numericPair(n.at)&&!n.ref;
 const isRow=n=>n?.type==='head'||n?.type==='tr';
 const normal=n=>typeof n?.type==='string'&&!n.children&&!isRow(n)&&!['layer','stage','set','tier','cell','intersection','detail','code'].includes(n.type);
 const mark=n=>['note','badge','frame'].includes(n.type)||n.shows!=null;
 const basic=n=>normal(n)&&!mark(n)&&!['image','focus','zoom'].includes(n.type);
 const history=new Map();
 let model=null, selection=null, rendered=null, wireMode=false, hand=false, drag=null, lastClick=null;
 let typing=null, editError='', lineNumber=0, colorField='color', labelField='text', activeElement=null;
 const entry=()=>selection?.id?model?.nodes.get(selection.id):model?.edges[selection?.edge];
 const column=()=>selection?.column??0;
 const labelValue=()=>isRow(entry()?.node)?entry().node.cells[column()]:entry()?.node[labelField]??'';
 const paragraph=()=>isRow(entry()?.node)?model.nodes.get(entry().parent).node:entry()?.node;
 const canEdit=()=>mode===0&&!!model&&rendered===pages[pos]&&!root.classList.contains('present');
 const visible=(id,on)=>{$(id).hidden=!on};
 const pressed=(id,on)=>$(id).setAttribute('aria-pressed',String(!!on));
 function current(){
  if(!history.has(pos))history.set(pos,{past:[],future:[]});
  return history.get(pos);
 }
 function buttons(){
  const h=current();
  $('guiUndo').disabled=mode!==0||!h.past.length;
  $('guiRedo').disabled=mode!==0||!h.future.length;
 }
 function snapshot(){
  return {source:pages[pos],selection,start:source.selectionStart,end:source.selectionEnd};
 }
 function remember(){
  const h=current();
  typing=null;
  h.past.push(snapshot());
  h.future.length=0;
  // Bound the history of unusually large, imported decks.
  while(h.past.length>80||h.past.reduce((k,s)=>k+s.source.length,0)>3000000)h.past.shift();
  buttons();
 }
 function restore(redo){
  if(mode!==0)return;
  const {past,future}=current(), from=redo?future:past;
  if(!from.length)return;
  (redo?past:future).push(snapshot());
  const state=from.pop();
  clear();pages[pos]=state.source;selection=state.selection;
  paint(true);
  source.setSelectionRange(state.start,state.end);
  if(entry())reveal();
 }
 function typed(e){
  if(source.value===pages[pos])return;
  const now=Date.now(), kind=e?.inputType;
  const burst=['insertText','deleteContentBackward','deleteContentForward','insertCompositionText'].includes(kind);
  const previousCaret=source.selectionStart-(kind==='deleteContentForward'?0:source.value.length-pages[pos].length);
  if(!typing||typing.page!==pos||!burst||typing.kind!==kind||now-typing.at>700||typing.caret!==previousCaret)remember();
  typing={page:pos,kind,at:now,caret:source.selectionStart};
  wireMode=false;cancelDrag();model=null;panel.hidden=bounds.hidden=line.hidden=true;
  selection=null;
  tools();
 }
 function cancelDrag(){
  drag=null;drop.hidden=ghost.hidden=true;
 }
 function clear(){
  cancelDrag();typing=lastClick=null;wireMode=false;selection=null;
  panel.hidden=bounds.hidden=line.hidden=true;lineNumber=0;
  activeElement?.classList.remove('guiActive');activeElement=null;tools();
 }
 function reset(){
  clear();history.clear();model=null;rendered=null;hand=false;
 }
 function tools(){
  const ready=canEdit();
  area.classList.toggle('direct',ready&&!hand);
  area.classList.toggle('linking',ready&&wireMode);
  pressed('guiConnect',wireMode);pressed('guiPan',hand);
  $('guiAdd').disabled=!ready;
  $('guiConnect').disabled=!ready||[...model.nodes.values()].filter(connectable).length<2;
  hint.classList.toggle('active',wireMode);
  hint.textContent=mode!==0?'「コード」に戻ると図を直接編集できます。':
   !ready?(problem?'コードを修正すると図形を編集できます。':editError||'コードを確認しています…'):
   wireMode?(selection?.id?'接続先の図形を選択してください。Esc で中止します。':'始点の図形を選択してください。'):
   hand?'ドラッグで表示範囲を移動します。もう一度押すと編集に戻ります。':
   !model.nodes.size?'「図形を追加」から最初の図形を選択できます。':
   !selection?'図形をクリックして編集　·　ドラッグで並べ替え　·　余白で画面移動':
   selection.id&&mark(entry()?.node||{})?'ドラッグで対象からの距離を変更　·　対象は labels で指定':
   isRow(entry()?.node)?'ダブルクリックでセルを編集　·　列幅と行間はプロパティで変更できます。':
   selection.id&&fixed(entry()?.node||{})?'ドラッグで座標を変更　·　余白で画面移動':
   selection.id?'ダブルクリックで文字を編集　·　同じ階層で並べ替え':'線の両端と種類はプロパティで変更できます。';
  buttons();
 }
 function connectable(q){
  return q&&!isRow(q.node)&&!q.node.children&&!q.node.frameFor&&!mark(q.node);
 }
 function handleError(e){
  let msg=e.message||String(e);
  const range=msg.match(/(\w+) requires (\d+)(?: to (\d+))? children/);
  if(range)msg=range[1]+' の要素数は '+range[2]+(range[3]?'～'+range[3]:'')+' 個です。別の追加先を選ぶか、コードで構図を変更してください。';
  notice(msg);
 }
 function commit(action){
  if(!canEdit())return false;
  try{
   const change=action(model);
   if(change.source===pages[pos]){inspect();return true}
   if(change.source.length>500000)throw Error('このページのコードが50万文字を超えます。');
   // Validate before touching the source or undo stack. Constraints vary by plugin.
   if(change.source.trim())Orbfin.render(resolvedPage(change.source),assets);
   remember();wireMode=false;
   const col=change.column??(change.id===selection?.id?selection?.column:undefined);
   selection=change.id?{id:change.id,column:col}:Number.isInteger(change.edge)?{edge:change.edge}:null;
   const {scrollTop,scrollLeft}=source;
   pages[pos]=change.source;source.value=change.source;
   source.scrollTop=scrollTop;source.scrollLeft=scrollLeft;
   highlight();paint();reveal();
   return true;
  }catch(e){handleError(e);inspect();return false}
 }
 function patch(props){
  if(entry())return commit(m=>selection.id?m.patch(selection.id,props):m.patchEdge(selection.edge,props));
 }
 function editParagraph(props,text=labelValue()){
  if(isRow(entry()?.node))return commit(m=>m.patchCell(selection.id,column(),text,props));
  if(entry()?.node.type==='text')return patch({...props,text});
 }
 function remove(){
  const q=entry();if(!q)return;
  if(isRow(q.node)){
   if(q.siblings.length===1){notice('表には少なくとも1行必要です。');return}
   if(!confirm('この行の全セルを削除しますか？'))return;
  }
  if(q.node.children&&!confirm('「'+q.node.id+'」とその中の図形をまとめて削除しますか？'))return;
  commit(m=>selection.id?m.remove(selection.id):m.removeEdge(selection.edge));
 }
 function linePosition(){
  if(!lineNumber||line.hidden)return;
  const style=getComputedStyle(source), lh=parseFloat(style.lineHeight);
  line.style.height=lh+'px';
  line.style.top=(parseFloat(style.paddingTop)+(lineNumber-1)*lh-source.scrollTop)+'px';
 }
 function reveal(jump=false){
  if(!lineNumber)return;
  const lh=parseFloat(getComputedStyle(source).lineHeight), top=(lineNumber-1)*lh;
  if(jump){
   const rows=source.value.split('\n'), start=rows.slice(0,lineNumber-1).reduce((l,r)=>l+r.length+1,0);
   source.focus({preventScroll:true});source.setSelectionRange(start,start+rows[lineNumber-1].length);
  }
  const available=source.clientHeight-lh;
  if(top<source.scrollTop||top+lh+34>source.scrollTop+source.clientHeight)
   source.scrollTop=Math.max(0,top-Math.min(lh*2,available/2)+parseFloat(getComputedStyle(source).paddingTop));
  syncScroll();
 }
 function frame(el,rect,pad=0){
  const base=area.getBoundingClientRect();
  Object.assign(el.style,{left:rect.left-base.left-pad+'px',top:rect.top-base.top-pad+'px',
   width:rect.width+2*pad+'px',height:rect.height+2*pad+'px'});
  el.hidden=false;
 }
 function position(){
  if(!activeElement||!activeElement.isConnected||!canEdit()||hand){bounds.hidden=true;return}
  frame(bounds,activeElement.getBoundingClientRect(),5);
 }
 function updateLabel(){
  const q=entry();
  if(!q||!canEdit()||$('guiTextRow').hidden)return;
  if(q.node.type==='text'&&!label.value.trim()&&q.node.text!==label.value){
   notice('テキストには文字を入力してください。削除する場合はごみ箱を押してください。');
   label.value=q.node.text??'';return;
  }
  if(labelValue()!==label.value){
   const {selectionStart,selectionEnd}=label;
   if(isRow(q.node))editParagraph({},label.value);
   else patch({[labelField]:label.value||null});
   label.setSelectionRange(selectionStart,selectionEnd);
  }
 }
 function showLabel(){
  if(!panel.hidden&&!$('guiTextRow').hidden){label.focus({preventScroll:true});label.select()}
 }
 function setSize(w,h){
  if(!entry())return;
  if(![w,h].every(n=>Number.isFinite(n)&&n>=1&&n<=10000)){notice('幅と高さは1から10000までの数値で指定してください。');inspect();return}
  patch({size:square(entry().node)?Math.round(w):[Math.round(w),Math.round(h)]});
 }
 function sizeOf(q){
  const v=q.node.size;
  if(numericPair(v))return v;
  if(Number.isFinite(v))return [v,v];
  const rect=activeElement?.getBoundingClientRect();
  return rect?[Math.round(rect.width/zoom),Math.round(rect.height/zoom)]:[0,0];
 }
 function inspect(){
  const q=entry();
  if(!q)selection=null;
  tools();
  activeElement?.classList.remove('guiActive');activeElement=null;lineNumber=0;
  panel.hidden=bounds.hidden=line.hidden=true;
  if(!canEdit()||!q||hand)return;
  const n=q.node, edge=selection.edge!=null;
  const special=['tier','layer','set','intersection','stage','cell'].includes(n.type);
  const zone=n.type==='zone', photo=n.type==='image', detail=n.type==='detail';
  const parent=model.nodes.get(q.parent)?.node;
  const paired=photo&&parent?.type==='annotate';
  const canResize=!edge&&normal(n)&&!mark(n)&&!paired&&!n.rotate&&!['text','focus'].includes(n.type)
    &&(n.size==null||numericPair(n.size)||Number.isFinite(n.size));
  const cell=isRow(n), para=cell||n.type==='text';
  const selector=edge?'[data-edge="'+selection.edge+'"]':'[data-owner="'+selection.id+'"]'+(cell?'[data-column="'+column()+'"]':'');
  activeElement=screen.querySelector(selector);
  activeElement?.classList.add('guiActive');
  panel.hidden=line.hidden=false;lineNumber=q.line;linePosition();
  bounds.classList.toggle('edge',edge);
  $('guiHandle').hidden=!canResize;
  position();
  $('guiId').textContent=edge?n.fromNode+' '+n.kind+' '+n.toNode:n.id;
  $('guiJump').textContent=q.line+' 行目';
  const index=q.siblings.indexOf(n.id);
  visible('guiBack',!edge&&n.type!=='head');visible('guiNext',!edge&&n.type!=='head');
  visible('guiDelete',!cell);
  $('guiBack').disabled=index<=0||cell&&parent.children[index-1].type==='head';
  $('guiNext').disabled=index<0||index>=q.siblings.length-1;
  labelField=photo?'alt':'text';
  $('guiTextTitle').textContent=photo?'説明':cell?'セル':'ラベル';
  visible('guiTextRow',edge?!n.bundle:cell||zone||special||detail||basic(n)||photo||n.text!=null);
  label.value=labelValue();
  label.style.height=label.value.includes('\n')?'58px':'32px';
  visible('guiCellRow',cell);visible('guiParaRow',para);visible('guiRichRow',para);visible('guiTableRow',cell);visible('guiLimitRow',cell);
  if(cell){
   const select=$('guiColumn'), head=parent.children[0];
   $('guiHeightLimit').value=parent.maxHeight??'';
   $('guiTableX').value=parent.at?.[0]??0;
   $('guiTableY').value=parent.at?.[1]??0;
   select.replaceChildren(...n.cells.map((_,i)=>new Option((i+1)+'列目'+
    (head.type==='head'&&head.cells[i]?'　'+head.cells[i]:''),String(i))));
   select.value=String(column());
   $('guiRemoveRow').disabled=q.siblings.length===1;
  }
  if(para){
   const style=paragraph();
   $('guiParaTitle').textContent=cell?'表':'段落';
   $('guiWrapTitle').textContent=cell?'列幅':'折返し幅';
   $('guiWrap').value=cell?style.widths[column()]:style.wrap??'';
   $('guiLeading').value=style.leading??'';
   $('guiLeading').placeholder=cell?'1.5':'1.35';
   $('guiRich').checked=!!style.rich;
  }
  visible('guiEdgeRow',edge);
  if(edge){
   for(const [id,key] of [['guiFrom','fromNode'],['guiTo','toNode']]){
    const sel=$(id);sel.replaceChildren();
    for(const v of model.nodes.values())if(connectable(v))sel.append(new Option(v.node.id,v.node.id));
    sel.value=n[key];
   }
   $('guiKind').value=n.kind;$('guiKind').disabled=!!n.bundle;
  }
  const changeable=basic(n)&&!n.src&&!n.frameFor;
  visible('guiShapeRow',edge||zone||basic(n));
  shape.disabled=!changeable;shape.hidden=edge||zone;
  shape.previousElementSibling.hidden=shape.hidden;
  if(!shape.hidden){
   shape.replaceChildren(...Object.entries(types).map(([key,[name]])=>new Option(name,key)));
   if(!Object.hasOwn(types,n.type))shape.append(new Option(n.type,n.type));
   shape.value=n.type;
  }
  for(const [key,on] of [['bold',basic(n)],['solid',basic(n)&&n.type!=='text'],['dashed',mark(n)?n.type==='frame':n.type!=='text']]){
   const id='gui'+key[0].toUpperCase()+key.slice(1);
   visible(id,on);pressed(id,n[key]);
  }
  colorField=mark(n)?'color':detail||photo||n.type==='zoom'||n.type==='focus'?'border':special?'fill':cell||n.type==='text'||n.type==='code'?'ink':'color';
  visible('guiColorRow',!paired&&(!n.children||zone));
  $('guiColorTitle').textContent=cell?'行の色':({border:'枠色',fill:'塗り',ink:'文字色'})[colorField]||'色';
  const color=n[colorField];
  for(const chip of $('guiSwatches').children)chip.setAttribute('aria-pressed',String(chip.dataset.color===color));
  $('guiCustom').value=colors[color]?.[1]||(/^#[0-9a-f]{6}$/i.test(color)?color:'#386fd9');
  $('guiResetColor').disabled=!color;
  visible('guiSizeRow',canResize);
  if(canResize){
   const [w,h]=sizeOf(q);$('guiW').value=w;$('guiH').value=h;
   $('guiH').parentElement.hidden=square(n);$('guiAutoSize').disabled=n.size==null;
  }
  $('guiHelp').textContent=edge?'':n.src?'画像の差し替えは「画像の管理」から行えます。':
   cell?'列幅は列全体、行間と部分書式の有効・無効は表全体に適用されます。':
   para?'ラベル欄で文字を選んで色を指定できます。部分書式の例　[重要](red,bold)':
   special||detail?'この要素の形は親の構図で決まります。':
   parent?.type==='network'?'ネットワークの配置は接続関係を優先します。':'';
 }
 function select(target){
  if(!canEdit()||hand)return;
  selection=target;typing=null;
  panel.scrollTop=0;
  inspect();reveal();
 }
 function cellTargets(){
  if(![...model.nodes.values()].some(q=>q.node.type==='table'))return;
  // Use the same row bounds as the compiler. Put each hit area immediately
  // behind its generated text, preserving paint order and blank-cell editing.
  const {hierarchy}=Orbfin.describe(resolvedPage(rendered),assets);
  for(const table of hierarchy){
   if(table.type!=='table'||!model.nodes.has(table.id))continue;
   const [,center,,height]=table.bounds;
   model.tableTop=Math.max(model.tableTop??100,Math.ceil(center+height/2+24));
   for(const row of table.rows){
    const [cx,cy,w,h]=row.bounds;
    let x=cx-w/2;
    table.widths.forEach((width,i)=>{
     const el=screen.querySelector('g[data-node="'+row.id+'__c'+(i+1)+'"]');
     if(el){
      const rect=document.createElementNS('http://www.w3.org/2000/svg','rect');
      for(const [k,v] of Object.entries({x,y:cy-h/2,width,height:h,fill:'transparent'}))rect.setAttribute(k,v);
      el.dataset.owner=rect.dataset.owner=row.id;
      el.dataset.column=rect.dataset.column=String(i);
      el.before(rect);
     }
     x+=width;
    });
   }
  }
 }
 function refresh(){
  cancelDrag();model=null;rendered=pages[pos];editError='';
  if(mode===0&&!problem){
   try{model=GuiSource.read(guiPageEngine(rendered),rendered)}catch(e){editError=e.message}
  }
  if(model){
   // Compiler-generated labels and images belong to their authored node.
   for(const el of screen.querySelectorAll('g[data-node]')){
    const id=el.dataset.node,owner=model.nodes.has(id)?id:id.split('__')[0];
    if(model.nodes.has(owner))el.dataset.owner=owner;
   }
   cellTargets();
   for(const el of screen.querySelectorAll('g[data-edge]')){
    const path=el.querySelector('path,line,polyline');
    if(!path)continue;
    const hit=path.cloneNode(false);
    hit.setAttribute('class','guiHit');hit.setAttribute('stroke','transparent');
    hit.setAttribute('stroke-width','14');hit.setAttribute('fill','none');
    hit.setAttribute('vector-effect','non-scaling-stroke');hit.removeAttribute('stroke-dasharray');
    el.prepend(hit);
   }
  }
  inspect();
 }
 function hit(el){
  const g=el?.closest?.('[data-owner],[data-edge]');
  if(!g||!screen.contains(g))return null;
  if(g.dataset.owner)return {id:g.dataset.owner,column:g.dataset.column==null?undefined:Number(g.dataset.column)};
  const edge=Number(g.dataset.edge),wire=model.edges[edge]?.node;
  return wire&&wire.fromNode===g.dataset.from&&wire.toNode===g.dataset.to?{edge}:{generated:true};
 }
 function pick(target){
  if(!target){wireMode=false;select(null);return}
  if(wireMode){
   if(!connectable(model.nodes.get(target.id))){notice('接続する図形を選んでください。');return}
   if(!selection?.id){select(target);return}
   commit(m=>m.connect(selection.id,target.id));return;
  }
  if(target.generated){notice('構図が自動で引いた線です。図形の順番や構図から変更できます。');return}
  select(target);
 }
 function start(e,count){
  if(count>1){cancelDrag();lastClick=null;return false}
  if(!canEdit()||hand)return false;
  const handle=e.target===$('guiHandle');
  const target=handle?selection:hit(e.target);
  // Committing a draft replaces the SVG. Retain the hit ID, then start the
  // gesture against the refreshed model instead of the detached element.
  if(panel.contains(document.activeElement))document.activeElement.blur();
  const q=model.nodes.get(target?.id);
  // Pointer capture stays on the viewport, even as a new SVG is rendered.
  drag={pointer:e.pointerId,x:e.clientX,y:e.clientY,target,q,handle,started:false};
  if(q)drag.rect=screen.querySelector('[data-owner="'+target.id+'"]')?.getBoundingClientRect();
  return !!target;
 }
 function move(e){
  if(!drag||drag.pointer!==e.pointerId)return false;
  const d=drag,x=e.clientX-d.x,y=e.clientY-d.y;
  if(!d.started&&Math.hypot(x,y)<5)return true;
  d.started=true;lastClick=null;
  if(!d.target)return false;
  if(!d.q||!d.rect||wireMode||isRow(d.q.node))return true;
  const r=d.rect;
  if(d.handle){
   const [w,h]=sizeOf(d.q);
   const W=Math.max(10,Math.round(w+2*x/zoom));
   const H=square(d.q.node)?W:Math.max(10,Math.round(h+2*y/zoom));
   d.size=[W,H];
   frame(ghost,{left:r.left+(r.width-W*zoom)/2,top:r.top+(r.height-H*zoom)/2,width:W*zoom,height:H*zoom});
   hint.textContent='サイズ　'+W+' × '+H;
  }else if(mark(d.q.node)){
   // A note keeps its target. Only the distance from it changes.
   const from=d.offset??=Orbfin.describe(resolvedPage(rendered),assets).annotations?.find(a=>a.id===d.target.id)?.offset;
   if(!from){hint.textContent='この枠は対象に合わせて動きます。';return true}
   d.moved=from.map((v,i)=>Math.round(v+([x,y][i]/zoom)));
   frame(ghost,{left:r.left+x,top:r.top+y,width:r.width,height:r.height});
   hint.textContent='対象からの距離　'+d.moved.join(' , ');
  }else if(fixed(d.q.node)){
   d.at=d.q.node.at.map((v,i)=>Math.round(v+([x,y][i]/zoom)));
   frame(ghost,{left:r.left+x,top:r.top+y,width:r.width,height:r.height});
   hint.textContent='位置　'+d.at.join(' , ');
  }else{
   frame(ghost,{left:r.left+x,top:r.top+y,width:r.width,height:r.height});
   d.destination=null;drop.hidden=true;
   const dest=hit(document.elementFromPoint(e.clientX,e.clientY));
   const q=model.nodes.get(dest?.id);
   if(!q||q===d.q||q.parent!==d.q.parent){hint.textContent='同じ階層の移動先に重ねてください。';return true}
   const box=screen.querySelector('[data-owner="'+dest.id+'"]').getBoundingClientRect();
   const vertical=Math.abs(box.top+box.height/2-r.top-r.height/2)>Math.abs(box.left+box.width/2-r.left-r.width/2);
   const after=vertical?e.clientY>box.top+box.height/2:e.clientX>box.left+box.width/2;
   d.destination=[dest.id,after?'after':'before'];
   frame(drop,vertical?{left:box.left,top:(after?box.bottom+5:box.top-8),width:box.width,height:3}:
     {left:(after?box.right+5:box.left-8),top:box.top,width:3,height:box.height});
   hint.textContent=dest.id+' の'+(after?'後ろ':'前')+'に移動';
  }
  return true;
 }
 function end(e){
  if(!drag||drag.pointer!==e.pointerId)return;
  const d=drag;
  cancelDrag();tools();
  if(e.type!=='pointerup'||!canEdit())return;
  if(d.started){
   if(isRow(d.q?.node))return;
   if(d.size)setSize(...d.size);
   else if(mark(d.q?.node??{}))d.moved&&commit(m=>m.patch(d.target.id,{offset:d.moved}));
   else if(d.at){
    if(commit(m=>m.patch(d.target.id,{at:d.at}))&&activeElement){
     // Compensate the renderer's new viewBox, especially for a single shape.
     const v=activeElement.getBoundingClientRect();
     auto=false;dx+=d.rect.left+e.clientX-d.x-v.left;dy+=d.rect.top+e.clientY-d.y-v.top;reposition();
    }
   }else if(d.destination)commit(m=>m.move(d.target.id,...d.destination));
   else if(d.target?.id)notice('並べ替えるには、同じ階層の別の図形に重ねてください。');
   return;
  }
  if(d.handle)return;
  const now=Date.now(),tag=JSON.stringify(d.target);
  const twice=lastClick&&now-lastClick.at<420&&lastClick.tag===tag;
  lastClick=wireMode||twice?null:{tag,at:now};
  pick(d.target);
  if(twice&&d.target&&!d.target.generated)showLabel();
 }
 area.ondblclick=e=>{if(!canEdit()||hand||!hit(document.elementFromPoint(e.clientX,e.clientY)))fit()};
 $('guiNew').onclick=()=>{
  const fresh={id:'diagram',title:'新しい図',category:'作図',tip:'図形を追加して、ラベルや接続を編集できます。',source:'box1: box "図形" color=blue'};
  if(replaceExamples([fresh],'Orbfin.orbfin'))select({id:'box1'});
 };
 for(const [key,[name,path]] of Object.entries({...types,table:['表','M3 4h34v24H3ZM3 12h34M3 20h34M14 4v24M25 4v24']})){
  const button=document.createElement('button');button.dataset.add=key;
  button.innerHTML='<svg viewBox="0 0 40 32" aria-hidden="true"><path d="'+path+'"/></svg>';
  button.append(name);
  button.onclick=()=>{
   const after=$('guiPlace').value||null;
   $('guiPicker').close();
   if(commit(m=>m.add(after,key,m.tableTop))){panel.scrollTop=0;showLabel()}
  };
  $('guiChoices').append(button);
 }
 $('guiAdd').onclick=()=>{
  if(!canEdit())return;
  hand=wireMode=false;inspect();
  const after=isRow(entry()?.node)?entry().parent:selection?.id;
  const place=$('guiPlace');
  place.replaceChildren(new Option('ページの末尾',''));
  const parent=model.nodes.get(after)?.parent;
  if(after)place.prepend(new Option(after+' の後ろ'+(parent?'（'+parent+' 内）':''),after));
  place.value=after||'';
  $('guiPicker').showModal();
 };
 $('guiConnect').onclick=()=>{
  if(!canEdit())return;
  hand=false;wireMode=!wireMode;
  if(!selection?.id||!connectable(entry()))selection=null;
  lastClick=null;inspect();
 };
 $('guiUndo').onclick=()=>restore(false);$('guiRedo').onclick=()=>restore(true);
 $('guiPan').onclick=()=>{hand=!hand;clear()};
 $('guiDone').onclick=clear;$('guiJump').onclick=()=>reveal(true);
 $('guiDelete').onclick=remove;
 function step(i){
  const q=entry();if(!q||!selection.id)return;
  const dest=q.siblings[q.siblings.indexOf(selection.id)+i];
  if(dest)commit(m=>m.move(selection.id,dest,i<0?'before':'after'));
 }
 $('guiBack').onclick=()=>step(-1);$('guiNext').onclick=()=>step(1);
 label.onblur=updateLabel;
 label.onkeydown=e=>{
  if(e.isComposing)return;
  if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();label.blur()}
  if(e.key==='Escape'){e.preventDefault();label.value=labelValue();label.blur()}
 };
 $('guiApply').onclick=updateLabel;
 $('guiColumn').onchange=()=>select({id:selection.id,column:Number($('guiColumn').value)});
 $('guiAddRow').onclick=()=>{if(commit(m=>m.addRow(selection.id)))showLabel()};
 $('guiRemoveRow').onclick=remove;
 $('guiRemoveTable').onclick=()=>{
  if(confirm('「'+entry().parent+'」の表を全行まとめて削除しますか？'))commit(m=>m.remove(entry().parent));
 };
 for(const id of ['guiTableX','guiTableY']){
  const input=$(id);
  input.onkeydown=e=>{if(e.key==='Enter')input.blur()};
  input.onchange=()=>{
   if(!input.validity.valid||!input.value){notice('表の位置を数値で指定してください。');inspect();return}
   editParagraph({at:[$('guiTableX').valueAsNumber,$('guiTableY').valueAsNumber]});
  };
 }
 for(const [id,key] of [['guiWrap','wrap'],['guiLeading','leading'],['guiHeightLimit','maxHeight']]){
  const input=$(id);
  input.onkeydown=e=>{if(e.key==='Enter')input.blur()};
  input.onchange=()=>{
   const v=input.value===''?null:input.valueAsNumber;
   if(!input.validity.valid||v===0){notice('幅と高さは正の数、行間は0.8から4の間で指定してください。');inspect();return}
   if(key==='wrap'&&isRow(entry()?.node)){
    if(v==null){notice('列幅を入力してください。');inspect();return}
    const widths=paragraph().widths.slice();widths[column()]=v;
    editParagraph({widths});
   }else editParagraph({[key]:v});
  };
 }
 $('guiRich').onchange=()=>editParagraph({rich:$('guiRich').checked||null});
 $('guiPaintRange').onclick=()=>{
  const start=label.selectionStart,end=label.selectionEnd;
  if(start===end){notice('色を付ける文字を入力欄で選択してください。');label.focus();return}
  const rich=paragraph().rich, color=$('guiRangeColor').value;
  const text=GuiSource.colorRange(label.value,start,end,color,rich);
  if(text==null){notice('部分書式の中の文字全体か、未装飾の部分を選択してください。');return}
  if(text.length>500){notice('部分書式を含めて500字以内にしてください。');return}
  editParagraph({rich:true},text);
 };
 shape.onchange=()=>{
  if(shape.value==='text'&&!entry().node.text?.trim()){
   notice('先にラベルを入力してから、テキストに変更してください。');inspect();return;
  }
  patch({type:shape.value,...(entry().node.type==='text'?{wrap:null,leading:null,rich:null}:{})});
 };
 for(const [id,key] of [['guiBold','bold'],['guiSolid','solid'],['guiDashed','dashed']]){
  $(id).onclick=()=>patch({[key]:entry().node[key]?null:true});
 }
 for(const [id,key] of [['guiFrom','fromNode'],['guiTo','toNode'],['guiKind','kind']]){
  $(id).onchange=()=>patch({[key]:$(id).value});
 }
 for(const [color,[name,hex]] of Object.entries(colors)){
  const button=document.createElement('button');button.dataset.color=color;
  button.style.setProperty('--swatch',hex);button.title=name;button.setAttribute('aria-label',name);
  button.onclick=()=>patch({[colorField]:color});
  $('guiSwatches').append(button);
 }
 $('guiCustom').onchange=()=>patch({[colorField]:$('guiCustom').value});
 $('guiResetColor').onclick=()=>patch({[colorField]:null});
 $('guiAutoSize').onclick=()=>patch({size:null});
 for(const id of ['guiW','guiH']){
  $(id).onchange=()=>setSize($('guiW').valueAsNumber,$('guiH').valueAsNumber);
  $(id).onkeydown=e=>{if(e.key==='Enter')$(id).blur()};
 }
 // Jump in the other direction without changing the source selection or caret.
 source.addEventListener('click',()=>{
  if(!canEdit()||hand)return;
  wireMode=false;
  const row=source.value.slice(0,source.selectionStart).split('\n').length;
  const edge=model.edges.findIndex(q=>row>=q.line&&row<=q.end);
  const q=[...model.nodes.values()].find(q=>q.line===row||(!q.node.children&&q.line<row&&row<=q.end));
  selection=q?{id:q.node.id}:edge>=0?{edge}:null;inspect();reveal();
 });
 function key(e){
  if(root.classList.contains('present'))return false;
  const k=e.key.toLowerCase(),mod=e.ctrlKey||e.metaKey;
  if(mod&&k==='s'&&panel.contains(e.target))e.target.blur();
  const field=e.target!==source&&/^(TEXTAREA|INPUT|SELECT)$/.test(e.target?.tagName);
  const editing=field&&(e.target===label?label.value!==labelValue():e.target.tagName!=='SELECT');
  if(editing)return false;
  if(mode===0&&mod&&!e.altKey&&['z','y'].includes(k)){
   e.preventDefault();if(field)e.target.blur();restore(k==='y'||e.shiftKey);return true;
  }
  if(mod||e.altKey||field)return false;
  if(k==='escape'&&(selection||wireMode||hand||drag)){
   e.preventDefault();hand=false;clear();return true;
  }
  if(!canEdit()||!entry()||e.target===source)return false;
  if(k==='delete'||k==='backspace'){e.preventDefault();remove();return true}
  if(k==='f2'){e.preventDefault();showLabel();return true}
  return false;
 }
 if(typeof ResizeObserver!=='undefined')new ResizeObserver(()=>reveal()).observe(source);
 return {clear,reset,remember,typed,refresh,key,start,move,end,position,linePosition};
})();
