// Authored tables retain rows and cells. The flat drawing is one projection,
// shared by the SVG writer, the canvas editor and the structure report.
const tableKeys=['at','widths','maxHeight','align','pad','font','leading','ink','headFont','headFill','headInk',
  'firstInk','fill','stripe','rule','rich'];
const tableRowKeys=['cells','fill','ink','bold'];
function layoutTable(n,bad){
  const checkKeys=(obj,keys)=>{
    for(const k of Object.keys(obj)){
      if(!keys.includes(k))bad(obj,'Unexpected '+obj.type+' property '+k+'.');
    }
  };
  const checkColors=(obj,keys)=>{
    for(const key of keys){
      if(own(obj,key)&&!(typeof obj[key]==='string'&&Core.color(obj[key])))bad(obj,'Invalid '+key+' color.');
    }
  };
  checkKeys(n,['id','type','text','children',...tableKeys]);
  checkColors(n,['ink','headFill','headInk','firstInk','fill','stripe','rule']);
  if(own(n,'text')&&(!isStr(n.text)||!n.text.trim()))bad(n,'Give the table a non-empty title or omit it.');
  if(!Array.isArray(n.children)||!n.children.length)bad(n,'Provide at least one table row.');
  const {at=[0,0],widths,align,pad=[12,10],font=18,headFont=font,leading=1.5,rich=false,
    ink='#172444',headInk=ink,headFill='#EEF0FB',rule='#D6DDEC'}=n;
  if(!pair(at)||![...at].every(x=>Math.abs(x)<=100000))bad(n,'Use a numeric table origin at=[left,top].');
  const padding=Number.isFinite(pad)?[pad,pad]:pad;
  if(!pair(padding)||![...padding].every(x=>x>=0))bad(n,'Use non-negative pad or pad=[horizontal,vertical].');
  const [px,py]=padding;
  if(!Array.isArray(widths)||!widths.length||widths.length>500||
     ![...widths].every(x=>Number.isFinite(x)&&x>=1&&x>2*px)||sum(widths)>100000)
    bad(n,'Use widths=[...] with one numeric width per column greater than the two side paddings.');
  if(own(n,'align')&&(!Array.isArray(align)||align.length!==widths.length||
     ![...align].every(v=>['left','center','right'].includes(v))))
    bad(n,'Use one left, center or right alignment per column.');
  if(![font,headFont].every(f=>Number.isFinite(f)&&f>=6&&f<=160))
    bad(n,'Use font and headFont from 6 to 160.');
  if(!Number.isFinite(leading)||leading<.8||leading>4)bad(n,'Use leading from 0.8 to 4.');
  if(typeof rich!=='boolean')bad(n,'rich must be boolean.');

  const w=sum(widths), [x,top]=at, nodes=[], rows=[];
  const rect=(id,y,h,fill)=>({id,type:'box',at:[digit(x+w/2),digit(y+h/2)],size:[w,h],
    radius:0,flat:true,fill,group:n.id,decorative:true});
  const limit=n.maxHeight, plan=[];
  if(own(n,'maxHeight')&&(!Number.isFinite(limit)||limit<=0||limit>100000))
    bad(n,'Use a positive maxHeight up to 100000.');
  let count=0,body=0;
  for(const [i,row] of n.children.entries()){
    const head=row.type==='head';
    if(!head&&row.type!=='tr')bad(row,'Use head or tr inside a table.');
    if(head&&i!==0)bad(row,'A single optional head must be the first row.');
    checkKeys(row,['id','type',...tableRowKeys]);
    checkColors(row,['ink','fill']);
    if(own(row,'bold')&&typeof row.bold!=='boolean')bad(row,'bold must be boolean.');
    if(!Array.isArray(row.cells)||row.cells.length!==widths.length||![...row.cells].every(isStr))
      bad(row,'Expected '+widths.length+' strings in cells, each at most 500 characters.');
    if(!head)body++;
    const fill=row.fill??(head?headFill:body%2===0?n.stripe??n.fill:n.fill);
    count+=widths.length+1+Number(!!fill);
    if(count>500)
      bad(row,'The table would exceed 500 shapes. Split it across multiple pages.');

    // The left and right edges of a row stay fixed when a cell wraps. Measure
    // and render with exactly the same rich text, inner width and line spacing.
    const fs=head?headFont:font;
    let left=x, height=fs*leading;
    const cells=[], textNodes=[];
    for(const [j,text] of row.cells.entries()){
      const first=!head&&j===0&&!!n.firstInk;
      const bold=row.bold??(head||first);
      const color=row.ink??(head?headInk:first?n.firstInk:ink);
      const a=align?.[j]??'left', width=widths[j], wrap=width-2*px;
      const anchor=a==='left'?left+px:a==='right'?left+width-px:left+width/2;
      let info;
      try{info=paragraphInfo(text,fs,{wrap,leading,rich,bold})}
      catch(e){bad(row,'Column '+(j+1)+': '+e.message)}
      if(info.w>wrap+1e-7)bad(row,'Column '+(j+1)+' is too narrow for a character. Increase its width or reduce pad.');
      height=Math.max(height,info.h);
      cells.push(info.plain);
      textNodes.push({id:row.id+'__c'+(j+1),type:'text',text,group:row.id,
        at:[digit(anchor),info.h/2],align:a,wrap,leading,font:fs,ink:color,
        ...(bold?{bold:true}:{}),...(rich?{rich:true}:{})});
      left+=width;
    }
    plan.push({row,cells,height,fill,textNodes});
  }
  // An optional height budget protects the fixed content below the table.
  // Shrink vertical padding symmetrically without reducing type or clipping.
  const inkHeight=sum(plan.map(p=>digit(p.height+1)));
  let inset=py,y=top;
  if(limit!==undefined&&inkHeight+2*py*plan.length>limit+1e-7){
    inset=Math.floor(((limit-inkHeight)/(2*plan.length)+1e-9)*10000)/10000;
    if(inset<Math.min(py,2))bad(n,'Table exceeds maxHeight. Increase it or split the rows across pages.');
  }
  for(const {row,cells,height,fill,textNodes} of plan){
    // A row owns its one-unit bottom rule, including the final row.
    const h=digit(height+2*inset+1);
    for(const t of textNodes)t.at[1]=digit(y+inset+t.at[1]);
    if(y+h>100000||x+w>100000)bad(row,'The table exceeds the coordinate limit.');
    if(fill)nodes.push(rect(row.id+'__fill',y,h,fill));
    nodes.push(...textNodes,rect(row.id+'__rule',y+h-1,1,rule));
    rows.push({id:row.id,type:row.type,cells,bounds:[digit(x+w/2),digit(y+h/2),w,h]});
    y=digit(y+h);
  }
  return {nodes,rows,w,h:digit(y-top)};
}
