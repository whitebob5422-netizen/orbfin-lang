// The page where people try Orbfin. Nothing leaves the browser.
(()=>{
'use strict';
const $=id=>document.getElementById(id),{createEditor,createNoteEditor,imageAsset,pictureFigure}=OrbfinNote;
const ja={
  title:'Markdown を書きながら、図をマウスで組み立てる。',
  lead:'Markdown の記号を打つと、見出しや箇条書き、表が、その場で仕上がった形に変わります。編集とプレビューの画面を行き来せずに、1つの画面で書いて読めます(例えば、Obsidian のライブプレビューのような書き方です)。Mermaid の図はテキストでもマウスでも作れ、図形、画像、注釈を加えられます。結果はすべて文字で残ります。',
  install:'VS Code に入れる',free:'無料、オープンソース、アカウント不要',
  hint:'部品を引くと動き、「+」でつながる部品を足せます。ダブルクリックで文字を直し、右クリックで注釈と画像を付けられます。',
  noteHint:'右側にそのまま書けます。空の行で「/」を打つか右クリックすると、図と表が入ります。図の部品は、その場で動かせます。',
  text:'Markdown ファイルの中のテキスト',copy:'コピー',figure:'できあがりの見た目',picture:'自分の画像を使う',
  privacy:'図と画像はこのブラウザーの中だけで扱います。どこにも送らず、ページを閉じると消えます。編集にはマウスが必要です。スマートフォンでは表示を確かめられます。',
  copied:'コピーしました。Markdown に貼り付けられます。',failed:'コピーできませんでした。テキストを選んでコピーしてください。',unread:'この画像は読み込めませんでした。'
};
const en={hint:'Drag a part to move it, and press + to add a connected one. Double-click to change words, and right-click for annotations and pictures.',noteHint:'Write on the right. Type / on an empty line, or right-click, to insert a figure or a table. Parts of a figure move right there.',copied:'Copied. Paste it into a Markdown file.',failed:'Could not copy. Select the text and copy it.',unread:'This picture could not be read.'};
for(const e of document.querySelectorAll('[data-t]'))en[e.dataset.t]=e.textContent;
const pictures={'settings.png':'images/settings.png'},assets={};
let editor=null,language='mermaid',current=EXAMPLES[0].id,locale=new URLSearchParams(location.search).get('lang')??(/^ja\b/.test(navigator.language)?'ja':'en');
if(locale!=='ja')locale='en';
const words=()=>locale==='ja'?ja:en,say=text=>{$('said').textContent=text};
mermaid.initialize({startOnLoad:false});
function free(name){
  const [,stem,end]=(name||'picture.png').replace(/["\\\r\n]/g,'_').match(/^(.*?)(\.\w+)?$/);
  for(let i=1;;i++){const n=stem+(i>1?'-'+i:'')+(end??'.png');if(!assets[n]&&!Object.hasOwn(pictures,n))return n}
}
const textOf=e=>typeof e.source==='string'?e.source:e.source[locale];
async function resolve(name){
  if(!assets[name]&&Object.hasOwn(pictures,name))assets[name]=await imageAsset(await (await fetch(pictures[name])).blob());
  return assets[name]??null;
}
function show(source,kind){
  editor?.destroy();$('figure').replaceChildren();say('');language=kind;$('source').value=source;
  $('figure').className=kind;$('hint').textContent=words()[kind==='markdown'?'noteHint':'hint'];
  if(kind==='markdown'){
    globalThis.playground=editor=createNoteEditor($('figure'),{markdown:source,locale,theme:'light',mermaid,resolve,imageURL:name=>pictures[name]??assets[name]?.url??name,
      saveImage:async(file,asset)=>{const name=free(file.name);assets[name]=asset;return {name,asset}},onChange:s=>{if($('source').value!==s)$('source').value=s},onMessage:say,onOpenLink:href=>{if(/^https?:/.test(href))open(href,'_blank','noopener')}});
    return;
  }
  editor=createEditor($('figure'),{language,source,locale,theme:'light',mermaid,resolve,
    onChange:s=>{$('source').value=s},onAsset:(name,asset)=>{assets[name]=asset},onMessage:say,
    onReplace:f=>show(f.source,f.language)});
  // For the tests.
  globalThis.playground=editor;
}
function tabs(){
  $('tabs').replaceChildren(...EXAMPLES.map(e=>{
    const b=document.createElement('button');b.type='button';b.textContent=e.title[locale];b.setAttribute('aria-pressed',e.id===current);
    b.onclick=()=>{current=e.id;tabs();show(textOf(e),e.language)};return b;
  }));
}
function translate(){
  document.documentElement.lang=locale;
  for(const e of document.querySelectorAll('[data-t]'))e.textContent=words()[e.dataset.t];
  $('language').textContent=locale==='ja'?'English':'日本語';$('language').lang=locale==='ja'?'en':'ja';
  tabs();
}
$('language').onclick=()=>{const old=EXAMPLES.find(e=>e.id===current),same=old&&textOf(old)===$('source').value;locale=locale==='ja'?'en':'ja';translate();show(same?textOf(old):$('source').value,language)};
let wait;
$('source').oninput=()=>{clearTimeout(wait);wait=setTimeout(()=>language==='markdown'?editor.setMarkdown($('source').value):editor.setSource($('source').value),300)};
$('copy').onclick=async()=>{
  try{await navigator.clipboard.writeText(language==='markdown'?$('source').value:'```'+language+'\n'+$('source').value.trimEnd()+'\n```\n');say(words().copied)}catch{say(words().failed)}
};
$('picture').onclick=()=>{
  const f=document.createElement('input');f.type='file';f.accept='image/*';
  f.onchange=async()=>{
    const file=f.files[0];if(!file)return;
    try{
      const asset=await imageAsset(file),name=file.name.replace(/["\\\r\n]/g,'_');
      assets[name]=asset;
      // In a note, the picture goes to the end of the text.
      if(language==='markdown'){editor.setMarkdown(editor.markdown.trimEnd()+'\n\n```orbfin\n'+pictureFigure(name,asset)+'\n```\n');editor.view.scrollDOM.scrollTop=1e6;return}
      current='';tabs();show(pictureFigure(name,asset),'orbfin');
    }catch{say(words().unread)}
  };
  f.click();
};
translate();show(textOf(EXAMPLES[0]),EXAMPLES[0].language);
})();
