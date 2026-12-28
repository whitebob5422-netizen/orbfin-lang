// Everything that talks to PowerPoint. A figure on a slide carries its source
// in a tag, so it can be opened again on any computer with this add-in.
import {Deck,TAG,touched} from './deck.js';
import {fromBase64,toBase64} from './zip.js';
import {flatSVG,pngOf,fit} from './figure.js';

const supports=(v,set='PowerPointApi')=>Office.context.requirements.isSetSupported(set,v);
export const inPowerPoint=()=>!!globalThis.Office?.context?.requirements&&Office.context.host===Office.HostType.PowerPoint;
export const can={
  get edit(){return supports('1.5')},     // read the selection
  get shapes(){return supports('1.8')},   // draw on the current slide
  get newSlide(){return supports('1.2')},
  get picture(){return supports('1.10')}  // take a picture of a shape
};
export class Refused extends Error {}

const parse=v=>{try{const d=JSON.parse(v);return d?.source&&d.language?d:null}catch{return null}};
// A figure, or the figure around a selected piece of it.
async function figureOf(context,shape) {
  for(let s=shape,depth=0;s&&depth<8;depth++){
    const tag=s.tags.getItemOrNullObject(TAG);tag.load('value');s.load('id,left,top,width,height,name');
    if(supports('1.8'))s.load('level');
    await context.sync();
    if(!tag.isNullObject){const data=parse(tag.value);if(data)return {shape:s,data}}
    if(!supports('1.8')||!s.level)return null;
    s=s.parentGroup;
  }
  return null;
}
/** The selected figure: {data, id, box}, or null. count is the number of selected shapes. */
export function selected() {
  return PowerPoint.run(async context=>{
    const list=context.presentation.getSelectedShapes();list.load('items/id');await context.sync();
    if(list.items.length!==1)return {count:list.items.length,figure:null};
    const f=await figureOf(context,list.items[0]);
    if(!f)return {count:1,figure:null};
    const {id,left:x,top:y,width:w,height:h}=f.shape,slides=context.presentation.getSelectedSlides();slides.load('items/id');await context.sync();
    return {count:1,figure:{data:f.data,id,slide:slides.items[0]?.id??null,box:{x,y,w,h}}};
  });
}
export function onSelection(run) {
  Office.context.document.addHandlerAsync(Office.EventType.DocumentSelectionChanged,run);
}
/** The selected shape or picture as an image file. */
export function pictureOfSelection() {
  return PowerPoint.run(async context=>{
    const list=context.presentation.getSelectedShapes();list.load('items/id,items/width,items/height');await context.sync();
    if(list.items.length!==1)return null;
    const s=list.items[0],image=s.getImageAsBase64({width:Math.round(Math.min(1600,Math.max(400,s.width*2)))});await context.sync();
    return new File([fromBase64(image.value)],'slide.png',{type:'image/png'});
  });
}
async function currentSlide(context,wanted) {
  const list=context.presentation.getSelectedSlides();list.load('items/id');await context.sync();
  const slide=wanted?list.items.find(s=>s.id===wanted):list.items[0];
  if(!slide&&wanted)throw new Refused('The figure is no longer on this slide.');
  if(!slide)throw new Refused('Choose a slide first.');
  return slide;
}
const openSlide=async(context,slide)=>{const file=slide.exportAsBase64();await context.sync();return Deck.open(fromBase64(file.value))};
// The person may have moved the figure since it was selected.
async function here(context,slide,figure) {
  const s=slide.shapes.getItemOrNullObject(figure.id);s.load('left,top,width,height');await context.sync();
  if(s.isNullObject)throw new Refused('The figure is no longer on this slide.');
  return {...figure,box:{x:s.left,y:s.top,w:s.width,h:s.height}};
}
/** The colors of the current slide, or null when PowerPoint cannot tell. */
export async function readTheme() {
  if(!supports('1.8'))return null;
  try{return await PowerPoint.run(async context=>(await openSlide(context,await currentSlide(context))).theme)}catch{return null}
}
// Where an updated figure goes: the same corner and the same scale.
const placed=(figure,box)=>{const scale=figure.box.w/(figure.data.w||box.w),edge=figure.data.mode==='picture'?2*scale:0;return {x:figure.box.x+edge,y:figure.box.y+edge,scale:scale>0&&isFinite(scale)?scale:.75}};

/**
 * Put a figure on the slide as shapes. PowerPoint cannot add such shapes to a
 * slide directly. So the slide is exported, drawn on, inserted beside the
 * original and only then the original is removed.
 *   figure   the figure to replace, from selected()
 *   confirm  asked when that one was edited by hand. false stops.
 */
export function insertShapes({scene,images,data,name,alt,theme},{figure=null,newSlide=false,confirm}={}) {
  return PowerPoint.run(async context=>{
    const {presentation}=context,full=can.shapes;
    if(!full&&!can.newSlide)throw new Refused('This PowerPoint cannot take shapes. Insert the figure as a picture.');
    // Without getSelectedSlides, the figure goes to a new slide at the front.
    const slide=supports('1.5')?await currentSlide(context,figure?.slide):null,alone=newSlide||!full;
    let deck,old=null,count=0;
    if(alone){
      const size=full?(await openSlide(context,slide)).size:{w:960,h:540};
      deck=Deck.blank(size.w,size.h);
    }else{
      slide.shapes.load('items/id');deck=await openSlide(context,slide);count=slide.shapes.items.length;
      if(figure){
        figure=await here(context,slide,figure);
        old=deck.find(figure.id);
        if(!old||deck.tagOf(old)===null&&figure.data.mode==='shapes')throw new Refused('The figure is no longer on this slide.');
        if(old.localName==='grpSp'&&touched(old,figure.data.mark)&&!await confirm?.())return null;
      }
    }
    const at=figure&&!alone?placed(figure,scene.box):fit(scene.box,deck.size),mode='shapes';
    const drawn=deck.draw(scene,{at,name,alt,images,theme,old,data:{...data,mode,w:scene.box.w,h:scene.box.h}});
    presentation.slides.load('items/id');await context.sync();
    const before=new Set(presentation.slides.items.map(s=>s.id));
    presentation.insertSlidesFromBase64(toBase64(await deck.save()),{formatting:'UseDestinationTheme',...(slide?{targetSlideId:slide.id}:{})});
    await context.sync();
    presentation.slides.load('items/id');await context.sync();
    const fresh=presentation.slides.items.find(s=>!before.has(s.id));
    if(!fresh)throw new Refused('PowerPoint did not take the figure.');
    let shape;
    try{
      fresh.shapes.load('items/id,items/name');await context.sync();
      const named=fresh.shapes.items.filter(s=>s.name===name);shape=named.find(s=>s.id===String(drawn.id))??named.at(-1);
      // The original goes only when everything on it has arrived.
      if(!shape||!alone&&fresh.shapes.items.length<count+(old?0:1))throw new Refused('PowerPoint could not redraw this slide, so it was left as it is.');
    }catch(e){fresh.delete();await context.sync();throw e}
    if(!alone)slide.delete();
    await context.sync();
    await keepTag(context,shape,{...data,mode,mark:drawn.mark,w:scene.box.w,h:scene.box.h});
    if(supports('1.5')){
      presentation.setSelectedSlides([fresh.id]);await context.sync();
      try{fresh.setSelectedShapes([shape.id]);await context.sync()}catch{}
    }
    return {id:shape.id};
  });
}
// The tag travels inside the slide. Write it again if it got lost on the way.
async function keepTag(context,shape,data) {
  if(!supports('1.3'))return;
  const tag=shape.tags.getItemOrNullObject(TAG);tag.load('value');await context.sync();
  if(tag.isNullObject||!parse(tag.value)){shape.tags.add(TAG,JSON.stringify(data));await context.sync()}
}
const setData=(body,type,options)=>new Promise((ok,no)=>Office.context.document.setSelectedDataAsync(body,{coercionType:type,...options},r=>r.status===Office.AsyncResultStatus.Succeeded?ok():no(new Error(r.error.message))));
/** Put a figure on the current slide as one picture. */
export async function insertPicture({scene,images,data,name,alt},{figure=null}={}) {
  const flat=flatSVG(scene,images),known=supports('1.4');
  const list=async context=>{const s=await currentSlide(context,figure?.slide);s.shapes.load('items/id');await context.sync();return s};
  const before=supports('1.5')?await PowerPoint.run(async context=>new Set((await list(context)).shapes.items.map(s=>s.id))):null;
  if(before&&figure)figure=await PowerPoint.run(async context=>here(context,await currentSlide(context,figure.slide),figure));
  const at=figure?placed(figure,scene.box):fit(scene.box,{w:960,h:540}),pad=2*at.scale,box={imageLeft:at.x-pad,imageTop:at.y-pad,imageWidth:flat.w*at.scale,imageHeight:flat.h*at.scale};
  // The selected figure must not be overwritten before its picture is there.
  if(before&&figure)await PowerPoint.run(async context=>{(await currentSlide(context,figure.slide)).setSelectedShapes([]);await context.sync()});
  if(supports('1.2','ImageCoercion'))await setData(flat.svg,Office.CoercionType.XmlSvg,box);
  else await setData((await pngOf(flat)).split(',')[1],Office.CoercionType.Image,box);
  if(!before||!known)return {id:null};
  return PowerPoint.run(async context=>{
    const slide=await list(context),shape=slide.shapes.items.find(s=>!before.has(s.id));
    if(!shape)throw new Refused('PowerPoint did not take the figure.');
    shape.name=name;shape.left=box.imageLeft;shape.top=box.imageTop;shape.width=box.imageWidth;shape.height=box.imageHeight;
    if(supports('1.10'))shape.altTextDescription=alt;
    shape.tags.add(TAG,JSON.stringify({...data,mode:'picture',w:flat.w,h:flat.h}));
    await context.sync();
    if(figure){
      const old=slide.shapes.getItemOrNullObject(figure.id);old.load('id');
      if(supports('1.8')){old.load('zOrderPosition');shape.load('zOrderPosition')}
      await context.sync();
      if(!old.isNullObject){
        if(supports('1.8'))for(let n=shape.zOrderPosition-old.zOrderPosition;n>0;n--)shape.setZOrder('SendBackward');
        old.delete();await context.sync();
      }
    }
    slide.setSelectedShapes([shape.id]);await context.sync();
    return {id:shape.id};
  });
}

// ---- The large window ----
// Messages may be limited in size, so a figure with pictures goes in pieces.
export const split=(message,size=200000)=>{const s=JSON.stringify(message),n=Math.max(1,Math.ceil(s.length/size));return Array.from({length:n},(_,i)=>JSON.stringify({i,n,part:s.slice(i*size,(i+1)*size)}))};
export function joiner(done) {
  let parts=[];
  return raw=>{const {i,n,part}=JSON.parse(raw);if(!i)parts=[];parts[i]=part;if(i===n-1)done(JSON.parse(parts.join('')))};
}
/** Edit a figure in a large window. Resolves to the new one, or null. */
export function openWindow(url,message) {
  return new Promise((ok,no)=>Office.context.ui.displayDialogAsync(url,{height:85,width:85,displayInIframe:false},r=>{
    if(r.status!==Office.AsyncResultStatus.Succeeded)return no(new Error(r.error.message));
    const dialog=r.value,read=joiner(m=>{
      if(m.type==='ready')for(const p of split(message))dialog.messageChild(p);
      else{dialog.close();ok(m.type==='done'?m.figure:null)}
    });
    dialog.addEventHandler(Office.EventType.DialogMessageReceived,e=>read(e.message));
    dialog.addEventHandler(Office.EventType.DialogEventReceived,()=>ok(null));
  }));
}
