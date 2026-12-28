// A stand-in for PowerPoint, for tests. It keeps every slide as a real .pptx
// and follows the rule that a value can be read only after load() and sync().
// It cannot show how PowerPoint itself draws or reroutes anything.
import {Deck} from './deck.js';
import {fromBase64,toBase64,bytes} from './zip.js';
const P='http://schemas.openxmlformats.org/presentationml/2006/main';
const version=v=>v.split('.').map(Number).reduce((a,b)=>a*1000+b);
export async function install({api='1.10',svg=true,base}={}) {
  const pp={slides:[],selectedSlide:null,selected:[],handlers:[],log:[],serial:300};
  const emu=12700,child=(e,...n)=>n.reduce((e,k)=>e&&[...e.children].find(c=>c.localName===k),e);
  const shapesOf=s=>[...s.deck.tree.children].filter(e=>/^(sp|pic|cxnSp|grpSp|graphicFrame)$/.test(e.localName));
  const idOf=e=>e.getElementsByTagNameNS(P,'cNvPr')[0].getAttribute('id'),frame=e=>child(e,e.localName==='grpSp'?'grpSpPr':'spPr','xfrm');
  const commit=s=>s.deck.files.set(s.deck.path,bytes(new XMLSerializer().serializeToString(s.deck.slide)));
  const needs=v=>{if(version(v)>version(api))throw new Error('Not in PowerPointApi '+api+': needs '+v)};
  pp.add=async data=>{const s={id:String(++pp.serial)+'#',deck:await Deck.open(data),tags:new Map()};pp.slides.push(s);pp.selectedSlide??=s.id;return s};
  pp.shapes=shapesOf;pp.idOf=idOf;
  pp.select=ids=>{pp.selected=ids;for(const h of pp.handlers)h()};
  const PowerPoint=globalThis.PowerPoint={run:async work=>{
    const queue=[],pending=[];
    // A proxy: reads throw until the value was loaded, writes wait for sync.
    const proxy=(read,write,extra)=>{
      const known={},asked=new Set(),o=new Proxy({},{
        get(_,k){
          if(typeof k==='symbol'||k==='then')return undefined;
          if(k in extra)return extra[k];
          if(k==='load')return names=>{pending.push(()=>{if(/items/.test(names))known.items=extra._items();for(const n of String(names).split(',')){const [a,b]=n.trim().split('/');if(a==='items'){if(b)for(const i of known.items)i.load(b),pending.pop()?.()}else known[a]=read(a)}known.isNullObject=read('isNullObject')});};
          if(!(k in known))throw new Error('Read '+String(k)+' before load() and sync()');
          return known[k];
        },
        set(_,k,v){queue.push(()=>write(k,v));known[k]=v;return true}
      });
      return o;
    };
    const tagsOf=(s,find)=>({
      getItemOrNullObject:key=>proxy(k=>{const e=find(),v=e&&(s.tags.get(idOf(e))?.get(key)??s.deck.tagOf(e));return k==='isNullObject'?!v:v},()=>{},{}),
      add:(key,v)=>queue.push(()=>{const id=idOf(find());if(!s.tags.has(id))s.tags.set(id,new Map());s.tags.get(id).set(key,v)})
    });
    const shape=(s,find)=>proxy(k=>{
      const e=find(),x=e&&frame(e),v=(n,a)=>+child(x,n).getAttribute(a)/emu;
      if(k==='isNullObject')return !e;
      if(!e)return undefined;
      return {id:()=>idOf(e),name:()=>e.getElementsByTagNameNS(P,'cNvPr')[0].getAttribute('name'),type:()=>e.localName==='grpSp'?'Group':'GeometricShape',left:()=>v('off','x'),top:()=>v('off','y'),width:()=>v('ext','cx'),height:()=>v('ext','cy'),level:()=>{let n=0;for(let p=e.parentNode;p?.localName==='grpSp';p=p.parentNode)n++;return n},zOrderPosition:()=>shapesOf(s).indexOf(e)}[k]();
    },(k,v)=>{
      const e=find();if(k==='name')e.getElementsByTagNameNS(P,'cNvPr')[0].setAttribute('name',v);
      else if(k==='altTextDescription'){needs('1.10');e.getElementsByTagNameNS(P,'cNvPr')[0].setAttribute('descr',v)}
      else child(frame(e),...{left:['off'],top:['off'],width:['ext'],height:['ext']}[k]).setAttribute({left:'x',top:'y',width:'cx',height:'cy'}[k],String(Math.round(v*emu)));
      commit(s);
    },{
      tags:tagsOf(s,find),
      get parentGroup(){needs('1.8');return shape(s,()=>find().parentNode)},
      delete:()=>queue.push(()=>{find().remove();commit(s)}),
      setZOrder:()=>{needs('1.8');queue.push(()=>{const e=find();e.previousElementSibling&&e.parentNode.insertBefore(e,e.previousElementSibling);commit(s)})},
      getImageAsBase64:()=>{needs('1.10');const r={};queue.push(()=>{r.value=pp.image});return r}
    });
    const all=s=>[...s.deck.tree.getElementsByTagNameNS(P,'cNvPr')].map(e=>e.parentNode.parentNode).filter(e=>e.localName!=='spTree');
    const byId=(s,id)=>shape(s,()=>all(s).find(e=>idOf(e)===String(id)));
    const slide=s=>proxy(k=>({id:s.id,isNullObject:false})[k],()=>{},{
      shapes:proxy(()=>false,()=>{},{_items:()=>shapesOf(s).map(e=>byId(s,idOf(e))),getItemOrNullObject:id=>byId(s,id)}),
      exportAsBase64:()=>{needs('1.8');const r={};queue.push(async()=>{commit(s);r.value=toBase64(await s.deck.save())});return r},
      delete:()=>queue.push(()=>{pp.slides.splice(pp.slides.indexOf(s),1);pp.log.push('delete slide')}),
      setSelectedShapes:ids=>{needs('1.5');queue.push(()=>{if(pp.selectedSlide!==s.id)throw new Error('Slide is not shown');pp.selected=[...ids]})}
    });
    const list=items=>proxy(()=>false,()=>{},{_items:items});
    const context={presentation:{
      slides:list(()=>pp.slides.map(slide)),
      getSelectedSlides:()=>{needs('1.5');return list(()=>pp.slides.filter(s=>s.id===pp.selectedSlide).map(slide))},
      getSelectedShapes:()=>{needs('1.5');return list(()=>{const s=pp.slides.find(s=>s.id===pp.selectedSlide);return pp.selected.map(id=>byId(s,id))})},
      setSelectedSlides:([id])=>{needs('1.5');queue.push(()=>{pp.selectedSlide=id;pp.selected=[]})},
      insertSlidesFromBase64:(data,o={})=>{needs('1.2');queue.push(async()=>{
        if(pp.drop)return;
        const s=await pp.add(fromBase64(data));pp.slides.pop();
        const at=o.targetSlideId?pp.slides.findIndex(q=>q.id===o.targetSlideId)+1:0;pp.slides.splice(at,0,s);
        if(pp.damage){shapesOf(s)[0].remove();commit(s)}
        pp.log.push('insert '+o.formatting);
      })}
    },sync:async()=>{while(queue.length)await queue.shift()();while(pending.length)pending.shift()()}};
    const r=await work(context);await context.sync();return r;
  }};
  globalThis.Office={
    HostType:{PowerPoint:'PowerPoint'},EventType:{DocumentSelectionChanged:'s',DialogMessageReceived:'m',DialogEventReceived:'e',DialogParentMessageReceived:'p'},AsyncResultStatus:{Succeeded:'ok',Failed:'no'},CoercionType:{XmlSvg:'svg',Image:'image'},
    onReady:async()=>{},
    context:{host:'PowerPoint',displayLanguage:'ja-JP',requirements:{isSetSupported:(set,v)=>set==='ImageCoercion'?svg||v==='1.1':version(v)<=version(api)},
      document:{addHandlerAsync:(t,f)=>pp.handlers.push(f),setSelectedDataAsync:(body,o,done)=>{
        const s=pp.slides.find(s=>s.id===pp.selectedSlide),id=Math.max(1,...all(s).map(e=>+idOf(e)))+1;pp.body=body;pp.coercion=o.coercionType;
        const xml='<p:pic xmlns:p="'+P+'" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><p:nvPicPr><p:cNvPr id="'+id+'" name="Graphic"/><p:cNvPicPr/><p:nvPr/></p:nvPicPr><p:blipFill/><p:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="10" cy="10"/></a:xfrm></p:spPr></p:pic>';
        s.deck.tree.append(s.deck.slide.importNode(new DOMParser().parseFromString(xml,'application/xml').documentElement,true));commit(s);
        done({status:'ok'});
      }},
      ui:{displayDialogAsync:(url,o,done)=>{pp.dialogURL=url;const on={};pp.dialog={closed:false,sent:[],reply:m=>on.m({message:m}),end:()=>on.e({error:12006})};done({status:'ok',value:{addEventHandler:(t,f)=>{on[t]=f},messageChild:m=>pp.dialog.sent.push(m),close:()=>{pp.dialog.closed=true}}})}}
    }
  };
  const all=s=>[...s.deck.tree.getElementsByTagNameNS(P,'cNvPr')].map(e=>e.parentNode.parentNode).filter(e=>e.localName!=='spTree');
  await pp.add(fromBase64(base));
  return globalThis.pp=pp;
}
