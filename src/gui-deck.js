// Keep master declarations outside the page buffers. The editor only writes
// to authored rows. A resolved single page is sufficient for rendering or export.
const GuiDeck=(()=>{
 function join(preamble,pages){
  return (preamble?preamble.trimEnd()+'\n\n':'')+pages.join('\n\n---\n\n').trimEnd()+'\n';
 }
 function read(engine,text){
  if(typeof text!=='string'||text.length>16000000)throw Error('コードは16 MB 以内にしてください。');
  const deck=engine.readDeck(text);
  if(!deck.pages.length||deck.pages.length>128||deck.resolved.some(s=>!s.trim()||s.length>500000))
   throw Error('1〜128 ページの .orbfin を選んでください。');
  return deck;
 }
 function compose(engine,preamble,raw,index,count){
  if(!preamble)return raw;
  const deck=engine.readDeck(join(preamble,[raw]),{page:index+1,pages:count});
  if(deck.pages.length!==1||deck.preamble.trim()!==preamble.trim())
   throw Error('共通の定義は「マスター」から編集してください。');
  return deck.resolved[0];
 }
 function validate(engine,preamble,pages,assets){
  const deck=read(engine,join(preamble,pages));
  if(deck.preamble.trim()!==preamble.trim()||deck.pages.length!==pages.length||
     deck.pages.some((s,i)=>s!==pages[i].trim()))throw Error('ここには master の定義だけを入力してください。');
  deck.resolved.forEach((s,i)=>{
   try{engine.render(s,assets)}catch(e){throw Error((i+1)+' ページ目　'+e.message)}
  });
  return deck;
 }
 function editable(engine,resolve){
  return {...engine,toJSON(raw){
   const doc=engine.toJSON(resolve(raw));
   const own=new Set(Array.from(raw.matchAll(/^[ \t]*([A-Za-z_]\w*)\s*:/gm),m=>m[1]));
   // Keep inherited IDs reserved when inserting a new shape.
   const reserved=[...(doc.groups||[])];
   function reserve(n){reserved.push({id:n.id});n.children?.forEach(reserve)}
   const nodes=doc.nodes.filter(n=>{
    if(own.has(n.id))return true;
    reserve(n);return false;
   });
   return {...doc,nodes,groups:reserved};
  }};
 }
 return {join,read,compose,validate,editable};
})();
if(typeof module!=='undefined'&&module.exports)module.exports=GuiDeck;
