// Put a figure into the file of a slide, and find it there again.
import {unzip,zip,text,bytes} from './zip.js';
import {groupXML,esc} from './shapes.js';
export const TAG='ORBFIN';
const P='http://schemas.openxmlformats.org/presentationml/2006/main',A='http://schemas.openxmlformats.org/drawingml/2006/main',R='http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const REL='http://schemas.openxmlformats.org/package/2006/relationships',office=R+'/',head='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const spaces='xmlns:a="'+A+'" xmlns:r="'+R+'" xmlns:p="'+P+'"';
const parse=s=>{const d=new DOMParser().parseFromString(s,'application/xml');if(d.querySelector('parsererror'))throw new Error('This slide could not be read.');return d};
const write=d=>{const s=new XMLSerializer().serializeToString(d);return bytes(s.startsWith('<?xml')?s:head+s)};
const relsOf=path=>path.replace(/([^/]+)$/,'_rels/$1.rels');
const resolve=(from,target)=>{if(target[0]==='/')return target.slice(1);const p=from.split('/').slice(0,-1);for(const s of target.split('/'))s==='..'?p.pop():s!=='.'&&p.push(s);return p.join('/')};

/** The package of a presentation with one slide. */
export class Deck {
  static async open(data){const d=new Deck();d.files=await unzip(data);d.path=d.follow('ppt/presentation.xml',/\/slide$/)[0];if(!d.path)throw new Error('There is no slide in this file.');return d}
  /** An empty slide of a given size in points. */
  static blank(width=960,height=540){const d=new Deck();d.files=blankFiles(width,height);d.path='ppt/slides/slide1.xml';return d}
  save(){return zip(this.files)}
  xml(path){return parse(text(this.files.get(path)))}
  rels(path){const f=this.files.get(relsOf(path));return f?[...parse(text(f)).getElementsByTagNameNS(REL,'Relationship')].map(e=>({id:e.getAttribute('Id'),type:e.getAttribute('Type'),target:e.getAttribute('TargetMode')==='External'?null:resolve(path,e.getAttribute('Target'))})):[]}
  follow(path,type){return this.rels(path).filter(r=>type.test(r.type)&&r.target).map(r=>r.target)}
  get size(){const e=this.xml('ppt/presentation.xml').getElementsByTagNameNS(P,'sldSz')[0];return e?{w:+e.getAttribute('cx')/12700,h:+e.getAttribute('cy')/12700}:{w:960,h:540}}
  /** Add a file to the package and point to it from the slide. */
  attach(path,type,contentType,body) {
    this.files.set(path,body);
    const types=this.xml('[Content_Types].xml'),root=types.documentElement,ext=path.split('.').pop(),image=contentType.startsWith('image/');
    const e=types.createElementNS(root.namespaceURI,image?'Default':'Override');
    if(!image||![...root.children].some(c=>c.localName==='Default'&&c.getAttribute('Extension').toLowerCase()===ext)){
      if(image)e.setAttribute('Extension',ext);else e.setAttribute('PartName','/'+path);
      e.setAttribute('ContentType',contentType);
      if(image)root.prepend(e);else root.append(e);
      this.files.set('[Content_Types].xml',write(types));
    }
    const at=relsOf(this.path),rels=this.files.has(at)?this.xml(at):parse('<Relationships xmlns="'+REL+'"/>');
    const used=new Set([...rels.documentElement.children].map(c=>c.getAttribute('Id')));let n=1;
    while(used.has('rId'+n))n++;
    const r=rels.createElementNS(REL,'Relationship');
    r.setAttribute('Id','rId'+n);r.setAttribute('Type',office+type);r.setAttribute('Target','../'+path.replace(/^ppt\//,''));
    rels.documentElement.append(r);this.files.set(at,write(rels));
    return 'rId'+n;
  }
  free(stem,ext){let n=1;while(this.files.has(stem+n+'.'+ext))n++;return stem+n+'.'+ext}
  get tree(){return this.slide.getElementsByTagNameNS(P,'spTree')[0]}
  get slide(){return this.doc??=this.xml(this.path)}
  /** The shape that carries an id, or the outermost group around it. */
  find(id) {
    let e=[...this.tree.getElementsByTagNameNS(P,'cNvPr')].find(e=>e.getAttribute('id')===String(id));
    while(e&&e.parentNode!==this.tree)e=e.parentNode;
    return e?.localName==='nvGrpSpPr'?null:e??null;
  }
  /** What the tag of a shape says, or null. */
  tagOf(shape) {
    const rels=this.rels(this.path);
    for(const t of shape.getElementsByTagNameNS(P,'tags')){
      const path=rels.find(r=>r.id===t.getAttributeNS(R,'id'))?.target;
      if(!path||!this.files.has(path))continue;
      const tag=[...this.xml(path).getElementsByTagNameNS(P,'tag')].find(e=>e.getAttribute('name').toUpperCase()===TAG);
      if(tag)return tag.getAttribute('val');
    }
    return null;
  }
  /** Draw a figure on the slide. old is the shape that it takes the place of. */
  draw(scene,{at,name,alt,images,data,theme,old=null}) {
    // The old id stays, and with it the animations of the figure.
    const free=Math.max(1,...[...this.slide.getElementsByTagNameNS(P,'cNvPr')].map(e=>+e.getAttribute('id')||0))+1,known=new Map();
    const id=+old?.getElementsByTagNameNS(P,'cNvPr')[0]?.getAttribute('id')||free,first=id===free?free+1:free;
    const image=t=>{
      if(!known.has(t.url)){
        const i=images.get(t.url),[,type,body]=i.url.match(/^data:image\/(\w+);base64,(.*)$/s),ext=type==='jpeg'?'jpg':type;
        known.set(t.url,this.attach(this.free('ppt/media/orbfin',ext),'image','image/'+type,Uint8Array.from(atob(body),c=>c.charCodeAt(0))));
      }
      return known.get(t.url);
    };
    const make=(more='')=>groupXML(scene,{at,id,first,name,alt,image,theme,data:more}).xml,element=xml=>parse('<x '+spaces+'>'+xml+'</x>').documentElement.firstElementChild;
    // The mark of the shapes as drawn. A later edit by hand changes it.
    const mark=markOf(element(make()));
    const rel=this.attach(this.free('ppt/tags/orbfin','xml'),'tags','application/vnd.openxmlformats-officedocument.presentationml.tags+xml',
      bytes(head+'<p:tagLst '+spaces+'><p:tag name="'+TAG+'" val="'+esc(JSON.stringify({...data,mark}))+'"/></p:tagLst>'));
    const group=this.slide.importNode(element(make('<p:custDataLst><p:tags r:id="'+rel+'"/></p:custDataLst>')),true),tree=this.tree;
    if(old)old.replaceWith(group);else tree.insertBefore(group,[...tree.children].find(c=>c.localName==='extLst')??null);
    this.files.set(this.path,write(this.slide));
    return {id,mark};
  }
  /** The colors of the presentation. */
  get theme() {
    const master=this.follow(this.path,/\/slideLayout$/).flatMap(l=>this.follow(l,/\/slideMaster$/))[0],path=master&&this.follow(master,/\/theme$/)[0];
    if(!path)return null;
    const map=this.xml(master).getElementsByTagNameNS(P,'clrMap')[0],scheme=this.xml(path).getElementsByTagNameNS(A,'clrScheme')[0];
    const color=name=>{const e=scheme?.getElementsByTagNameNS(A,map?.getAttribute(name)??name)[0]?.firstElementChild;return (e?.getAttribute('lastClr')??e?.getAttribute('val'))?.toUpperCase()};
    const t={bg1:color('bg1'),tx1:color('tx1'),accent1:color('accent1'),accent2:color('accent2')};
    return Object.values(t).every(v=>/^[0-9A-F]{6}$/.test(v??''))?t:null;
  }
}
// Where each piece is within its group, what it says and its color. Moving or
// resizing the whole figure leaves this as it is.
export function markOf(group) {
  const out=[],num=(e,a)=>+e?.getAttribute(a)||0,child=(e,...names)=>names.reduce((e,n)=>e&&[...e.children].find(c=>c.localName===n),e);
  const walk=g=>{
    const x=child(g,'grpSpPr','xfrm'),o=child(x,'chOff'),s=child(x,'chExt');
    for(const c of g.children){
      if(!/^(?:sp|pic|cxnSp|grpSp)$/.test(c.localName))continue;
      const f=c.localName==='grpSp'?child(c,'grpSpPr','xfrm'):child(c,'spPr','xfrm'),part=(v,from,size)=>Math.round((v-from)/(size||1)*400);
      out.push([c.localName,part(num(child(f,'off'),'x'),num(o,'x'),num(s,'cx')),part(num(child(f,'off'),'y'),num(o,'y'),num(s,'cy')),part(num(child(f,'ext'),'cx'),0,num(s,'cx')),part(num(child(f,'ext'),'cy'),0,num(s,'cy')),
        c.localName==='grpSp'?'':[...c.getElementsByTagNameNS(A,'t')].map(t=>t.textContent).join('')+'/'+(child(c,'spPr','solidFill')?.firstElementChild?.getAttribute('val')??'')].join(','));
      if(c.localName==='grpSp')walk(c);
    }
  };
  walk(group);
  return out;
}
/** Were the shapes edited by hand after they were drawn? */
export function touched(group,mark) {
  if(!Array.isArray(mark))return false;
  const now=markOf(group);
  return now.length!==mark.length||now.some((v,i)=>{
    const a=v.split(','),b=mark[i].split(',');
    // Rounding in PowerPoint may move a number by one step.
    return a.length!==b.length||a.some((q,k)=>k>0&&k<5?Math.abs(q-b[k])>2:q!==b[k]);
  });
}

// The smallest presentation that PowerPoint accepts.
function blankFiles(width,height) {
  const f=new Map(),put=(p,s)=>f.set(p,bytes(head+s)),cx=Math.round(width*12700),cy=Math.round(height*12700);
  const rel=(...list)=>'<Relationships xmlns="'+REL+'">'+list.map(([type,target],i)=>'<Relationship Id="rId'+(i+1)+'" Type="'+office+type+'" Target="'+target+'"/>').join('')+'</Relationships>';
  const type=(p,t)=>'<Override PartName="/ppt/'+p+'.xml" ContentType="application/vnd.openxmlformats-officedocument.'+t+'+xml"/>';
  const tree='<p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr></p:spTree>';
  put('[Content_Types].xml','<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>'+
    type('presentation','presentationml.presentation.main')+type('slideMasters/slideMaster1','presentationml.slideMaster')+type('slideLayouts/slideLayout1','presentationml.slideLayout')+type('slides/slide1','presentationml.slide')+type('theme/theme1','theme')+'</Types>');
  put('_rels/.rels',rel(['officeDocument','ppt/presentation.xml']));
  put('ppt/presentation.xml','<p:presentation '+spaces+'><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst><p:sldIdLst><p:sldId id="256" r:id="rId2"/></p:sldIdLst><p:sldSz cx="'+cx+'" cy="'+cy+'"/><p:notesSz cx="6858000" cy="9144000"/></p:presentation>');
  put('ppt/_rels/presentation.xml.rels',rel(['slideMaster','slideMasters/slideMaster1.xml'],['slide','slides/slide1.xml'],['theme','theme/theme1.xml']));
  put('ppt/slideMasters/slideMaster1.xml','<p:sldMaster '+spaces+'><p:cSld><p:bg><p:bgRef idx="1001"><a:schemeClr val="bg1"/></p:bgRef></p:bg>'+tree+'</p:cSld><p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/><p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst><p:txStyles><p:titleStyle/><p:bodyStyle/><p:otherStyle/></p:txStyles></p:sldMaster>');
  put('ppt/slideMasters/_rels/slideMaster1.xml.rels',rel(['slideLayout','../slideLayouts/slideLayout1.xml'],['theme','../theme/theme1.xml']));
  put('ppt/slideLayouts/slideLayout1.xml','<p:sldLayout '+spaces+' type="blank" preserve="1"><p:cSld name="Blank">'+tree+'</p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sldLayout>');
  put('ppt/slideLayouts/_rels/slideLayout1.xml.rels',rel(['slideMaster','../slideMasters/slideMaster1.xml']));
  put('ppt/slides/slide1.xml','<p:sld '+spaces+'><p:cSld>'+tree+'</p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>');
  put('ppt/slides/_rels/slide1.xml.rels',rel(['slideLayout','../slideLayouts/slideLayout1.xml']));
  const colors={dk1:'000000',lt1:'FFFFFF',dk2:'0E2841',lt2:'E8E8E8',accent1:'156082',accent2:'E97132',accent3:'196B24',accent4:'0F9ED5',accent5:'A02B93',accent6:'4EA72E',hlink:'467886',folHlink:'96607D'};
  const font='<a:latin typeface="Aptos"/><a:ea typeface=""/><a:cs typeface=""/><a:font script="Jpan" typeface="游ゴシック"/>',fill='<a:solidFill><a:schemeClr val="phClr"/></a:solidFill>',three=s=>s+s+s;
  put('ppt/theme/theme1.xml','<a:theme xmlns:a="'+A+'" name="Office"><a:themeElements><a:clrScheme name="Office">'+Object.entries(colors).map(([k,v])=>'<a:'+k+'><a:srgbClr val="'+v+'"/></a:'+k+'>').join('')+'</a:clrScheme><a:fontScheme name="Office"><a:majorFont>'+font+'</a:majorFont><a:minorFont>'+font+'</a:minorFont></a:fontScheme><a:fmtScheme name="Office"><a:fillStyleLst>'+three(fill)+'</a:fillStyleLst><a:lnStyleLst>'+three('<a:ln w="12700">'+fill+'</a:ln>')+'</a:lnStyleLst><a:effectStyleLst>'+three('<a:effectStyle><a:effectLst/></a:effectStyle>')+'</a:effectStyleLst><a:bgFillStyleLst>'+three(fill)+'</a:bgFillStyleLst></a:fmtScheme></a:themeElements></a:theme>');
  return f;
}
