// Leave room for the caption and its thumbnail as a single annotation.
// Image aspect is preserved by the ordinary image renderer (fit=contain).
// Horizontal strips are shallow. Narrow regions use stacked photos and captions.
function conceptFootprint(type, child, label) {
  if (child.src === undefined) return label;
  const vertical = type === 'matrix' || type === 'venn' || type === 'pyramid';
  const [iw,ih] = type === 'matrix' ? [204,116] : type === 'venn' ? [130,78] :
    type === 'pyramid' ? [120,72] : [102,68];
  const gap = vertical ? 9 : 14;
  const w = vertical ? Math.max(label.w, iw) : label.w + iw + gap;
  const h = vertical ? label.h + ih + gap : Math.max(label.h, ih);
  return { w, h, iw, ih, gap, vertical };
}
function conceptMeasure(n){
  const text=n.children.map(c=>textInfo(c.text,c.font??n.font??20,n.type==='venn'?168:260));
  const children=n.children.map((c,i)=>({...c,text:text[i].display}));
  const parts=children.map((c,i)=>conceptFootprint(n.type,c,text[i]));
  const fs=n.font??20;
  let w,h;
  if(n.type==='venn'){
    const radius=Math.ceil(Math.max(135,...parts.map((p,i)=>Math.max((p.w+14)/(children[i].type==='set' ? .84 : .76), (p.h+6)/(children[i].type==='set' && children[i].src!==undefined ? .75 : .57)))));
    w=3*radius+2;h=2*radius+2;
  }else if(n.type==='rings'){
    let radius=0;
    for(let j=parts.length-1;j>=0;j--){
      const p=parts[j], extra=j===parts.length-1?0:radius+p.h/2+13;
      radius=Math.ceil(Math.hypot(p.w/2+12,extra+p.h/2+9)+5);
    }
    w=h=2*Math.max(radius,122);
  }else if(n.type==='funnel'){
    h=children.length*Math.max(67,maxOf(parts,'h')+34);
    w=Math.max(370,...parts.map((p,i)=>(p.w+36)/(1-.60*(i+1)/parts.length)));
  }else if(n.type==='matrix'){
    const x=textInfo(n.xLabel,fs), y=textInfo(n.yLabel,fs);
    w=Math.max(380,maxOf(parts,'w')*2.25+76,x.w+32)+(n.yLabel?y.h+20:0);
    h=Math.max(220,maxOf(parts,'h')*2.25+88,y.w+32)+(n.xLabel?x.h+20:0);
  }else{
    const tiers=children.length+1;
    h=tiers*Math.max(68,maxOf(parts,'h')*1.25+26);
    w=Math.max(h*1.44,...parts.map((p,i)=>(p.w+19)*tiers/(i+1)/.94));
  }
  return {w:Math.ceil(w),h:Math.ceil(h),model:{...n,children}};
}
