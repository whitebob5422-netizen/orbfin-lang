// One entry for host applications. Everything that a Markdown viewer needs is
// here, except Mermaid itself, which the host passes in.
const className='orbfin-figure';
const escapeHTML=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'})[c]);
const annotated=source=>/^[ \t]*(?:#[ \t]*)?%%[ \t]*orbfin(?=\s|$)/m.test(source);

// Names of the images that a figure or a Mermaid diagram asks for.
function assetNames(source,language='orbfin',engine=Orbfin) {
  const found=new Set();
  if(language==='mermaid'){
    const doc=OrbfinMermaid.parse(source);
    for(const o of [...doc.parts,...doc.items])if(o.image??o.src)found.add(o.image??o.src);
    return [...found];
  }
  const walk=o=>{
    if(!o||typeof o!=='object')return;
    if(typeof o.src==='string')found.add(o.src);
    for(const v of Object.values(o))walk(v);
  };
  // A page with a mistake reports it when it is drawn.
  for(const page of engine.pages(source))try{walk(engine.toJSON(page).nodes)}catch{}
  return [...found];
}
const alignMargin={left:'0 auto 0 0',center:'0 auto',right:'0 0 0 auto'};
function figureHTML(source,assets={},engine=Orbfin) {
  return engine.pages(source).map(p=>engine.render(p,assets)).join('')
    .replace(/<svg (?:data-align="(\w+)" )?(?=xmlns=)/g,(_,align)=>'<svg style="max-width:100%;height:auto;display:block'+(align?';margin:'+alignMargin[align]:'')+'" '+(align?'data-align="'+align+'" ':''));
}
const errorHTML=(message,source)=>'<strong>'+escapeHTML(message)+'</strong>\n'+escapeHTML(source.trimEnd());

// A markdown-it plugin. It works without a DOM, in Node as well as in a page.
// assets is a dictionary, or a function (source, env) that returns one.
function markdownIt(md,options={}) {
  const engine=options.engine??Orbfin,next=md.renderer.rules.fence;
  md.renderer.rules.fence=(tokens,i,opts,env,self)=>{
    const token=tokens[i];
    if(!/^orbfin(?:\s|$)/i.test(token.info.trim()))
      return next?next(tokens,i,opts,env,self):self.renderToken(tokens,i,opts);
    const open=(tag,name)=>{
      const old=token.attrGet('class'),attrs=(token.attrs??[]).filter(([k])=>k!=='class').map(([k,v])=>' '+escapeHTML(k)+'="'+escapeHTML(v)+'"').join('');
      return '<'+tag+' class="'+name+(old?' '+escapeHTML(old):'')+'"'+attrs+'>';
    };
    try{
      const assets=typeof options.assets==='function'?options.assets(token.content,env):options.assets;
      return open('div',className)+figureHTML(token.content,assets??{},engine)+'</div>\n';
    }catch(e){return open('pre','orbfin-error')+errorHTML(e.message,token.content)+'</pre>\n'}
  };
}

// A picture that the browser can show, such as GIF, BMP or SVG, as a PNG.
async function redraw(blob) {
  const url=URL.createObjectURL(blob),img=new Image();
  try{
    img.src=url;await img.decode();
    // An SVG may have no size of its own.
    const c=document.createElement('canvas');c.width=img.naturalWidth||600;c.height=img.naturalHeight||400;
    c.getContext('2d').drawImage(img,0,0,c.width,c.height);
    return {url:c.toDataURL('image/png'),w:c.width,h:c.height};
  }catch{throw new Error('Use a PNG, JPEG or WebP image.')}
  finally{URL.revokeObjectURL(url)}
}
// Read a File, a Blob or a URL that the page may fetch into an asset.
async function imageAsset(from) {
  const blob=typeof from==='string'?await fetch(from).then(r=>{if(!r.ok)throw new Error('Could not read '+from+'.');return r.blob()}):from;
  const bytes=new Uint8Array(await blob.slice(0,12).arrayBuffer()),is=(at,...b)=>b.every((v,i)=>bytes[at+i]===v);
  const type=is(0,137,80,78,71)?'png':is(0,255,216,255)?'jpeg':is(0,82,73,70,70)&&is(8,87,69,66,80)?'webp':null;
  if(!type)return redraw(blob);
  const url=await new Promise((done,fail)=>{
    const r=new FileReader();r.onload=()=>done(r.result);r.onerror=()=>fail(r.error);
    r.readAsDataURL(new Blob([blob],{type:'image/'+type}));
  });
  const img=new Image();img.src=url;await img.decode();
  return {url,w:img.naturalWidth,h:img.naturalHeight};
}

let serial=0;
// Draw every orbfin code block under root. With options.mermaid, also draw the
// mermaid blocks and apply their annotations. Resolves to one record a block.
async function embed(root=document,options={}) {
  const engine=options.engine??Orbfin,icons={...basicIcons,...options.icons},cache=new Map(),figures=[];
  const collect=async names=>{
    const assets={...options.assets};
    if(options.resolve)await Promise.all(names.filter(n=>!Object.prototype.hasOwnProperty.call(assets,n)).map(async n=>{
      if(!cache.has(n))cache.set(n,(async()=>options.resolve(n))().catch(()=>null));
      const a=await cache.get(n);
      if(a)assets[n]=a;
    }));
    return assets;
  };
  const blocks=[];
  for(const el of root.querySelectorAll('pre.orbfin,pre>code.language-orbfin'+(options.mermaid?',pre.mermaid,pre>code.language-mermaid':''))){
    const pre=el.tagName==='PRE'?el:el.parentElement;
    if(!blocks.some(b=>b.pre===pre))blocks.push({pre,source:pre.textContent,type:/\b(?:language-)?mermaid\b/.test(el.className)?'mermaid':'orbfin'});
  }
  // One at a time, because Mermaid keeps global state while it draws.
  for(const {pre,source,type} of blocks){
    const doc=pre.ownerDocument,box=doc.createElement('div'),record={type,source,element:box,view:null,problems:[],error:null};
    box.className=className;box.dataset.type=type;
    figures.push(record);
    try{
      const assets=await collect(assetNames(source,type,engine));
      if(type==='orbfin'){
        box.innerHTML=figureHTML(source,assets,engine);
        pre.replaceWith(box);
      }else{
        const {svg,bindFunctions}=await options.mermaid.render('orbfin-embed-'+(++serial),source);
        box.innerHTML=svg;pre.replaceWith(box);bindFunctions?.(box);
        if(annotated(source)){
          record.view=OrbfinMermaid.apply(box.querySelector('svg'),source,{assets,icons});
          record.problems=record.view.problems;
        }
      }
    }catch(e){
      record.error=e instanceof Error?e:new Error(e?.message??String(e));
      // Keep a diagram that Mermaid could draw, even if annotating it failed.
      if(!box.isConnected){
        const note=doc.createElement('pre');
        note.className='orbfin-error';note.innerHTML=errorHTML(record.error.message,source);
        pre.replaceWith(note);record.element=note;
      }else record.problems=[{code:'failed',message:record.error.message}];
    }
    if(options.showProblems!==false&&record.problems.length)record.element.append(problemList(doc,record.problems));
  }
  return figures;
}
function problemList(doc,problems) {
  const list=doc.createElement('ul');
  list.className='orbfin-problems';
  for(const p of problems){
    const row=doc.createElement('li');
    row.textContent=(p.line?'Line '+p.line+': ':'')+p.message;list.append(row);
  }
  return list;
}
return Object.freeze({version:Orbfin.version,Orbfin,OrbfinMermaid,embed,markdownIt,imageAsset,assetNames,annotated,problemList,icons:basicIcons});
