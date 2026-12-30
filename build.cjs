'use strict';
const fs=require('node:fs'), path=require('node:path');
const read=file=>fs.readFileSync(path.join(__dirname,file),'utf8');
const put=(file,s)=>fs.writeFileSync(path.join(__dirname,'dist',file),s);
fs.mkdirSync(path.join(__dirname,'dist'),{recursive:true});
const combine=items=>items.map(n=>read('src/'+n+'.inc.js')).join('\n');
const wrap=body=>"/* Orbfin 0.10.1 | MIT License */\n(()=>{\n'use strict';\n"+body+"\n})()";
const core=wrap(combine(['typography','core','polar','natural','annotation','network','registry','masters','table','language']).replace('/*@PALETTE@*/',()=>read('src/palette.inc.js')).replace('/*@ROUTING@*/',()=>combine(['orthogonal','routing'])));
const standard=wrap(combine(['standard']).replace('/*@STANDARD_FUNCTIONS@*/',()=>combine(['concept-measure','concepts','photo'])));
// Annotations for Mermaid stand alone. They share the vocabulary and the text
// metrics of the core, but not its drawing engine.
const naturalText=read('src/natural.inc.js').match(/const sum=[^\n]+\n|function advance\(c\)\{[\s\S]*?\n\}\n|function textInfo\([\s\S]*?\n\}\n/g);
if(naturalText?.length!==3)throw Error('Text metrics moved. Update build.cjs.');
const mermaid=wrap([read('src/palette.inc.js'),...naturalText,combine(['annotation','mermaid-source','mermaid-scan','mermaid-kinds','mermaid-route','mermaid-view'])].join('\n'));
const runtime=core+'.use('+standard+')';
// One file for host applications: the language and the annotations together.
const embed=wrap('const Orbfin='+runtime+';\nconst OrbfinMermaid='+mermaid+';\n'+combine(['icons','embed']));
// The editor contains the viewer. Hosts load one or the other.
const editor=wrap(embed.slice(embed.indexOf("'use strict';")+13,embed.lastIndexOf('return Object.freeze'))+'\n'+read('src/palette.inc.js')+
  combine(['words','text','glyphs','flow','sequence','class','lines','data','overlay','figure-source','figure-tools','dark','menu','editor','export','code-name','insert','codemirror'].map(n=>'editor/'+n))
    .replace('/*@SAMPLES@*/[]',()=>JSON.stringify(JSON.parse(read('examples/editor-samples.json')))));
const browser='globalThis.Orbfin='+runtime+';\n';
for(const [file,name,body] of [['orbfin-core','OrbfinCore',core],['orbfin-standard','OrbfinStandard',standard],['orbfin','Orbfin',runtime],['orbfin-mermaid','OrbfinMermaid',mermaid],['orbfin-embed','OrbfinEmbed',embed],['orbfin-editor','OrbfinEditor',editor]]){
  const bound=name==='OrbfinStandard'?'':name==='OrbfinEditor'?
    'export const {version,Orbfin,OrbfinMermaid,createEditor,editNote,codeMirror,insertItems,openInsertMenu,openMenu,insertInto,figuresIn,figureFromImage,pictureFigure,imageAsset,findFigures,figureChange,insertChange,codeName,samples,setLanguage}='+name+';\n':name==='OrbfinEmbed'?
    'export const {version,Orbfin,OrbfinMermaid,embed,markdownIt,imageAsset,assetNames,annotated,problemList,icons}='+name+';\n':name==='OrbfinMermaid'?
    'export const {version,kinds,parse,describe,strip,add,setPart,setItem,remove,rename,apply,render}='+name+';\n':'export const {render,parse,describe,readDeck,pages,toJSON,format,expand,run,version,types,assetOK,use,packages}='+name+';\n';
  put(file+'.js','globalThis.'+name+'='+body+';\n');
  put(file+'.cjs','module.exports='+body+';\n');
  put(file+'.mjs','const '+name+'='+body+';\nexport default '+name+';\n'+bound);
}
put('orbfin-embed.css',read('src/embed.css'));
put('orbfin-editor.css',read('src/editor/editor.css'));
const D=require('./dist/orbfin.cjs');
const assets=JSON.parse(read('examples/assets.json'));
const oldAssets=Object.fromEntries(Object.entries(assets).filter(([k])=>!['aerial','airfield'].includes(k)));
const literal=x=>JSON.stringify(x).replace(/</g,'\\u003c');
for(const [name,filename] of [['intro','Orbfin-Introduction'],['gallery','Orbfin-Gallery']]){
  const deck=read('examples/'+name+'.orbfin');
  const data='const DECK='+literal(deck)+';const ASSETS='+literal(oldAssets)+';';
  const html=read('player.in').replace('Orbfin-Introduction.orbfin',filename+'.orbfin')
    .replace('/*@RUNTIME@*/',()=>browser).replace('/*@DATA@*/',()=>data);
  D.pages(deck).forEach((s,i)=>{
    try{D.render(s,assets)}catch(e){throw Error(filename+' page '+(i+1)+' / '+e.message)}
  });
  put(filename+'.html',html);
  console.log('Orbfin '+D.version+' | '+filename+': '+D.pages(deck).length+' pages.');
}
const patterns=['patterns','photos','extras'].flatMap(k=>JSON.parse(read('examples/'+k+'.json')));
const categories=['放射と分布','基本配置','関係と集合','写真と注釈','組み合わせ','自動調整'];
const cases=categories.flatMap(k=>patterns.filter(e=>e.category===k));
if(cases.length!==patterns.length||new Set(cases.map(x=>x.id)).size!==patterns.length)
  throw Error('Unknown category or duplicate ID');
const deck=cases.map(e=>e.source).join('\n\n---\n\n')+'\n';
for(const e of cases){
  if(!e.action || !e.variant || e.variant===e.source)throw Error('Missing experiment: '+e.id);
  for(const code of [e.source,e.variant]){
    if(/\b(?:size|font|at|in|gap|pad|radius|offset|weights|points|stroke|rotate)\s*=/.test(code))
      throw Error('Unexpected manual geometry in '+e.id);
    D.render(code,assets);
  }
}
fs.writeFileSync(path.join(__dirname,'examples/auto.orbfin'),deck);
const setup='const EXAMPLES='+literal(cases)+';const ASSETS='+literal(oldAssets)+';';
const escapeText=s=>s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
const fallback=cases.map((ex,i)=>'<article><h2>'+String(i+1).padStart(2,'0')+'　'+escapeText(ex.title)+'</h2>'+D.render(ex.source,assets)+'<pre>'+escapeText(ex.source)+'</pre></article>').join('\n');
const studio=read('studio.in').replace('<!--@STATIC@-->',()=>fallback).replace('/*@RUNTIME@*/',()=>browser).replace('/*@DATA@*/',()=>setup);
put('Orbfin-AutoLayout.html',studio);
console.log('Automatic examples:',cases.length,'plus one edit each.');

// Each example is an independent page, with a verifiable reference and one edit.
const webFiles=['systems','net','relations','layout','photo'];
const library=webFiles.flatMap(s=>JSON.parse(read('examples/'+s+'-web.json')));
const order=['rabbit-routing','aws-manufacturing','zones','azure-cache','online-bank','ingress','aurora','sns-fanout','pubsub'];
const refs=order.map(k=>library.find(e=>e.id===k)).concat(library.filter(e=>!order.includes(e.id)));
if(new Set(refs.map(e=>e.id)).size!==library.length)throw Error('Duplicate reference.');
for(const e of refs){
  if(!e.action||e.variant===e.source||!e.ref.where||!e.ref.change||!/^https:\/\//.test(e.ref.url))throw Error(e.id);
  for(const s of [e.source,e.variant]){
    if(/\b(?:size|font|at|in|gap|pad|radius|offset|weights|points|stroke|rotate)\s*=/.test(s))throw Error('Geometry in '+e.id);
    try{D.render(s,assets)}catch(err){throw Error(e.id+' / '+err.message)}
  }
}
const webAssets={aerial:assets.aerial,airfield:assets.airfield};
const wall=refs.map((e,i)=>'<article><h2>'+String(1+i).padStart(2,'0')+'　'+escapeText(e.title)+'</h2><p>'+
  '<a rel="noopener noreferrer" target="_blank" href="'+escapeText(e.ref.url).replace(/"/g,'&quot;')+'">'+escapeText(e.ref.org+' · '+e.ref.title)+'</a>　'+escapeText(e.ref.where)+
  '</p>'+D.render(e.source,webAssets)+'<pre>'+escapeText(e.source)+'</pre><p>'+escapeText(e.ref.change)+'</p></article>').join('\n');
const code='const EXAMPLES='+literal(refs)+';const ASSETS='+literal(webAssets)+';';
const web=read('web.in').replace('<!--@STATIC@-->',()=>wall).replace('/*@RUNTIME@*/',()=>browser).replace('/*@DATA@*/',()=>code);
put('Orbfin-Reference-Lab.html',web);
fs.writeFileSync(path.join(__dirname,'examples/references.orbfin'),refs.map(e=>e.source).join('\n\n---\n\n')+'\n');
const urls=refs.map((e,i)=>'## '+String(i+1).padStart(2,'0')+'　'+e.title+'\n\n['+e.ref.org+' · '+e.ref.title+']('+e.ref.url+')\n\n'+e.ref.where+'\n\n'+e.ref.change+'\n\n実験「'+e.action+'」\n\n'+e.tip).join('\n\n');
fs.writeFileSync(path.join(__dirname,'docs/Sources.ja.md'),'# 公開図から構成した作例\n\n初期表示は出典をもとにした再構成です。実験には独自の変更も含みます。\n\n'+urls+'\n');
console.log('Reference Lab:',refs.length,'references, each with one edit.');

// Atlas includes two independent engines. Change only the global export
// and the SVG id namespace of the archived browser bundle.
const survey=['systems','business','tech','pages','data'].flatMap(k=>JSON.parse(read('examples/survey/'+k+'.json')));
const baseline=read('baseline/orbfin-0.6.0.js').replace('globalThis.Orbfin=','globalThis.Orbfin6=').replace("prefix:'od'","prefix:'prev'");
const number=i=>String(i+1).padStart(2,'0');
const oldAtlas=read('baseline/orbfin-0.7.0.js');
const D7=require('node:vm').runInNewContext(oldAtlas);
const surveyPage=survey.map((e,i)=>'<article><h2>'+number(i)+'　'+escapeText(e.title)+'</h2><p>'+escapeText(e.task)+'　v0.6 '+e.oldGrade+' → v0.7 '+e.grade+'</p>'+
  D7.render(e.source,assets)+'<pre>'+escapeText(e.source)+'</pre><p>'+escapeText(e.note)+'</p><p>'+escapeText(e.limit)+'</p>'+
  '<p><a rel="noopener noreferrer" target="_blank" href="'+escapeText(e.ref.url).replace(/"/g,'&quot;')+'">'+escapeText(e.ref.org+' · '+e.ref.title)+'</a>　'+escapeText(e.ref.where)+'</p></article>').join('\n');
const atlas=read('atlas.in').replace('/*@RUNTIME@*/',()=>baseline+'\n'+oldAtlas)
  .replace('/*@DATA@*/',()=> 'const EXAMPLES='+literal(survey)+';const ASSETS='+literal(assets)+';')
  .replace('<!--@STATIC@-->',()=>surveyPage);
put('Orbfin-Atlas.html',atlas);
fs.writeFileSync(path.join(__dirname,'examples/atlas.orbfin'),survey.map(e=>e.source).join('\n\n---\n\n')+'\n');
fs.writeFileSync(path.join(__dirname,'examples/atlas-v06.orbfin'),survey.map(e=>e.before??e.source).join('\n\n---\n\n')+'\n');
console.log('Atlas:',survey.length,'reconstructions in two versions.');

const parallels=JSON.parse(read('docs/oss.json'));
const ossLinks=o=>Object.entries(o.links).map(([t,u])=>'['+t+']('+u+')').join(' ・ ');
fs.writeFileSync(path.join(__dirname,'docs/OSS.ja.md'),[
  '# Orbfin に近い OSS の設計比較', '',
  '2026年12月20日調査。作図言語に加えて、近い目的を持つ記述フォーマットとフレームワークを含めました。記載したライセンスは参照先の本体についての表示です。個別の拡張、ホストサービス、素材の条件は別です。','',
  '自動配置と入れ子は D2、比較などの意味を入力に持つ点は AntV Infographic、スライド全体は Open Presentation Format と重なります。外観検査のような用途では、部品写真の注目範囲、比較の対象、判定に至る関係を一つの原稿に残せるかが有用な評価軸です。','',
  '公式仕様・実装の公開資料を比較しました。Orbfin と Graphviz のみ実行し、他の OSS の互換性、速度、描画品質の優劣は評価していません。','',
  ...parallels.flatMap(o=>['## '+o.name+'　'+o.license,'','関連する作例　'+o.case,'',o.fact,'',o.idea,'',ossLinks(o),'']),
  '## 作例07の再現試験','','[Graphviz の入力](../examples/comparison/hub.dot) ・ [実行結果](../examples/comparison/hub.svg)','',
  'dot 2.42.4 で次を実行しました。矢印は内部ノードを端点として保持したまま、外周で止まります。不可視の辺は整列用です。','','    dot -Tsvg examples/comparison/hub.dot -o hub.svg','',
  'Orbfin では、作例07の対等接続を代表ノード間の線で表します。ゾーンの境界を横切った情報と、ゾーン自体を接続先とした情報は別物です。','',
  '## 写真と概念図を組み合わせる','','[検査資料の原稿](../examples/inspection.orbfin) で compare を row に変更すると、左右の配置は同じで compares 関係だけが消えます。画像内の傷は説明用の生成画像です。注目箇所は著者が指定しています。','',
  '    node cli.cjs examples/inspection.orbfin inspection-output',''].join('\n'));
const note=['# 公開図40例の構図検証','','5分野から異なる配置規則を試すため各8例を選びました。各出典の一部を別の題材や表記に置き換えています。完全な模写や利用頻度を重み付けした統計ではありません。各例の要件と結果を照合した人手の判定です。','',
  '両版で同じ要件を使い、旧版では使えない構文をその版で可能な表現に置き換えました。同じコードで比較できる場合は共用しています。描画と再読込をテストし、判定はサンプルの初期状態に対して固定しています。','',
  '| 判定 | 条件 | v0.6 | v0.7 |','|---|---|---:|---:|',
  ...['座標・寸法なしで、対象の構造を直接表せる','自動配置で要点を示すが、重要な規則を文字・色・代表図形などで補う','主要な形に絶対位置・寸法・比率の指定が必要','目的に必要な幾何・計算などが欠落し、断片のみ描ける'].map((m,i)=>{
    const g='ABCD'[i];return '| '+g+' | '+m+' | '+['oldGrade','grade'].map(k=>survey.filter(e=>e[k]===g).length).join(' | ')+' |';
  }),'','26例は両版で手動の位置・寸法を省けました。そのうち12例で、枠の所属や線のまとまりを直接表せるようになりました。B の文字サイズ指定や A のスライド比率・タイトル枠は、手動の位置・寸法には含めていません。','',
  '次の検討候補は、境界上の名前付き接続点（07）、線の途中への接続（15）、行と列をまたぐ整列（13・29）です。時系列と多重度は Mermaid、数量の面積や帯幅への変換はチャート、立体形状は CAD に委ね、Orbfin で説明を加えます。これら外部ツールとの自動変換は未実装です。',''];
for(const [i,e] of survey.entries()){
  if(i%8===0)note.push('## '+e.category,'');
  note.push('### '+number(i)+'　'+e.title+'　'+e.oldGrade+' → '+e.grade,'',e.task,'',e.note,'',e.limit,'',
   '['+e.ref.org+' · '+e.ref.title+']('+e.ref.url+')　'+e.ref.where,'');
}
fs.writeFileSync(path.join(__dirname,'docs/Survey.ja.md'),note.join('\n'));

// Photograph and extension studio. The default runtime is unchanged until
// the host explicitly opts in to the optional project-specific vocabulary.
const imgCases=JSON.parse(read('examples/image-cases.json'));
const factory=JSON.parse(read('extensions/factory.json'));
const FactoryOrbfin=D.use(factory);
const photoSetup='const EXAMPLES='+literal(imgCases)+';const ASSETS='+literal(assets)+';const PLUGIN='+literal(factory)+';';
const noScript=imgCases.map((e,i)=>{
  const engine=e.extension?FactoryOrbfin:D;
  return '<article><h2>'+number(i)+'　'+escapeText(e.title)+'</h2><p>'+escapeText(e.tip)+'</p>'+engine.render(e.source,assets)+'<pre>'+escapeText(e.source)+'</pre></article>';
}).join('\n');
const live=read('photos.in')
  .replace('/*@GUI_DOCUMENT@*/',()=>read('src/gui-document.html'))
  .replace('/*@GUI_STYLE@*/',()=>read('src/gui.css'))
  .replace('/*@GUI_DECK@*/',()=>read('src/gui-deck.js'))
  .replace('/*@GUI_SOURCE@*/',()=>read('src/gui-source.js'))
  .replace('/*@GUI@*/',()=>read('src/gui.js'))
  .replace('/*@RUNTIME@*/',()=>browser).replace('/*@DATA@*/',()=>photoSetup).replace('<!--@STATIC@-->',()=>noScript);
put('Orbfin-Images.html',live);
// Annotations on Mermaid diagrams and photographs. The page loads Mermaid from
// a CDN because the versions are what it lets people compare.
put('Orbfin-Mermaid.html',read('mermaid.in')
  .replace('/*@RUNTIME@*/',()=>browser+'globalThis.OrbfinMermaid='+mermaid+';')
  .replace('/*@DATA@*/',()=>'const EXAMPLES='+literal(JSON.parse(read('examples/mermaid.json')))+';const ASSETS='+literal({camera:assets.camera})+';')
  .replace('/*@GUI_SOURCE@*/',()=>read('src/gui-source.js')));
// The offline guide launches exactly the editor built above, including the current runtime.
const manual=read('manual.in')
  .replace('<!--@DOCUMENT@-->',()=>escapeText(read('examples/document.orbfin').trim()))
  .replaceAll('/*@CAMERA@*/',()=>assets.camera.url)
  .replaceAll('/*@PARTS@*/',()=>assets.parts.url)
  .replace('/*@EDITOR@*/',()=>literal(live));
fs.writeFileSync(path.join(__dirname,'docs/Orbfin-Manual.html'),manual);
fs.writeFileSync(path.join(__dirname,'examples/images.orbfin'),imgCases.map(e=>e.source).join('\n\n---\n\n')+'\n');
console.log('Orbfin Images:',imgCases.length,'examples and',Object.keys(factory.concepts).length,'optional concepts.');
const demoSrc=imgCases[0].source;
const pack={format:'orbfinpack',version:1,source:demoSrc,assets:oldAssets,extension:factory};
fs.writeFileSync(path.join(__dirname,'examples/inspection.orbfinpack.json'),JSON.stringify(pack,null,2)+'\n');
const extra=require('./dist/orbfin-core.cjs').use(require('./extensions/staircase.cjs'));
fs.writeFileSync(path.join(__dirname,'examples/staircase.svg'),extra.render(read('examples/staircase.orbfin')));
