// The page in a frame of VS Code's own Markdown Editor: one figure. VS Code
// keeps the text, and this page sends it edits of the block.
import {WebEditorClient} from '@vscode/web-editors';

const {nonce,src}=document.currentScript,main=document.querySelector('main'),{lang:locale,dataset:{language}}=document.documentElement,asked=new Map();
let client=null,editor=null,content='',serial=0,library=null,dark,room=0;
const plain=s=>s.replace(/\r\n?/g,'\n');
const send=m=>client.hostTransport?.sendMessage(m);
const ask=m=>client.hostTransport?new Promise(done=>{asked.set(++serial,done);send({...m,id:serial})}):Promise.resolve(null);
const say=text=>send({type:'say',text});

// Mermaid is large and every figure has a page of its own, so it loads when a
// figure needs it. It takes its colors when it draws.
const load=()=>library??=new Promise((done,fail)=>{
  const s=document.createElement('script');
  s.nonce=nonce;s.src=new URL('mermaid.min.js',src).href;
  s.onload=()=>done(window.mermaid);s.onerror=()=>{library=null;fail(Error('Mermaid could not be loaded.'))};
  document.head.append(s);
});
const isDark=()=>getComputedStyle(document.documentElement).colorScheme.split(/\s+/)[0]==='dark';
const mermaid={
  async render(id,source) {
    const m=await load(),now=isDark();
    if(now!==dark)m.initialize({startOnLoad:false,theme:(dark=now)?'dark':'default'});
    return m.render(id,source);
  },
  // ZenUML needs an add-on that this extension does not hold.
  detectType:source=>/^\s*zenuml\b/.test(source)?null:window.mermaid?.detectType(source)??'mermaid'
};

/** Send the smallest edit that turns the block into this source. */
function write(source) {
  const now=source.replace(/\n$/,'').replaceAll('\n',content.includes('\r\n')?'\r\n':'\n');let a=0,b=0;
  while(a<content.length&&a<now.length&&content[a]===now[a])a++;
  while(b<content.length-a&&b<now.length-a&&content[content.length-1-b]===now[now.length-1-b])b++;
  const edit={offset:a,length:content.length-a-b,newText:now.slice(a,now.length-b)};
  if(!edit.length&&!edit.newText)return;
  content=now;
  client.applyEdits([{kind:'stringEdits',path:[],stringEdits:[edit]}]);
}
function show() {
  editor?.destroy();main.replaceChildren();room=0;
  editor=OrbfinEditor.createEditor(main,{
    language,source:plain(content),locale,mermaid,readOnly:client.getReadOnly(),
    resolve:name=>ask({type:'picture',name}),
    saveImage:async(file,asset)=>{const name=await ask({type:'save',name:file.name,url:asset.url});return name&&{name,asset}},
    // A frame may not save files itself.
    saveFigure:!!client.hostTransport&&(({name,alt,url})=>send({type:'export',name,alt,url})),
    onChange:write,
    ...(client.hostTransport&&{onReplace:f=>{write(f.source);send({type:'turn',from:language,language:f.language,source:f.source.replace(/\n$/,'')})}}),
    onMessage:say
  });
}
// Menus cannot leave the frame. Once someone works on a figure, there is room
// for them. It stays, so that the text below does not jump away from a click.
// The long list of kinds in an empty block scrolls inside the frame.
function size() {
  const own=Math.ceil(main.getBoundingClientRect().height);
  client.reportSize(main.querySelector('.orbfin-offer')?Math.min(own,420):Math.max(own,client.getReadOnly()?0:room));
}
function work(){if(client&&!client.getReadOnly()&&!room){room=400;size()}}

addEventListener('pointerdown',work,true);
addEventListener('focusin',work);
// The frame grows after the click. The buttons of a part find their place again.
addEventListener('resize',()=>editor?.place());
(async()=>{
  client=await WebEditorClient.connect({connection:'windowParent'});
  client.hostTransport?.onMessage(m=>{if(m.type==='reply'){asked.get(m.id)?.(m.value);asked.delete(m.id)}});
  content=client.getContent()??'';
  // A forced change brings another figure into this page.
  client.onDidChangeContent(({content:now,force})=>{
    if(force){content=now;return show()}
    if(now===content)return;
    content=now;editor.setSource(plain(now));
  });
  client.onDidChangeReadOnly(({readOnly})=>{editor.setReadOnly(readOnly);size()});
  new MutationObserver(()=>{if(isDark()!==was){was=isDark();editor.refresh()}}).observe(document.head,{childList:true,subtree:true,characterData:true});
  let was=isDark();
  new ResizeObserver(size).observe(main);
  show();
})().catch(e=>{console.error(e);main.textContent=e.message});
