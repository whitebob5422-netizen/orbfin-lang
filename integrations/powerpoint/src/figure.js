// From an open editor to a scene, its pictures and the data to save with it.
import {readScene} from './scene.js';
import {flatSVG} from './shapes.js';

const dataURL=async(url,limit=2400)=>{
  const img=new Image();img.src=url;await img.decode();
  const w=img.naturalWidth||1,h=img.naturalHeight||1;
  if(/^data:image\/(?:png|jpeg);/.test(url)&&Math.max(w,h)<=limit)return {url,w,h};
  const blob=await (await fetch(url)).blob(),k=Math.min(1,limit/Math.max(w,h));
  // A slide holds PNG and JPEG. Everything else is drawn again.
  if(/^image\/(?:png|jpeg)$/.test(blob.type)&&k===1)return {url:await new Promise((ok,no)=>{const r=new FileReader();r.onload=()=>ok(r.result);r.onerror=no;r.readAsDataURL(blob)}),w,h};
  const c=document.createElement('canvas');c.width=Math.round(w*k);c.height=Math.round(h*k);
  c.getContext('2d').drawImage(img,0,0,c.width,c.height);
  return {url:c.toDataURL('image/png'),w:c.width,h:c.height};
};
/** Read what an editor shows. The selection does not matter. */
export async function capture(editor) {
  const {svg,view}=editor;let nodes=[],links=[];
  if(view){
    const s=view.scene;
    nodes=s.nodes.map(n=>n.el);links=s.edges.map(e=>({path:e.path,a:e.a?.el,b:e.b?.el}));
  }else{
    nodes=[...svg.querySelectorAll('[data-node]')];const by=id=>nodes.find(n=>n.dataset.node===id);
    links=[...svg.querySelectorAll('[data-edge]')].map(e=>({path:[...e.querySelectorAll('path')].filter(p=>getComputedStyle(p).stroke!=='rgb(255, 255, 255)').at(-1),a:by(e.dataset.from),b:by(e.dataset.to)}));
  }
  const scene=readScene(svg,{nodes,links}),images=new Map();
  for(const t of scene.items)if(t.type==='picture'){
    if(!images.has(t.url))images.set(t.url,await dataURL(t.url));
    const i=images.get(t.url);
    if(t.fit!=='contain'||t.crop)continue;
    const k=Math.min(t.box.w/i.w,t.box.h/i.h),w=i.w*k,h=i.h*k;
    t.box={x:t.box.x+(t.box.w-w)/2,y:t.box.y+(t.box.h-h)/2,w,h};
  }
  return {scene,images};
}
export async function pngOf({svg,w,h},scale=3) {
  const url=URL.createObjectURL(new Blob([svg],{type:'image/svg+xml'}));
  try{
    const img=new Image();img.src=url;await img.decode();
    const k=Math.min(scale,4096/Math.max(w,h)),c=document.createElement('canvas');c.width=Math.ceil(w*k);c.height=Math.ceil(h*k);
    c.getContext('2d').drawImage(img,0,0,c.width,c.height);return c.toDataURL('image/png');
  }finally{URL.revokeObjectURL(url)}
}
export {flatSVG};
/** Fit a new figure on a slide, in points. A pixel is 0.75 points. */
export function fit(box,slide) {
  const scale=Math.min(1.05,slide.w*.8/box.w,slide.h*.72/box.h);
  return {scale,x:(slide.w-box.w*scale)/2,y:(slide.h-box.h*scale)/2};
}
