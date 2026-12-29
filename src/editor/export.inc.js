// ---- The figure as a picture file ----
// A file has to look right where no script runs, such as on GitHub, in a mail
// or in a document. So it holds its pictures, its words are SVG text, and it is
// light with a white page, whatever the editor looks like.
let ruler;
// The middle of a line of words, measured from its baseline.
function middleOf(style) {
  ruler??=document.createElement('canvas').getContext('2d');
  ruler.font=[style.fontStyle,style.fontWeight,style.fontSize,style.fontFamily].join(' ');
  const m=ruler.measureText('x');return (m.fontBoundingBoxAscent-m.fontBoundingBoxDescent)/2;
}
// Many programs cannot show HTML inside an SVG. Write its words as SVG text.
function plainWords(svg) {
  const doc=svg.ownerDocument,make=(tag,a)=>{const e=doc.createElementNS('http://www.w3.org/2000/svg',tag);for(const k in a)e.setAttribute(k,a[k]);return e};
  const round=n=>Math.round(n*100)/100;
  for(const f of [...svg.querySelectorAll('foreignObject')]){
    // Formulas and drawings inside words stay as they are.
    if(f.querySelector('math,svg,canvas,table,.katex'))continue;
    const out=make('g',{}),m=f.getScreenCTM()?.inverse(),range=doc.createRange();
    if(!m)continue;
    const local=(x,y)=>new DOMPoint(x,y).matrixTransform(m),scale=Math.hypot(m.a,m.b);
    for(const a of ['transform','opacity'])if(f.hasAttribute(a))out.setAttribute(a,f.getAttribute(a));
    for(const el of f.querySelectorAll('*')){
      const s=getComputedStyle(el),r=el.getBoundingClientRect(),c=channels(s.backgroundColor);
      if(!r.width||!r.height||s.visibility==='hidden')continue;
      const p=local(r.left+r.width/2,r.top+r.height/2),w=r.width*scale,h=r.height*scale,box={x:round(p.x-w/2),y:round(p.y-h/2),width:round(w),height:round(h)};
      if(c?.[3]>0){const e=make('rect',box);e.style.cssText='fill:'+s.backgroundColor+';stroke:none';out.append(e)}
      if(el.tagName==='IMG'&&el.src)out.append(make('image',{...box,href:el.src}));
    }
    const walk=doc.createTreeWalker(f,NodeFilter.SHOW_TEXT);
    for(let node;node=walk.nextNode();){
      const s=getComputedStyle(node.parentElement),text=node.data;
      if(!text.trim()||s.visibility==='hidden'||s.display==='none')continue;
      const add=(from,to)=>{
        while(from<to&&/\s/.test(text[from]))from++;
        while(to>from&&/\s/.test(text[to-1]))to--;
        if(from===to)return;
        range.setStart(node,from);range.setEnd(node,to);
        const r=range.getBoundingClientRect();if(!r.width)return;
        const p=local(r.left+r.width/2,r.top+r.height/2),e=make('text',{x:round(p.x),y:round(p.y+middleOf(s))});
        e.textContent=text.slice(from,to).replace(/\s+/g,' ');
        for(const [k,v] of Object.entries({fill:s.color,stroke:'none','text-anchor':'middle','dominant-baseline':'auto','font-family':s.fontFamily,'font-size':s.fontSize,'font-weight':s.fontWeight,'font-style':s.fontStyle,'letter-spacing':s.letterSpacing,'text-decoration-line':s.textDecorationLine}))if(v!=='normal'||/^font/.test(k))e.style.setProperty(k,v);
        out.append(e);
      };
      // One piece for each line that the browser made.
      let from=0,top=null;
      for(let i=0;i<text.length;i++){
        range.setStart(node,i);range.setEnd(node,i+1);
        const r=range.getBoundingClientRect();
        if(!r.width||/\s/.test(text[i]))continue;
        if(top!==null&&Math.abs(r.top-top)>r.height/2){add(from,i);from=i}
        top=r.top;
      }
      add(from,text.length);
    }
    f.replaceWith(out);
  }
}
// A picture as a data URL. Anything else would be missing in the file.
async function inlined(url) {
  if(/^data:/i.test(url))return url;
  const img=new Image();img.crossOrigin='anonymous';img.src=url;await img.decode();
  const c=document.createElement('canvas');c.width=img.naturalWidth||600;c.height=img.naturalHeight||400;
  c.getContext('2d').drawImage(img,0,0,c.width,c.height);return c.toDataURL('image/png');
}
const base64=text=>{let s='';const b=new TextEncoder().encode(text);for(let i=0;i<b.length;i+=8192)s+=String.fromCharCode(...b.subarray(i,i+8192));return btoa(s)};
// A dark editor draws dark Mermaid. A theme in the source stays the choice.
function lightSource(source) {
  const front=source.match(/^\s*---[ \t]*\r?\n[\s\S]*?\n---[ \t]*(?:\r?\n|$)/)?.[0]??'';
  if(/\btheme\b/.test(front)||/%%\{[^]*?\btheme\b[^]*?\}%%/.test(source))return source;
  return front+'%%{init: {"theme": "default"}}%%\n'+source.slice(front.length);
}
Object.assign(FigureEditor.prototype,{
  /** The figure as a file: {name, type, url, w, h}. type is svg or png. */
  async exportImage(type='svg') {
    await this.idle();
    if(this.failed||!this.svg)throw new Error(T('The source cannot be read.'));
    const {source,language,doc,dark}=this,pictures={},stage=doc.createElement('div');
    for(const [name,p] of this.pictures)pictures[name]={url:p.data??await inlined(p.url),w:p.w,h:p.h};
    // Words are measured, so the copy needs a place on the page.
    stage.style.cssText='position:absolute;left:-30000px;top:0;width:1600px;color:#000;background:#fff;color-scheme:light;font:16px sans-serif;text-align:left;letter-spacing:normal;pointer-events:none';
    stage.setAttribute('aria-hidden','true');doc.body.append(stage);
    try{
      const mermaid=language==='mermaid';
      stage.innerHTML=mermaid?(await inTurn(()=>this.options.mermaid.render('orbfin-export-'+(++serialNumber),dark?lightSource(source):source))).svg:this.engine.render(source,pictures);
      const svg=stage.querySelector('svg');
      if(mermaid)OrbfinMermaid.apply(svg,source,{assets:pictures,icons:this.icons});
      plainWords(svg);
      for(const e of svg.querySelectorAll('image')){
        const url=e.getAttribute('href')??e.getAttribute('xlink:href');
        if(url&&!/^data:/i.test(url)){const own=await inlined(url).catch(()=>null);if(own){e.removeAttribute('xlink:href');e.setAttribute('href',own)}}
      }
      // Whole pixels, or the edge of the page would be half transparent.
      const b=svg.viewBox.baseVal,pad=mermaid?8:0,[x,y,w,h]=[b.x-pad,b.y-pad,Math.ceil(b.width+2*pad),Math.ceil(b.height+2*pad)],page=doc.createElementNS('http://www.w3.org/2000/svg','rect');
      for(const [k,v] of Object.entries({x,y,width:w,height:h}))page.setAttribute(k,v);
      page.style.cssText='fill:#fff;stroke:none';svg.prepend(page);
      svg.setAttribute('viewBox',[x,y,w,h].join(' '));svg.setAttribute('width',w);svg.setAttribute('height',h);
      for(const p of ['max-width','width','height','margin','display','background-color'])svg.style.removeProperty(p);
      const name=(mermaid?this.kind:this.model?.photo?'annotation':'figure')+'.'+type;
      let url='data:image/svg+xml;base64,'+base64(new XMLSerializer().serializeToString(svg));
      if(type==='png'){
        const img=new Image(),k=Math.min(2,8192/Math.max(w,h)),c=doc.createElement('canvas');img.src=url;await img.decode();
        c.width=Math.ceil(w*k);c.height=Math.ceil(h*k);c.getContext('2d').drawImage(img,0,0,c.width,c.height);url=c.toDataURL('image/png');
      }
      return {name,type:type==='png'?'image/png':'image/svg+xml',url,w,h};
    }finally{stage.remove()}
  },
  async saveImageFile(type) {
    try{
      const file=await this.exportImage(type),{saveFigure}=this.options;
      if(saveFigure)return void await saveFigure({...file,alt:this.title()});
      const a=this.doc.createElement('a');a.href=file.url;a.download=file.name;this.doc.body.append(a);a.click();a.remove();
    }catch(e){console.error(e);this.say(T('The picture file could not be made.')+' '+messageOf(e).split('\n')[0],true)}
  },
  exportItems() {
    if(this.options.saveFigure===false||this.failed||!this.svg)return [];
    return [{label:T('SVG (stays sharp)'),icon:'shapes',go:()=>this.saveImageFile('svg')},{label:T('PNG (opens anywhere)'),icon:'photo',go:()=>this.saveImageFile('png')}];
  }
});
