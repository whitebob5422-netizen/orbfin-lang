const OrbfinEditor=/* Orbfin 0.10.1 | MIT License */
(()=>{
'use strict';

const Orbfin=/* Orbfin 0.10.1 | MIT License */
(()=>{
'use strict';
// Keep automatic breaks out of authored text. Layout and rendering share
// the same metrics, without requiring installed fonts or a browser.
function paragraphInfo(text,fs,options={}){
  const {wrap,leading=1.35,rich=false,bold=false,mono=false}=options;
  if(typeof text!=='string'||!Number.isFinite(fs)||fs<=0)throw Error('Invalid paragraph text or font.');
  if(wrap!==undefined&&(!Number.isFinite(wrap)||wrap<=0||wrap>100000))
    throw Error('Use a positive wrap width up to 100000.');
  if(!Number.isFinite(leading)||leading<.8||leading>4)throw Error('Use leading between 0.8 and 4.');
  if(typeof rich!=='boolean')throw Error('rich must be a boolean.');

  // Brackets are inert unless explicitly enabled with rich. No HTML, CSS,
  // URLs or arbitrary attributes can be passed to the renderer.
  const parts=[];
  const unescape=s=>s.replace(/\\([\\[\]])/gu,'$1');
  if(!rich)parts.push({text});
  else{
    const token=/\\[\\[\]]|\[((?:\\[\s\S]|[^\\[\]])*)\]\(/gu;
    let offset=0,m;
    while((m=token.exec(text))){
      if(m[1]===undefined)continue;
      const close=text.indexOf(')',token.lastIndex);
      if(close<0)throw Error('Close the inline style list with ).');
      if(m.index>offset)parts.push({text:unescape(text.slice(offset,m.index))});
      const part={text:unescape(m[1])};
      for(const name of text.slice(token.lastIndex,close).split(',').map(v=>v.trim())){
        if(name==='bold'||name==='mono'){
          if(part[name])throw Error('Repeated inline style '+name+'.');
          part[name]=true;
        }else if(Core.color(name)&&!part.ink)part.ink=name;
        else throw Error('Use one color, bold and/or mono in [text](style).');
      }
      parts.push(part);
      token.lastIndex=offset=close+1;
    }
    if(offset<text.length)parts.push({text:unescape(text.slice(offset))});
  }

  // Use em advances consistent across CLI and browser. Ordinary Japanese
  // characters occupy one em, with a conservative allowance for Latin glyphs.
  function advance(ch,style){
    if(ch.codePointAt(0)>127)return 1;
    if(mono||style.mono)return .61;
    const w=/[MW@%]/.test(ch) ? 1.04 : /[wm&#]/.test(ch) ? .96 : /[A-Z]/.test(ch) ? .78 :
      /[ijlI.,:;'!| ]/.test(ch) ? .36 : /[frt()[\]/-]/.test(ch) ? .49 : .66;
    return (bold||style.bold)?w*1.08:w;
  }
  const noStart=/^[、。，．？！：；…ーぁぃぅぇぉっゃゅょゎゕゖァィゥェォッャュョヮヵヶ々・」』）］｝〉》】〕〗〙〛’”»),.!?:;\]}]/u;
  const noEnd=/^[「『（［｛〈《【〔〖〘〚‘“«([{]/u;
  const word=/^[A-Za-z0-9_.:/-]/;
  const lines=[], widths=[];
  function emit(chars,start,end){
    const spans=[];
    let width=0,previous;
    for(let i=start;i<end;i++){
      const {ch,style,w}=chars[i];
      width+=w;
      if(previous!==style){spans.push({...style,text:''});previous=style}
      spans.at(-1).text+=ch;
    }
    lines.push(spans);widths.push(width);
  }
  function flow(chars){
    if(wrap===undefined||!chars.length){emit(chars,0,chars.length);return}
    // Prefer a word boundary. If a single word is wider than a line, split
    // between graphemes. Do not strand an opening bracket or leading comma.
    let start=0;
    while(start<chars.length){
      let i=start,width=0,soft=start,hard=start;
      while(i<chars.length && (i===start||width+chars[i].w<=wrap+1e-7)){
        width+=chars[i++].w;
        if(i===chars.length)break;
        const a=chars[i-1].ch,b=chars[i].ch;
        if(noEnd.test(a)||noStart.test(b))continue;
        hard=i;
        if(!(word.test(a)&&word.test(b)))soft=i;
      }
      if(i===chars.length){emit(chars,start,i);break}
      const end=soft>start?soft:hard>start?hard:i;
      let visible=end;
      while(visible>start&&chars[visible-1].ch===' ')visible--;
      if(visible>start)emit(chars,start,visible);
      start=end;
      while(chars[start]?.ch===' ')start++;
      if(start===chars.length&&visible===0)emit(chars,0,0);
    }
  }
  // Keep base characters with combining marks, flags, variation selectors
  // and emoji joined by ZWJ. Explicit newlines always produce a fresh row.
  let chars=[];
  for(const style of parts){
    const clusters=style.text.match(/\n|\p{Regional_Indicator}{2}|[^\n](?:\p{M}|\p{Emoji_Modifier}|\u200d[^\n])*/gu)||[];
    for(const ch of clusters){
      if(ch==='\n'){flow(chars);chars=[]}
      else chars.push({ch,style,w:advance(ch,style)*fs});
    }
  }
  flow(chars);
  return {lines,widths,plain:parts.map(p=>p.text).join(''),
    display:lines.map(row=>row.map(p=>p.text).join('')).join('\n'),
    w:Math.max(...widths),h:lines.length*fs*leading};
}

// Flat Orbfin model, text reader, placement and SVG renderer.
const Core = (() => {
  'use strict';
  // Light fill, contour / solid fill, text.
const palette = {
  blue:   ['#e2edff','#386fd9','#1c4a9a'],
  navy:   ['#dfe6f1','#203855','#1b324e'],
  mint:   ['#d8f5ef','#118476','#096559'],
  amber:  ['#fff1cf','#d88b16','#915006'],
  red:    ['#ffebe6','#e45142','#b72e22'],
  purple: ['#ede8ff','#7853d3','#5837a8'],
  gray:   ['#f1f4f8','#8b9aae','#465872'],
  yellow: ['#fff7bb','#ffdf50','#654600'],
  pink:   ['#fee2f4','#ed70b5','#9e2266'],
  black:  ['#222222','#111111','#111111'],
  white:  ['#ffffff','#ffffff','#162943']
};

  const anchors = {c:[0,0],n:[0,-1],ne:[1,-1],e:[1,0],se:[1,1],s:[0,1],sw:[-1,1],w:[-1,0],nw:[-1,-1]};
  const dirs = {left:[-1,0],right:[1,0],above:[0,-1],below:[0,1]};
  const extraTypes = ['triangle','pentagon','hexagon','octagon','polygon','trapezoid','parallelogram','arrow','doubleArrow','corner','star','burst','cross','heart','lightning','cloud','callout','cylinder','ring','flag'];
  function extraShape(s) {
    // Template points use a 0–100 local coordinate system. Convert the points,
    // rather than scaling the SVG element, to retain a uniform stroke width.
    const num = x => Math.round(x*1000)/1000;
    const xy = (x,y) => num((x-50)*s.w/100)+','+num((y-50)*s.h/100);
    const poly = pts => '<polygon points="'+pts.map(([x,y])=>xy(x,y)).join(' ')+'"/>';
    const d = data => data.replace(/(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/g,(_,x,y)=>xy(+x,+y));
    const path = data => '<path d="'+d(data)+'"/>';
    function radial(n,inner=0,angle=-Math.PI/2) {
      n=Math.max(3,Math.min(360,Math.trunc(n)||6));
      const count=inner?n*2:n;
      const points=Array.from({length:count},(_,i)=>{
        const a=angle+2*Math.PI*i/count, r=inner&&i%2?inner:1;
        return [r*Math.cos(a), r*Math.sin(a)];
      });
      const xs=points.map(p=>p[0]),ys=points.map(p=>p[1]);
      const l=Math.min(...xs),t=Math.min(...ys),w=Math.max(...xs)-l,h=Math.max(...ys)-t;
      // Equal width and height request a regular polygon. Non-square frames stretch it.
      if (!inner && s.w===s.h) {
        const k=100/Math.max(w,h);
        return poly(points.map(([x,y])=>[50+(x-l-w/2)*k,50+(y-t-h/2)*k]));
      }
      return poly(points.map(([x,y])=>[(x-l)*100/w,(y-t)*100/h]));
    }
    switch(s.type) {
      case 'triangle': return poly([[50,0],[100,100],[0,100]]);
      case 'pentagon': return radial(5);
      case 'hexagon': return radial(6,0,0);
      case 'octagon': return radial(8,0,Math.PI/8);
      case 'polygon': return s.points?.length>=3?poly(s.points):radial(s.sides||6);
      case 'trapezoid': return poly([[20,0],[80,0],[100,100],[0,100]]);
      case 'parallelogram': return poly([[22,0],[100,0],[78,100],[0,100]]);
      case 'arrow': return poly([[0,26],[64,26],[64,0],[100,50],[64,100],[64,74],[0,74]]);
      case 'doubleArrow': return poly([[0,50],[26,0],[26,26],[74,26],[74,0],[100,50],[74,100],[74,74],[26,74],[26,100]]);
      case 'corner': return poly([[0,0],[32,0],[32,68],[100,68],[100,100],[0,100]]);
      case 'star': return radial(s.sides||5,0.45);
      case 'burst': return radial(s.sides||12,0.72);
      case 'cross': return poly([[34,0],[66,0],[66,34],[100,34],[100,66],[66,66],[66,100],[34,100],[34,66],[0,66],[0,34],[34,34]]);
      case 'heart': return path('M50,100 C40,90 0,61 0,31 C0,12 11,0 27,0 C39,0 46,8 50,17 C54,8 61,0 73,0 C89,0 100,12 100,31 C100,61 60,90 50,100 Z');
      case 'lightning': return poly([[42,0],[96,0],[59,39],[100,39],[20,100],[40,57],[0,57]]);
      case 'cloud': return path('M22,100 C8,100 0,89 0,72 C0,57 5,46 15,42 C15,24 25,14 37,18 C45,-7 74,-9 80,33 C92,35 100,47 100,67 C100,86 91,100 79,100 Z');
      case 'callout': return path('M12,0 L88,0 Q100,0 100,14 L100,66 Q100,80 88,80 L47,80 L21,100 L26,80 L12,80 Q0,80 0,66 L0,14 Q0,0 12,0 Z');
      case 'cylinder': return path('M0,16 C0,-5.333 100,-5.333 100,16 L100,84 C100,105.333 0,105.333 0,84 Z')+'<path fill="none" d="'+d('M0,16 C0,37.333 100,37.333 100,16')+'"/>';
      case 'ring': {
        const loop = r => {
          const arc=' A'+num(s.w*r/100)+' '+num(s.h*r/100)+' 0 1 0 ';
          return 'M'+xy(50-r,50)+arc+xy(50+r,50)+arc+xy(50-r,50)+'Z';
        };
        return '<path fill-rule="evenodd" d="'+loop(50)+' '+loop(31)+'"/>';
      }
      case 'flag': return path('M0,11 C33,-26 66,48 100,11 L100,89 C66,126 33,52 0,89 Z');
      default: return '';
    }
  }

  const types = ['box','line','circle','ellipse','text','diamond','chevron','image','pin','focus','zoom',...extraTypes];
  const arrows = ['->','--','<->'];
  const numeric = /^[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?$/;
  const own = (o,k) => Object.prototype.hasOwnProperty.call(o,k);
  const color = k => own(palette,k) || /^#[a-f\d]{6}$/i.test(k);
  const idPattern = /^[\p{L}_][\p{L}\p{N}_\p{M}-]*$/u;
  const round = x => Math.round(x*100)/100;
  function fail(line, message) {
    const error = new SyntaxError('Line '+line+': '+englishMessage(message));
    error.line = line;
    throw error;
  }
  // Tokens keep source spans, so dragging can patch only the position.
  function scan(raw,line) {
    const tokens = [];
    const token = /"(?:\\.|[^"\\])*"|\/\/.*|<->|->|--|(?:(?!\/\/|->|--|<->)[^\s"])+/gy;
    let i = 0;
    while(i < raw.length) {
      if (/\s/.test(raw[i])) { i++; continue; }
      token.lastIndex = i;
      const m = token.exec(raw);
      if (!m) fail(line,'文字列を半角の " で閉じてください。');
      if (m[0].startsWith('//')) break;
      tokens.push({v:m[0], start:i, end:token.lastIndex});
      i = token.lastIndex;
    }
    return tokens;
  }
  function measure(t,fs) {
    let units = 0;
    for(const c of t) units += c.charCodeAt(0) < 128 ? 0.60 : 1;
    return Math.ceil(units*fs);
  }
  const checkedURLs=new WeakMap();
  function assetOK(a) {
    if(!a || typeof a.url!=='string'||a.url.length>=18000000)return false;
    if(checkedURLs.get(a)===a.url&&Number.isInteger(a.w)&&Number.isInteger(a.h)&&a.w>0&&a.h>0&&a.w*a.h<=48000000)return true;
    const ok=
      /^data:image\/(?:png|jpeg|webp);base64,[a-zA-Z0-9+/]+=*$/.test(a.url) &&
      Number.isInteger(a.w) && Number.isInteger(a.h) && a.w>0 && a.h>0 && a.w*a.h<=48000000;
    if(ok)checkedURLs.set(a,a.url);
    return ok;
  }
  // A photo box stays a single shape for routing and semantic references.
  // Use one formula for explicitly positioned leaves and managed children.
  function photoBoxSize(asset,tw,th) {
    const [iw,ih]=assetOK(asset)?[asset.w,asset.h]:[600,400];
    const k=Math.min(240/iw,146/ih);
    return {w:Math.ceil(Math.max(144,tw+40,iw*k+20)),h:Math.ceil(Math.max(78,ih*k)+(th?th+28:20))};
  }
  function parse(source,assets={},authored=null,relations=[]) {
    let slide=null;
    const good=new Map();
    const pct=v=>/^(?:[0-9]+\.?[0-9]*|\.[0-9]+)%$/.test(v);

    if (typeof source !== 'string') throw new TypeError('図のソースを文字列で渡してください。');
    if(source.length > (authored?500000:100000)) fail(1,'入力は10万文字までです。');
    const byId = new Map(), shapes = [], edges = [];
    const lines = source.split(/\r\n?|\n/);
    lines.forEach((raw,index) => {
      const line = index+1;
      const bad = msg => fail(line,msg);
      const t = scan(raw,line);
      if (!t.length) return;
      if (shapes.length + edges.length >= 500) bad('要素数は500個までです。');
      let i=0;
      const peek = () => t[i]?.v;
      const get = () => t[i++]?.v;
      function number(min=-100000,max=100000) {
        const s=get();
        if(!numeric.test(s) || +s < min || +s > max) bad(min+'〜'+max+' の数値を指定してください。');
        return +s;
      }
      function id() {
        const name=get();
        if(!name || !idPattern.test(name)) bad('図形名は文字か _ で始めてください。');
        return name;
      }
      function label() {
        if (!peek()?.startsWith('"')) return '';
        let v;
        try { v=JSON.parse(get()); } catch { bad('文字列のエスケープを確認してください。'); }
        if(/[\u0000-\u0009\u000b-\u001f\ufffe\uffff]/.test(v) || v.length>500) bad('ラベルは制御文字を除く500文字以内にしてください。');
        return v;
      }
      function percent(min=0){
        const v=get();
        if(!pct(v)|| +v.slice(0,-1)<min || +v.slice(0,-1)>100)bad('割合は '+min+'% から 100% で指定してください。');
        return +v.slice(0,-1)/100;
      }
      function paint(){
        const v=get();
        if(!color(v))bad('色名か #rrggbb で色を指定してください。');
        return v;
      }
      if(peek()==='slide' && !arrows.includes(t[1]?.v)){
        if(slide||shapes.length||edges.length)bad('slide は先頭に1回だけ書いてください。');
        get();
        const ratio={'16:9':[960,540],'4:3':[720,540],square:[720,720],'1:1':[720,720],'9:16':[540,960]};
        const [w,h]=own(ratio,peek())?ratio[get()]:numeric.test(peek())?[number(1,5000),number(1,5000)]:[960,540];
        slide={w,h,bg:peek()?paint():'white'};
        if(peek())bad('slide は縦横比または幅と高さ、背景色の順に指定します。');
        return;
      }
      if (arrows.includes(t[1]?.v)) {
        const from=id(), kind=get(), to=id(), text=label();
        if(from===to) bad('接続先は別の図形を選んでください。');
        const edge={from,to,kind,text,line,color:'gray',dashed:false};
        while(peek()) {
          const key=get();
          if(color(key)) edge.color=key;
          else if (key==='dashed') edge.dashed=true;
          else if (key==='route') edge.route=get();
          else if (key==='bundle') edge.bundle=get();
          else if (key==='stroke') edge.stroke=number(0.1,32);
          else bad('線の指定「'+key+'」を確認してください。');
        }
        edges.push(edge);
        return;
      }
      const type=get();
      if(!types.includes(type)) bad('図形「'+type+'」は未対応です。図形一覧をご覧ください。');
      const name=id();
      if(byId.has(name)) bad('図形名「'+name+'」が重複しています。');
      const s={id:name,type,line,text:label(),x:0,y:0,dx:0,dy:0,fs:18,
        color:type==='text'?'navy':'blue',end:t[t.length-1].end};
      s.spans={};
      const original=authored?.[shapes.length];
      if(type==='image'||(type==='box'&&original?.src)){
        s.asset=type==='image'?(s.text||name):original.src;
        if(type==='image')s.text='';
        else if(original.alt)s.alt=original.alt;
        if(!good.has(s.asset))good.set(s.asset,own(assets,s.asset)&&assetOK(assets[s.asset])?assets[s.asset]:null);
        const a=good.get(s.asset);
        s.iw=a?.w||600; s.ih=a?.h||400; s.missing=!a;s.fit='contain';
      }
      if(type==='pin'){s.solid=true; s.color='red';}
      if(type==='focus'){s.outline=true;s.color='yellow';s.stroke=4;s.dim=55;}
      const used=new Set();
      while(peek()){
        const tokenStart=t[i].start;
        const key=get();
        const group=key==='at'||key==='in'||own(dirs,key)?'位置':color(key)?'色':key;
        if(used.has(group)) bad('「'+group+'」の指定が重複しています。');
        used.add(group);
        if (key==='in') {
          if(!slide)bad('in を使うには先頭に slide が必要です。');
          const part=get(), w=slide.w,h=slide.h,margin=w*.046875,gap=w*.025;
          let col=0,total=0;
          if(part==='left'||part==='right'){col=part==='left'?1:2;total=2;}
          else if(/^[1-6]\/[1-6]$/.test(part))[col,total]=part.split('/').map(Number);
          else if(part==='body'){col=1;total=1;}
          else if(part==='page')s.slot={x:w/2,y:h/2,w,h};
          else if((part==='title'||part==='subtitle')&&type==='text'){
            s.heading=part;
            s.slot={x:margin,y:h*(part==='title'?.1:.18),w:w-2*margin,h:h*.085};
          } else bad('in の後に title、subtitle、left、right、body、page、または 1/3 等を指定してください。');
          if(total){
            if(col>total)bad('列番号は総列数以下にしてください。');
            const cw=(w-2*margin-gap*(total-1))/total;
            s.slot={x:margin+cw/2+(col-1)*(cw+gap),y:h*.55,w:cw,h:h*.60};
          }
          s.x=s.slot.x; s.y=s.slot.y;
        } else if (key==='at') {
          if(pct(peek())){
            if(!slide)bad('画面上の割合を使うときは先頭に slide を書きます。');
            s.percentStart=t[i].start;s.fx=percent();s.fy=percent();s.percentEnd=t[i-1].end;
          } else if(numeric.test(peek())) {
            const start=t[i].start;
            s.x=number(); s.y=number();
            s.xySpan=[start,t[i-1].end];
          } else {
            const [ref,anchor='c',extra]=(get()||'').split('.');
            if (!idPattern.test(ref)||!own(anchors,anchor)||extra!==undefined) bad('at には座標か図形名を指定します。例　at A.ne');
            s.ref=ref; s.anchor=anchor;
            if(pct(peek())){
              if(anchor!=='c')bad('割合の前には図形名だけを書きます。');
              s.percentStart=t[i].start;s.fx=percent();s.fy=percent();s.percentEnd=t[i-1].end;
            }
          }
        } else if(own(dirs,key)) {
          s.dir=key; s.ref=id(); s.gap=numeric.test(peek())?number(0):48;
        } else if(key==='offset') {
          const start=t[i-1].start;
          s.dx=number(); s.dy=number(); s.offsetSpan=[start,t[i-1].end];
        } else if(key==='size' && type!=='text') {
          const square=['circle','pin','ring','star','burst','line'].includes(type);
          if(pct(peek())){
            s.fw=percent(.01);s.fh=square?s.fw:percent(.01);
          } else {
            s.w=number(1); s.h=square && !numeric.test(peek())?s.w:number(1);
          }
        } else if(key==='from' && type==='zoom') s.from=id();
        else if(key==='sides'&&['polygon','star','burst'].includes(type)){
          s.sides=number(3,64);if(!Number.isInteger(s.sides))bad('辺の数は整数で指定してください。');
        } else if(key==='points'&&type==='polygon'){
          s.points=[];
          while(peek()?.includes(',')){
            const pair=get().split(',');
            if(pair.length!==2||pair.some(n=>!numeric.test(n)||+n<0||+n>100))bad('頂点は 0〜100 の x,y で指定してください。');
            s.points.push(pair.map(Number));
          }
          if(s.points.length<3||s.points.length>128)bad('頂点は3〜128個です。');
        } else if(key==='align'&&type==='text'){
          s.align=get();if(!['left','center','right'].includes(s.align))bad('align は left、center、right から選びます。');
        } else if(key==='border') {s.border=paint(); if(numeric.test(peek()))s.stroke=number(0,80);}
        else if(key==='stroke') s.stroke=number(0,80);
        else if(key==='alpha'||key==='tint'||(key==='dim'&&type==='focus')) s[key]=number(0,100);
        else if(key==='ink'||key==='fill'||key==='highlight') s[key]=paint();
        else if(key==='rotate'&&!['image','focus','zoom'].includes(type)) s.rotate=number(-360,360);
        else if(key==='outline'||key==='flat'||key==='shadow') s[key]=true;
        else if(['contain','cover'].includes(key)&&s.asset)s.fit=key;
        else if(key==='round'&&['image','zoom','focus'].includes(type))s.radius=10000;
        else if(key==='font') s.fs=number(6,160);
        else if(key==='wrap'&&type==='text')s.wrap=number(0,100000);
        else if(key==='leading'&&type==='text')s.leading=number(.8,4);
        else if(key==='rich'&&type==='text')s.rich=true;
        else if(key==='radius' && ['box','image','zoom','focus'].includes(type)) s.radius=number(0);
        else if(key==='solid'||key==='dashed'||key==='bold'||key==='mono'&&type==='text') s[key]=true;
        else if(color(key)) s.color=key;
        else bad('指定「'+key+'」を確認してください。文字列は " " で囲みます。');
        s.spans[group]=[tokenStart,t[i-1].end];
      }
      if(s.heading){
        if(!s.align)s.align='left';
        if(s.align==='center')s.x=slide.w/2;
        if(s.align==='right')s.x=slide.w-s.x;
        if(!used.has('font'))s.fs=s.heading==='title'?30:18;
        if(s.heading==='title')s.bold=true;
      }
      if(s.slot&&!used.has('size')&&['image','box','zoom'].includes(type)){
        s.w=s.slot.w;s.h=s.slot.h;
      }
      if(s.points&&s.sides)bad('points と sides は片方だけ指定できます。');
      if(type==='zoom'&&!s.from)bad('zoom は from で写真上の枠を選んでください。');
      if(type==='focus'&&!s.ref)bad('focus には at で画像を指定します。');
      if(s.fit&&used.has('contain')&&used.has('cover'))bad('contain と cover は両方使えません。');
      if(type==='text'&&(s.rich||s.wrap!==undefined||s.leading!==undefined)){
        try{s.paragraph=paragraphInfo(s.text,s.fs,s)}
        catch(e){bad(e.message)}
        s.text=s.paragraph.display;
      }
      const rows=s.text.split('\n'),tw=s.paragraph?.w??Math.max(...rows.map(v=>measure(v,s.fs))),
        th=s.paragraph?.h??Math.ceil(rows.length*s.fs*1.35);
      if(!s.w){
        if(type==='text') {s.w=tw+4;s.h=th;}
        else if(type==='image'){const scale=Math.min(540/s.iw,360/s.ih);s.w=round(s.iw*scale);s.h=round(s.ih*scale);}
        else if(type==='box'&&s.asset)Object.assign(s,photoBoxSize(good.get(s.asset),tw+(s.highlight?s.fs*.46:0),s.text?th:0));
        else if(type==='focus') {s.w=108;s.h=80;}
        else if(type==='zoom') {s.w=s.h=170;}
        else if(type==='pin')s.w=s.h=34;
        else if(type==='line')s.w=160;
        else if(extraTypes.includes(type)) {s.w=s.h=100;}
        else if(type==='circle') s.w=s.h=Math.max(82,tw+28,th+28);
        else if(type==='diamond') {s.w=Math.max(132,tw*2+24); s.h=Math.max(100,th*2+24);}
        else {s.w=Math.max(144,tw+(type==='chevron'?76:40));s.h=Math.max(66,th+28);}
      }
      if(!used.has('位置')&&shapes.length) {
        s.ref=shapes[shapes.length-1].id; s.dir='right'; s.gap=48;
      }
      if(!used.has('位置')&&!shapes.length&&slide){s.x=slide.w/2;s.y=slide.h/2;}
      if(original)for(const key of flags)if(original[key]===false)s[key]=false;
      if(original?.mark)s.mark=true;
      shapes.push(s);
      byId.set(name,s);
    });
    // Resolve relative positions, including forward references, exactly once.
    const visiting=new Set(), ready=new Set();
    function place(s) {
      if(ready.has(s)) return;
      if(visiting.has(s)) fail(s.line,'図形「'+s.id+'」の位置指定が循環しています。');
      visiting.add(s);
      const p=s.ref?byId.get(s.ref):null;
      if(s.ref&&!p)fail(s.line,'図形「'+s.ref+'」が見つかりません。');
      if(p)place(p);
      if(s.type==='focus'&&p?.type!=='image')fail(s.line,'focus は画像の上に置いてください。');
      const basis=p?.photo||p||s.slot||(slide&&{w:slide.w,h:slide.h,x:slide.w/2,y:slide.h/2});
      if(s.fw!==undefined){
        if(!basis)fail(s.line,'割合サイズには基準の図形か slide が必要です。');
        s.w=s.fw*basis.w;
        s.h=['circle','pin','ring','star','burst'].includes(s.type)?s.w:s.fh*basis.h;
      }
      // The size of a line is its length. rotate gives the direction.
      if(s.type==='line')s.h=Math.max(1,s.stroke??(s.border?3:2));
      if(s.fx!==undefined){
        s.baseW=basis.w; s.baseH=basis.h;
        s.x=basis.x+(s.fx-.5)*basis.w;
        s.y=basis.y+(s.fy-.5)*basis.h;
      } else if(p) {
        if(s.dir) {
          const [u,v]=dirs[s.dir];
          s.x=p.x+u*((p.w+s.w)/2+s.gap);
          s.y=p.y+v*((p.h+s.h)/2+s.gap);
        } else {
          const [u,v]=anchors[s.anchor];
          s.x=p.x+u*p.w/2; s.y=p.y+v*p.h/2;
        }
      }
      s.x+=s.dx; s.y+=s.dy;
      s.anchorX=s.x;s.anchorY=s.y;
      if(s.align==='left')s.x+=s.w/2;
      if(s.align==='right')s.x-=s.w/2;
      if(s.type==='image'){
        const factor=(s.fit==='cover'?Math.max:Math.min)(s.w/s.iw,s.h/s.ih);
        s.photo={x:s.x,y:s.y,w:s.iw*factor,h:s.ih*factor};
      }
      if(s.type==='box'&&s.asset){
        // The caption and the image have separate regions. Keep percentage
        // references on the box relative to its outer bounds, as before.
        const th=s.text?s.text.split('\n').length*s.fs*1.35:0;
        if(s.h<=th)fail(s.line,'The photo box is too short for its caption. Increase its height or remove size.');
        const pad=Math.min(10,s.fs*.56,s.w*.1,(s.h-th)*.2);
        const gap=th?pad*.8:0;
        const w=s.w-2*pad,h=s.h-2*pad-gap-th;
        const factor=(s.fit==='cover'?Math.max:Math.min)(w/s.iw,h/s.ih);
        s.attachment={x:s.x,y:s.y-(th+gap)/2,w,h,iw:s.iw*factor,ih:s.ih*factor,pad};
        s.captionY=(s.h-th)/2-pad;
      }
      if(s.type==='zoom'){
        const target=byId.get(s.from);
        if(!target)fail(s.line,'拡大する枠「'+s.from+'」が見つかりません。');
        place(target);
        const img=byId.get(target.ref);
        if(!img||img.type!=='image')fail(s.line,'拡大する枠を at で画像上に置いてください。');
        const k=Math.max(s.w/target.w,s.h/target.h);
        s.asset=img.asset; s.missing=img.missing;
        s.photo={x:s.x+(img.x-target.x)*k,y:s.y+(img.y-target.y)*k,w:img.photo.w*k,h:img.photo.h*k};
      }
      if(![s.x,s.y,s.w,s.h].every(Number.isFinite)||s.w<=0||s.h<=0)fail(s.line,'サイズまたは位置を確認してください。');
      visiting.delete(s); ready.add(s);
    }
    shapes.forEach(place);
    for(const e of edges) for(const key of [e.from,e.to]) {
      if(!byId.has(key)) fail(e.line,'図形「'+key+'」が見つかりません。');
    }
    if(authored?.some(s=>s.frameFor)){
      const parent=new Map(relations.filter(r=>r.kind==='partOf').map(r=>[r.from,r.to]));
      const frames=new Set(authored.map(s=>s.frameFor).filter(Boolean));
      shapes.forEach((s,i)=>{
        const spec=authored[i];
        if(spec.frameFor)s.frameFor=spec.frameFor;
        if(spec.decorative)s.decorative=true;
        s.zones=[];
        const seen=new Set();
        for(let id=spec.group;id&&!seen.has(id);id=parent.get(id)){
          seen.add(id);if(frames.has(id))s.zones.push(id);
        }
      });
    }
    return {shapes,edges,slide};
  }

  const esc = v => String(v).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  const colors = name => own(palette,name)?palette[name]:[name,name,name];
  function contrast(hex){
    const [r,g,b]=hex.slice(1).match(/../g).map(v=>parseInt(v,16));
    return r*.299+g*.587+b*.114>161?'#152a43':'#ffffff';
  }
  function textAt(v,x,y,fs,ink,weight) {
    if(!v) return '';
    const rows=v.split('\n');
    return '<text text-anchor="middle" fill="'+ink+'" font-size="'+fs+'" font-weight="'+weight+'">'+rows.map((row,j)=>
      '<tspan x="'+round(x)+'" y="'+round(y+(j-(rows.length-1)/2)*fs*1.35+fs*.35)+'">'+esc(row)+'</tspan>'
    ).join('')+'</text>';
  }
  const pigment=c=>colors(c)[1];
  const labelColor=c=>['white','yellow','pink','black'].includes(c)?pigment(c):colors(c)[2];
  const monoFamily='DejaVu Sans Mono, Menlo, Consolas, Noto Sans CJK JP, monospace';
  function paragraphSVG(s,ink,step){
    const {lines}=s.paragraph;
    const left=s.align==='left',right=s.align==='right';
    const x=left?-s.w/2:right?s.w/2:0;
    const renderRun=run=>{
      const text=esc(run.text);
      if(!run.ink&&!run.bold&&!run.mono)return text;
      return '<tspan'+(run.ink?' fill="'+labelColor(run.ink)+'"':'')+(run.bold?' font-weight="750"':'')+
        (run.mono?' font-family="'+monoFamily+'"':'')+'>'+text+'</tspan>';
    };
    return '<text text-anchor="'+(left?'start':right?'end':'middle')+'" fill="'+ink+
      '" font-size="'+s.fs+'" font-weight="'+(s.bold?750:500)+'" xml:space="preserve">'+
      lines.map((runs,j)=>'<tspan x="'+x+'" y="'+round((j-(lines.length-1)/2)*step+s.fs*.35)+'">'+
        runs.map(renderRun).join('')+'</tspan>').join('')+'</text>';
  }
  function shapeSVG(s,ctx){
    const [light,strong,ink]=colors(s.color);
    const w=s.w,h=s.h,x=w/2,y=h/2,r=Math.min(24,w*.2,h*.32);
    const pic=s.type==='image'||s.type==='zoom';
    const stroke=s.border?pigment(s.border):pic||s.flat?'none':strong;
    const sw=s.stroke??(s.border?3:2);
    const radius=Math.min(s.radius??(s.type==='box'?12:0),x,y);
    const rect='<rect x="'+(-x)+'" y="'+(-y)+'" width="'+w+'" height="'+h+'" rx="'+radius+'"/>';
    let body='',before='',after='';
    switch (s.type){
      case 'focus': case 'box': case 'image': case 'zoom': body=rect;break;
      case 'pin': case 'circle': case 'ellipse': body='<ellipse rx="'+x+'" ry="'+y+'"/>';break;
      case 'diamond': body='<polygon points="0,'+(-y)+' '+x+',0 0,'+y+' '+(-x)+',0"/>';break;
      case 'chevron': body='<polygon points="'+[-x,-y,x-r,-y,x,0,x-r,y,-x,y,r-x,0].join(' ')+'"/>';break;
      case 'line': body='<line x1="'+(-x)+'" x2="'+x+'"/>';break;
      case 'text':break;
      default: body=extraShape(s);
    }
    if(pic||s.attachment){
      const a=s.attachment;
      const p=a?{x:a.x,y:a.y,w:a.iw,h:a.ih}:s.photo;
      const viewport=a?'<rect x="'+round(-a.w/2)+'" y="'+round(a.y-s.y-a.h/2)+'" width="'+round(a.w)+
        '" height="'+round(a.h)+'" rx="'+round(Math.min(radius*.55,a.w/2,a.h/2))+'"/>':rect;
      const clip=ctx.prefix+'c'+s.line;
      ctx.defs.push('<clipPath id="'+clip+'">'+viewport+'</clipPath>');
      ctx.clip.set(s.id,clip);
      if(s.missing){
        if(a){
          const message='Missing image';
          const font=Math.min(15,a.h*.55,a.w/(message.length*.68));
          before='<g fill="#eef2f6">'+viewport+'</g>'+textAt(message,0,a.y-s.y,font,'#395679',550);
        }else before='<g fill="#e7eef8">'+rect+'</g>'+textAt(englishMessage('画像を選択　'+s.asset),0,0,16,'#395679',550);
      } else {
        if(!ctx.pictures.has(s.asset)){
          const key=ctx.prefix+'p'+s.line;
          ctx.pictures.set(s.asset,key);
          ctx.defs.push('<image id="'+key+'" xlink:href="'+ctx.assets[s.asset].url+'" width="1" height="1" preserveAspectRatio="none"/>');
        }
        before='<g clip-path="url(#'+clip+')"><use xlink:href="#'+ctx.pictures.get(s.asset)+'" transform="translate('+
          [p.x-s.x-p.w/2,p.y-s.y-p.h/2].map(round).join(' ')+') scale('+[p.w,p.h].map(round).join(' ')+')"/></g>';
      }
      if(a){
        const title=s.alt?.trim()||s.text||s.id;
        after='<g role="img" aria-label="'+esc(title)+'"><title>'+esc(title)+'</title>'+before+'</g>';
        before='';
      }else{
        // Keep the white space of contain frames draggable.
        before+='<g fill="white" fill-opacity="0" pointer-events="all">'+rect+'</g>';
      }
    }
    if(s.type==='focus' && s.dim){
      const img=ctx.index.get(s.ref),p=img.photo, a=img.x-s.x,b=img.y-s.y;
      const fw=Math.min(img.w,p.w),fh=Math.min(img.h,p.h);
      const k=ctx.prefix+'s'+s.line;
      ctx.defs.push('<clipPath id="'+k+'"><rect x="'+(a-fw/2)+'" y="'+(b-fh/2)+'" width="'+fw+'" height="'+fh+'" rx="'+Math.min(img.radius||0,fw/2,fh/2)+'"/></clipPath>');
      const d='M'+(a-fw/2)+' '+(b-fh/2)+' h'+fw+' v'+fh+' h-'+fw+' Z '+
        'M'+(-x+radius)+' '+(-y)+' H'+(x-radius)+' Q'+x+' '+(-y)+' '+x+' '+(-y+radius)+' V'+(y-radius)+' Q'+x+' '+y+' '+(x-radius)+' '+y+' H'+(-x+radius)+' Q'+(-x)+' '+y+' '+(-x)+' '+(y-radius)+' V'+(-y+radius)+' Q'+(-x)+' '+(-y)+' '+(-x+radius)+' '+(-y)+' Z';
      before='<path pointer-events="none" clip-path="url(#'+k+')" fill="#0b192b" fill-opacity="'+(s.dim/100)+'" fill-rule="evenodd" d="'+d+'"/>';
    }
    const fill=pic||s.outline?'none':s.fill?pigment(s.fill):s.solid?strong:light;
    const textInk=s.ink?labelColor(s.ink):s.type==='text'?labelColor(s.color):s.highlight?'#192d40':s.outline?ink:(s.fill||s.solid||s.color[0]==='#'?contrast(fill):ink);
    const ty=s.attachment?s.captionY:s.type==='callout'?-h*.09:s.type==='triangle'?h*.115:0;
    const rows=s.text.split('\n'),step=s.fs*(s.leading??1.35);
    const marker=!s.highlight||!s.text?'':rows.map((row,j)=>{
      const ww=(s.paragraph?.widths[j]??measure(row,s.fs))+s.fs*.45;
      const mx=s.align==='left'?-x-s.fs*.17:s.align==='right'?x-ww+s.fs*.17:-ww/2;
      return '<rect x="'+mx+'" y="'+round(ty+(j-(rows.length-1)/2)*step-s.fs*.45)+'" width="'+ww+'" height="'+(s.fs*1.08)+'" rx="2" fill="'+pigment(s.highlight)+'"/>';
    }).join('');
    const label=s.paragraph?paragraphSVG(s,textInk,step):s.align&&s.align!=='center'?
      '<text text-anchor="'+(s.align==='left'?'start':'end')+'" fill="'+textInk+'" font-size="'+s.fs+'" font-weight="'+(s.bold?750:500)+'">'+
       rows.map((row,j)=>'<tspan x="'+(s.align==='left'?-x:x)+'" y="'+round((j-(rows.length-1)/2)*s.fs*1.35+s.fs*.35)+'">'+esc(row)+'</tspan>').join('')+'</text>':
      textAt(s.text,0,ty,s.fs,textInk,s.bold?750:550);
    const shade=s.shadow?'<g fill="#18283e" opacity=".14" transform="translate(4 6)" pointer-events="none">'+body+'</g>':'';
    return '<g data-id="'+esc(s.id)+'" data-node="'+esc(s.id)+'" transform="translate('+round(s.x)+' '+round(s.y)+')'+(s.rotate?' rotate('+s.rotate+')':'')+'" opacity="'+((s.alpha??100)/100)+'">'+
      shade+before+'<g stroke="'+stroke+'" fill="'+fill+'" fill-opacity="'+((s.tint??100)/100)+'" stroke-width="'+sw+'" stroke-linejoin="round"'+
      (s.dashed?' stroke-dasharray="8 6"':'')+(s.outline?' pointer-events="all"':'')+'>'+body+'</g>'+after+marker+(s.mono?'<g font-family="'+monoFamily+'" xml:space="preserve">'+label+'</g>':label)+'</g>';
  }
  function distance(s,u,v) {
    if(s.rotate){
      // Turn the direction into the frame of the shape instead.
      const a=s.rotate*Math.PI/180,c=Math.cos(a),d=Math.sin(a);
      [u,v]=[u*c+v*d,v*c-u*d];
    }
    const ax=2*Math.abs(u)/s.w, ay=2*Math.abs(v)/s.h;
    if(['circle','pin','ellipse','ring'].includes(s.type)) return 1/Math.hypot(ax,ay);
    if(s.type==='diamond') return 1/(ax+ay);
    if(s.type==='chevron'){
      const w=s.w/2,h=s.h/2,r=Math.min(24,s.w*.2,s.h*.32);
      const k=u+r*Math.abs(v)/h;
      return 1/Math.max(ay,k/w,-k/(w-r));
    }
    const d=1/Math.max(ax,ay);
    if(s.type==='box'){
      const radius=Math.min(s.radius??12,s.w/2,s.h/2);
      const cx=s.w/2-radius, cy=s.h/2-radius;
      if(Math.abs(u)*d>cx && Math.abs(v)*d>cy) {
        const dot=cx*Math.abs(u)+cy*Math.abs(v);
        return dot+Math.sqrt(Math.max(0,dot*dot+radius*radius-cx*cx-cy*cy));
      }
    }
    return d;
  }
  function edgeSVG(e,a,b,include){
    const len=Math.hypot(b.x-a.x,b.y-a.y);
    if(!len) return '';
    const u=(b.x-a.x)/len,v=(b.y-a.y)/len;
    const start=distance(a,u,v)+(a.mark?0:4),end=len-distance(b,-u,-v)-(b.mark?0:4);
    if(end<=start) return '';
    const col=colors(e.color)[1], headSize=Math.min(10,(end-start)*.33);
    function point(t,perp=0){return [round(a.x+t*u-perp*v),round(a.y+t*v+perp*u)];}
    function head(t,dir){
      return '<polygon fill="'+col+'" points="'+[point(t),point(t+dir*headSize,headSize*.5),point(t+dir*headSize,-headSize*.5)].join(' ')+'"/>';
    }
    const left=e.kind==='<->',right=e.kind!=='--';
    let result='<path fill="none" stroke="'+col+'" stroke-width="'+(e.stroke||2.2)+'" '+(e.dashed?'stroke-dasharray="6 4" ':'')+
      'd="M '+point(start+(left?headSize*.75:0))+' L '+point(end-(right?headSize*.75:0))+'"/>';
    if(left) result+=head(start,1);
    if(right) result+=head(end,-1);
    if(e.text) {
      const rows=e.text.split('\n'),w=Math.max(...rows.map(t=>measure(t,15)))+6,h=rows.length*21;
      const [cx,cy]=point((start+end)/2);
      const horizontal=Math.abs(u)>=Math.abs(v);
      const x=horizontal?cx:cx+w/2+9,y=horizontal?cy-h/2-6:cy;
      include(x,y,w,h);
      result+=textAt(e.text,x,y,15,colors(e.color)[2],550);
    }
    return result;
  }
  // A* on obstacle-aligned tracks. Callers supply padded, closed rectangles.
// Screen units, no scale-dependent pixel raster or external routing library.
function orthogonalPath(start,end,obstacles,lines=[],options={}){
  const valid=(a,n)=>Array.isArray(a)&&a.length===n&&a.every(Number.isFinite);
  if(!valid(start,2)||!valid(end,2)||!Array.isArray(obstacles)||obstacles.length>512||
     !Array.isArray(lines)||lines.length>4096||!options)return null;
  for(const line of lines)if(!Array.isArray(line)||!valid(line[0],2)||!valid(line[1],2))return null;
  for(const r of obstacles){
    if(!valid(r,4)||r[0]>r[2]||r[1]>r[3])return null;
    for(const [x,y] of [start,end])if(x>=r[0]&&x<=r[2]&&y>=r[1]&&y<=r[3])return null;
  }
  if(start[0]===end[0]&&start[1]===end[1])return [start.slice()];
  // Put a track just outside each face. In narrow corridors use the
  // midpoint, so even a slit thinner than the usual clearance survives.
  const tracks=[0,1].map(k=>{
    const a=start[k],b=end[k],axis=new Set([a,b,(a+b)/2,a-12,a+12,b-12,b+12]);
    const low=new Set(obstacles.map(r=>r[k])),high=new Set(obstacles.map(r=>r[k+2]));
    const faces=[...new Set([...low,...high])].sort((u,v)=>u-v);
    for(const [i,v] of faces.entries()){
      if(low.has(v))axis.add(i?Math.max(v-10,(faces[i-1]+v)/2):v-10);
      if(high.has(v))axis.add(i+1<faces.length?Math.min(v+10,(faces[i+1]+v)/2):v+10);
    }
    return [...axis].sort((u,v)=>u-v);
  });
  const [xs,ys]=tracks,W=xs.length,N=W*ys.length;
  if(N>128000)return null;
  // Positive edges store the same cost in either traversal direction.
  const cost=[new Float64Array(N),new Float64Array(N)];
  function lower(a,v){
    let l=0,r=a.length;
    while(l<r){const i=(l+r)>>1;if(a[i]<v)l=i+1;else r=i}
    return l;
  }
  for(const k of [0,1]){
    const u=tracks[k],v=tracks[1-k],tab=cost[k];
    const index=(i,j)=>k?i*W+j:j*W+i;
    for(const r of obstacles){
      const from=Math.max(0,lower(u,r[k])-1);
      const hi=lower(u,r[k+2]),last=Math.min(u.length-2,hi-(u[hi]===r[k+2]?0:1));
      for(let j=lower(v,r[1-k]);j<v.length&&v[j]<=r[3-k];j++)
        for(let i=from;i<=last;i++)tab[index(i,j)]=Infinity;
    }
    // Crossing a wire has a modest cost. Sharing its length is expensive.
    for(const [p,q] of lines){
      const s=p[k],t=q[k],a=p[1-k],b=q[1-k];
      if(a===b){
        const lo=Math.min(s,t),hi=Math.max(s,t);
        for(let j=lower(v,a-4);j<v.length&&v[j]<=a+4;j++){
          for(let i=Math.max(0,lower(u,lo)-1);i<u.length-1&&u[i]<hi;i++){
            const len=Math.min(hi,u[i+1])-Math.max(lo,u[i]);
            if(len>0)tab[index(i,j)]+=30*len+80;
          }
        }
      }else{
        for(let j=lower(v,Math.min(a,b));j<v.length&&v[j]<=Math.max(a,b);j++){
          const x=s+(v[j]-a)*(t-s)/(b-a),i=lower(u,x);
          if(x===u[i]){
            if(i>0)tab[index(i-1,j)]+=14;
            if(i<u.length-1)tab[index(i,j)]+=14;
          }else if(i>0&&i<u.length)tab[index(i-1,j)]+=28;
        }
      }
    }
  }
  // Retain both arrival axes per point. Losing one could discard the
  // cheapest continuation at the next turn. Each state is queued at most once
  // concurrently, with decrease-key instead of accumulating stale entries.
  const score=new Float64Array(2*N).fill(Infinity),total=new Float64Array(2*N);
  const parent=new Int32Array(2*N).fill(-1),pos=new Int32Array(2*N).fill(-1);
  const heap=[];
  const before=(a,b)=>total[a]<total[b]||(total[a]===total[b]&&a<b);
  function put(i,id){heap[i]=id;pos[id]=i}
  function enqueue(id,f){
    total[id]=f;
    let i=pos[id]<0?heap.length:pos[id];
    while(i>0){
      const up=(i-1)>>1;
      if(!before(id,heap[up]))break;
      put(i,heap[up]);i=up;
    }
    put(i,id);
  }
  function pop(){
    const top=heap[0],last=heap.pop();
    pos[top]=-2;
    if(heap.length){
      let i=0;
      while(2*i+1<heap.length){
        let child=2*i+1;
        if(child+1<heap.length&&before(heap[child+1],heap[child]))child++;
        if(!before(heap[child],last))break;
        put(i,heap[child]);i=child;
      }
      put(i,last);
    }
    return top;
  }
  const cell=p=>ys.indexOf(p[1])*W+xs.indexOf(p[0]);
  const startCell=cell(start),goal=cell(end),turn=24;
  const mx=(start[0]+end[0])/2,my=(start[1]+end[1])/2;
  for(const k of [0,1]){
    const id=2*startCell+k;
    score[id]=options.startAxis===1-k?turn+1:0;
    enqueue(id,score[id]);
  }
  while(heap.length){
    const id=pop(),here=id>>1,i=here%W,j=(here/W)|0;
    if(here===goal){
      const path=[];
      for(let s=id;s!==-1;s=parent[s]){
        const n=s>>1,x=xs[n%W],y=ys[(n/W)|0];
        const a=path.at(-1),b=path.at(-2);
        if(b&&(x===a[0]&&x===b[0]||y===a[1]&&y===b[1]))path.pop();
        path.push([x,y]);
      }
      return path.reverse();
    }
    const visit=(n,x,y,k)=>{
      const dest=2*n+k;
      if(pos[dest]===-2)return;
      const penalty=cost[k][Math.min(n,here)];
      if(!Number.isFinite(penalty))return;
      let g=score[id]+Math.abs(x-xs[i])+Math.abs(y-ys[j])+penalty;
      if((id&1)!==k)g+=turn+Math.min(.5,(Math.abs(xs[i]-mx)+Math.abs(ys[j]-my))*.0001);
      if(n===goal&&options.endAxis===1-k)g+=turn+1;
      if(g>=score[dest])return;
      score[dest]=g;parent[dest]=id;
      enqueue(dest,g+Math.abs(end[0]-x)+Math.abs(end[1]-y));
    };
    if(i>0)visit(here-1,xs[i-1],ys[j],0);
    if(i+1<W)visit(here+1,xs[i+1],ys[j],0);
    if(j>0)visit(here-W,xs[i],ys[j-1],1);
    if(j+1<ys.length)visit(here+W,xs[i],ys[j+1],1);
  }
  return null;
}

// Port assignment and layered wiring. Work in rendered coordinates so the
// compact, expanded and JSON representations can share exactly the same pass.
function route(all,edges){
  if(!edges.length)return;
  // Annotations sit on top of a finished drawing and never divert its wires.
  const shapes=all.filter(s=>!s.mark);
  const byId=new Map(shapes.map(s=>[s.id,s])),ports=new Map(),jobs=[];
  const rect=(x,y,w,h,air=0)=>[x-w/2-air,y-h/2-air,x+w/2+air,y+h/2+air];
  const obstacles=shapes.map(s=>{
    const a=(s.rotate||0)*Math.PI/180,c=Math.abs(Math.cos(a)),d=Math.abs(Math.sin(a));
    return rect(s.x,s.y,s.w*c+s.h*d,s.w*d+s.h*c,5);
  });
  const frames=shapes.filter(s=>s.frameFor);
  const indexFrame=new Map(frames.map(s=>[s.frameFor,s]));
  const barriers=(a,b)=>obstacles.filter((o,i)=>{
    const id=shapes[i].frameFor;
    return !id||(!a.zones?.includes(id)&&!b.zones?.includes(id));
  });
  function inside(r,o){return r[0]>=o[0]&&r[1]>=o[1]&&r[2]<=o[2]&&r[3]<=o[3]}
  const boxes=new Map(shapes.map((s,i)=>[s,obstacles[i]]));
  // A bundle may use its parent's outgoing side even if another edge
  // needs to cross a different layer. Distinct target IDs remain intact.
  const along=(s,k)=>k?s.y:s.x;
  const span=(s,k)=>{
    if(!s.rotate)return k?s.h:s.w;
    const a=s.rotate*Math.PI/180,c=Math.abs(Math.cos(a)),d=Math.abs(Math.sin(a));
    return k?s.w*d+s.h*c:s.w*c+s.h*d;
  };
  // How far a turned shape reaches along an axis, beside its center line.
  function edgeOf(s,k,side,shift){
    const most=span(s,k)/2;
    for(let d=most;d>-most;d-=.5){
      const p=k?[shift,side*d]:[side*d,shift],r=Math.hypot(...p);
      if(r<.5||r<=distance(s,p[0]/r,p[1]/r))return d;
    }
    return most;
  }
  const abs=Math.abs,min=Math.min,max=Math.max;
  for(const [i,e] of edges.entries()){
    const a=byId.get(e.from),b=byId.get(e.to);
    if(!a||!b||e.route==='direct'||['focus','zoom'].includes(a.type)||['focus','zoom'].includes(b.type))continue;
    const gaps=[0,1].map(k=>abs(along(a,k)-along(b,k))-(span(a,k)+span(b,k))/2);
    let axis=e.route==='horizontal'?0:e.route==='vertical'?1:+(gaps[1]>gaps[0]);
    if(gaps[axis]<12&&gaps[1-axis]>gaps[axis])axis=1-axis;
    if(gaps[axis]<7)continue;
    const sign=along(a,axis)<along(b,axis)?1:-1;
    const job={i,e,a,b,axis,sign,gap:gaps[axis]};
    for(const [j,s] of [a,b].entries()){
      const side=j?-sign:sign, key=[s.id,axis,side].join(':');
      if(!ports.has(key))ports.set(key,[]);
      ports.get(key).push({s,side,j,job,target:along(j?a:b,1-axis)});
    }
    jobs.push(job);
  }
  // Every wire has an independent port. Preserve author order on ties,
  // even for arrows that run in opposite directions between a pair.
  for(const list of ports.values()){
    list.sort((a,b)=>a.target-b.target||a.job.i-b.job.i);
    list.forEach(({s,side,j,job},i)=>{
      const k=job.axis,half=span(s,1-k)/2;
      const space=min(k?84:42,max(0,(s.rotate?half:2*half)-30)/max(1,list.length-1));
      const shift=(i-(list.length-1)/2)*space;
      let d=span(s,k)/2;
      if(s.rotate)d=edgeOf(s,k,side,shift);
      else if(['circle','ellipse','ring','pin'].includes(s.type))d*=Math.sqrt(max(0,1-(shift/half)**2));
      else if(s.type==='diamond')d*=1-abs(shift/half);
      else if(s.type==='cylinder'&&k)d-=s.h*.16*(1-Math.sqrt(max(0,1-(shift/half)**2)));
      job[j]=[along(s,k)+side*(d+3.5),along(s,1-k)+shift];
    });
  }
  for(const j of jobs)j.crossed=jobs.some(o=>o!==j&&o.axis===j.axis&&j.sign===o.sign&&
    Math.abs(j[0][0]-o[0][0])<2&&Math.abs(j[1][0]-o[1][0])<2&&
    (j[0][1]-o[0][1])*(j[1][1]-o[1][1])<0);
  // Segment against an axis-aligned obstacle. Also used for diagonal runs.
  function hit([x,y],[u,v],r){
    let lo=0,hi=1;
    if(max(x,u)<r[0]||min(x,u)>r[2]||max(y,v)<r[1]||min(y,v)>r[3])return false;
    if(u!==x){const a=(r[0]-x)/(u-x),b=(r[2]-x)/(u-x);lo=max(lo,min(a,b));hi=min(hi,max(a,b))}
    if(v!==y){const a=(r[1]-y)/(v-y),b=(r[3]-y)/(v-y);lo=max(lo,min(a,b));hi=min(hi,max(a,b))}
    return hi>=lo;
  }
  const overlap=(a,b)=>a[0]<b[2]&&b[0]<a[2]&&a[1]<b[3]&&b[1]<a[3];
  const lines=[],labels=[];
  function cost(p,q){
    let penalty=0;
    const dx=q[0]-p[0],dy=q[1]-p[1];
    for(const [a,b] of lines){
      const ux=b[0]-a[0],uy=b[1]-a[1],det=dx*uy-dy*ux;
      const x=a[0]-p[0],y=a[1]-p[1];
      if(abs(det)<.001){
        if(abs(x*dy-y*dx)<5*Math.hypot(dx,dy)){
          const k=abs(dx)>abs(dy)?0:1;
          if(min(max(p[k],q[k]),max(a[k],b[k]))-max(min(p[k],q[k]),min(a[k],b[k]))>2)penalty+=4600;
        }
      }else{
        const s=(x*uy-y*ux)/det,t=(x*dy-y*dx)/det;
        if(s>=0&&s<=1&&t>=0&&t<=1)penalty+=s<.02||s>.98||t<.02||t>.98?120:40;
      }
    }
    // Avoid tracing a boundary as if it were part of the connector.
    // A perpendicular crossing into or out of an endpoint zone is fine.
    if(frames.length&&(abs(dx)<.01||abs(dy)<.01)){
      const k=abs(dx)<.01?0:1, other=1-k;
      for(const z of frames){
        const u=along(z,k),r=span(z,k)/2;
        if(abs(abs(p[k]-u)-r)>6)continue;
        const v=along(z,other),s=span(z,other)/2;
        if(min(max(p[other],q[other]),v+s)-max(min(p[other],q[other]),v-s)>5)penalty+=4800;
      }
    }
    for(const l of labels)if(hit(p,q,l))penalty+=6000;
    return penalty;
  }
  const unique=arr=>arr.filter(([x,y],j)=>!j||abs(x-arr[j-1][0])+abs(y-arr[j-1][1])>.001);
  function record(pts){for(let i=1;i<pts.length;i++)lines.push([pts[i-1],pts[i]])}
  const families=new Map();
  for(const e of edges)if(e.bundle){
    if(!families.has(e.bundle))families.set(e.bundle,[]);
    families.get(e.bundle).push(e);
  }
  for(const [id,group] of families){
    const branches=jobs.filter(j=>j.e.bundle===id);
    if(branches.length!==group.length||branches.length<2)continue;
    const first=branches[0],k=first.axis,s=first.sign;
    if(branches.some(j=>j.axis!==k||j.sign!==s))continue;
    const root=branches.every(j=>j.a===first.a)?0:1;
    const common=root?first.b:first.a;
    const dir=root?-s:s;
    const swap=([u,v])=>k?[v,u]:[u,v];
    const central=branches.slice().sort((p,q)=>p[root][1]-q[root][1])[Math.floor((branches.length-1)/2)];
    const port=central[root].slice();
    if(common.type==='box')port[1]=branches.reduce((v,j)=>v+j[root][1],0)/branches.length;
    let begin=port[0]*dir,finish=min(...branches.map(j=>j[1-root][0]*dir));
    // Prefer a spine in the gap between groups over one on a border.
    let low=begin,high=finish;
    for(const z of frames){
      const ends=branches.map(j=>root?j.a:j.b);
      const here=common.zones?.includes(z.frameFor);
      if(here&&!ends.some(n=>n.zones?.includes(z.frameFor)))low=max(low,along(z,k)*dir+span(z,k)/2);
      if(!here&&ends.some(n=>n.zones?.includes(z.frameFor)))high=min(high,along(z,k)*dir-span(z,k)/2);
    }
    if(high-low<32){low=begin;high=finish}
    let best=null;
    for(const t of [.5,.36,.64,.24,.76]){
      const rail=(low+t*(high-low))*dir;
      const paths=[];
      let penalty=abs(t-.5)*100;
      for(const j of branches){
        const dest=j[1-root];
        const pts=unique([port,[rail,port[1]],[rail,dest[1]],dest].map(swap));
        if(root)pts.reverse();
        const other=barriers(j.a,j.b).filter(o=>o!==boxes.get(j.a)&&o!==boxes.get(j.b));
        for(let i=1;i<pts.length;i++){
          if(other.some(o=>hit(pts[i-1],pts[i],o)))penalty+=1e6;
          penalty+=cost(pts[i-1],pts[i]);
        }
        paths.push(pts);
      }
      if(!best||penalty<best.penalty)best={penalty,paths,rail};
    }
    if(best.penalty>=4500)continue;
    const cross=branches.map(j=>j[1-root][1]).concat(port[1]);
    for(const [i,j] of branches.entries()){
      j.e.joined=true;
      j.e.points=best.paths[i];record(j.e.points);
      const t=j[1-root][1];
      j.e.junctions=[t,port[1]].filter(u=>u>min(...cross)&&u<max(...cross)).map(u=>swap([best.rail,u]));
    }
  }
  // Give short connections the first choice of channels. Long skip-links
  // can take an outer lane if an intervening layer blocks the direct path.
  jobs.sort((p,q)=>p.gap-q.gap||p.i-q.i);
  for(const job of jobs){
    const {a,b,e,axis:k,sign}=job;
    if(e.joined)continue;
    const wall=barriers(a,b);
    const shared=(a.zones||[]).filter(id=>b.zones?.includes(id)).map(id=>boxes.get(indexFrame.get(id)));
    const orth=e.route==='ortho';
    const [u,v]=job[0],[x,y]=job[1],dist=abs(x-u);
    const lead=min(20,dist*.21),p=u+lead*sign,q=x-lead*sign;
    const swap=([a,b])=>k?[b,a]:[a,b];
    const clean=arr=>arr.filter(([x,y],j)=>!j||abs(x-arr[j-1][0])+abs(y-arr[j-1][1])>.001);
    const candidates=[];
    const add=(penalty,...stops)=>candidates.push({penalty,pts:clean([job[0],...stops,job[1]]).map(swap)});
    const horizontal=abs(v-y)<.01;
    if(horizontal)add(0);
    else{
      if(!orth)add(e.text||job.crossed?0:12,[p,v],[q,y]);
      for(const t of [.50,.32,.68,.21,.79]){
        const bend=u+(x-u)*t;
        add((e.text||job.crossed?25:0)+abs(.5-t)*20,[bend,v],[bend,y]);
      }
    }
    const other=wall.filter(o=>o!==boxes.get(a)&&o!==boxes.get(b));
    const rows=e.text?e.text.split('\n'):[];
    const w=max(0,...rows.map(r=>measure(r,15)))+15,h=rows.length*21+3;
    let best;
    function assess({pts,penalty}){
      let collisions=0;
      const segs=[];
      for(let j=1;j<pts.length;j++){
        const A=pts[j-1],B=pts[j];
        const d=Math.hypot(B[0]-A[0],B[1]-A[1]);
        segs.push([A,B,d]);
        penalty+=cost(A,B)+d*.017;
        for(const o of other)if(hit(A,B,o))collisions++;
      }
      penalty+=collisions*1e6;
      if(shared.some(r=>pts.some(([x,y])=>x<r[0]+9||x>r[2]-9||y<r[1]+9||y>r[3]-9)))penalty+=7000;
      if(best&&penalty>=best.penalty)return;
      let label=null,crowded=false;
      if(rows.length){
        let bestLabel=Infinity;
        for(const [A,B,d] of segs){
          const vertical=abs(B[0]-A[0])<.01;
          for(const t of [.5,.35,.65,.21,.79]){
            const cx=A[0]+(B[0]-A[0])*t,cy=A[1]+(B[1]-A[1])*t;
            for(const offset of vertical?[0,1,-1]:[0]){
              const x=cx+offset*(w/2+7),y=cy,r=rect(x,y,w,h,2);
              let value=abs(t-.5)*25+abs(offset)*6+(d*min(t,1-t)<(vertical?h:w)/2+6?65:0);
              if(wall.some(o=>overlap(r,o)))value+=50000;
              if(frames.some(f=>{
                const o=boxes.get(f);
                return overlap(r,o)&&!inside(r,[o[0]+10,o[1]+10,o[2]-10,o[3]-10]);
              }))value+=450;
              if(frames.length&&[...(a.zones||[]),...(b.zones||[])].some(id=>
                 !(a.zones?.includes(id)&&b.zones?.includes(id))&&inside(r,boxes.get(indexFrame.get(id)))))value+=40;
              if(labels.some(o=>overlap(r,o)))value+=50000;
              if(lines.some(([a,b])=>hit(a,b,r)))value+=8000;
              if(value<bestLabel){bestLabel=value;label={x,y,w,h}}
            }
          }
        }
        crowded=bestLabel>=8000;
        penalty+=bestLabel;
      }
      if(!best||penalty<best.penalty)best={pts,penalty,label,collisions,crowded};
    }
    candidates.forEach(assess);
    if(best.penalty>=4500||(!horizontal&&best.penalty>90)){
      const bounds=other.filter(o=>o[k]<max(u,x)&&o[k+2]>min(u,x));
      const around=new Set();
      for(const o of bounds){around.add(o[1-k]-18);around.add(o[3-k]+18)}
      around.add(min(v,y)-45);around.add(max(v,y)+45);
      const lanes=Array.from(around).sort((a,b)=>abs(a-v)+abs(a-y)-abs(b-v)-abs(b-y));
      const shortlist=new Set([...lanes.slice(0,12),min(...lanes),max(...lanes)]);
      for(const z of shortlist){
        if(abs(v-z)<9||abs(y-z)<9)continue;
        const r=min(38,dist*.36);
        for(const run of [lead,r]){
          const g=u+run*sign,f=x-run*sign;
          add(44+run*.25,[g,v],[g,z],[f,z],[f,y]);
          assess(candidates.pop());
        }
      }
    }
    if(best.penalty>=4200){
      // Local elbows can fail around several offset obstacles. Search a
      // compressed visibility grid only when the cheap candidates failed.
      for(const escape of [min(17,dist*.31),min(8,dist*.32)]){
        const path=orthogonalPath(swap([u+escape*sign,v]),swap([x-escape*sign,y]),wall,lines,{startAxis:k,endAxis:k});
        if(!path)continue;
        const pts=unique([swap(job[0]),...path,swap(job[1])]);
        const simple=[];
        for(const z of pts){
          const l=simple.at(-1),f=simple.at(-2);
          if(f&&((f[0]===l[0]&&l[0]===z[0])||(f[1]===l[1]&&l[1]===z[1])))simple.pop();
          simple.push(z);
        }
        assess({pts:simple,penalty:simple.length*4});
        if(best.penalty<4200)break;
      }
    }
    e.points=best.pts;
    if(best.label){
      e.caption=best.label;
      const {x,y,w,h}=best.label;
      labels.push(rect(x,y,w,h,3));
    }
    if(best.collisions)e.obstructed=true;
    if(best.crowded)e.crowded=true;
    record(best.pts);
  }
}
function wireSVG(e,include){
  const col=colors(e.color)[1],width=e.stroke||2.25,pts=e.points.map(p=>p.slice());
  const pos=p=>p.map(round).join(',');
  for(const [x,y] of pts)include(x,y,width+10,width+10);
  function head(i,j){
    const [x,y]=pts[i],[a,b]=pts[j],d=Math.hypot(a-x,b-y);
    if(!d)return '';
    const h=Math.min(10,d*.76,Math.max(4,Math.hypot(...pts[0].map((v,k)=>v-pts.at(-1)[k]))*.38));
    const dx=(a-x)/d*h,dy=(b-y)/d*h;
    pts[i]=[x+dx*.75,y+dy*.75];
    return '<polygon fill="'+col+'" points="'+[[x,y],[x+dx-dy*.49,y+dy+dx*.49],[x+dx+dy*.49,y+dy-dx*.49]].map(pos).join(' ')+'"/>';
  }
  let heads=e.kind==='<->'?head(0,1):'';
  if(e.kind!=='--')heads+=head(pts.length-1,pts.length-2);
  const d='M'+pts.map(pos).join(' L');
  const wire='<path d="'+d+'" fill="none" stroke-linejoin="round" ';
  let out=(e.joined?'':wire+'stroke="white" stroke-width="'+(width+4.5)+'"/>')+
    wire+'stroke="'+col+'" stroke-width="'+width+'"'+(e.dashed?' stroke-dasharray="6 5"':'')+'/>'+heads;
  if(e.junctions)for(const [x,y] of e.junctions)
    out+='<circle cx="'+round(x)+'" cy="'+round(y)+'" r="'+Math.max(3.4,width*1.4)+'" fill="'+col+'"/>';
  if(e.caption){
    const {x,y,w,h}=e.caption;
    include(x,y,w,h);
    out+='<rect x="'+round(x-w/2)+'" y="'+round(y-h/2)+'" width="'+w+'" height="'+h+'" rx="6" fill="white"/>'+
      textAt(e.text,x,y,15,colors(e.color)[2],650);
  }
  return out;
}

  let serial=0;
  // With measure, return how far the drawing reaches instead of the drawing:
  // flush for pictures, which may touch the edge of a page, and ink for the rest.
  function render(source,assets={},authored=null,relations=[],measured=false) {
    const {shapes,edges,slide}=parse(source,assets,authored,relations), index=new Map();
    const ctx={index,assets,defs:[],pictures:new Map(),clip:new Map(),prefix:'od'+(++serial)+'_'};
    let l=Infinity,t=Infinity,r=-Infinity,b=-Infinity;
    function include(x,y,w,h){l=Math.min(l,x-w/2);r=Math.max(r,x+w/2);t=Math.min(t,y-h/2);b=Math.max(b,y+h/2);}
    if(!shapes.length&&!measured) include(0,0,160,76);
    let flush=null;
    for(const s of shapes) {
      index.set(s.id,s);
      if(measured&&s.type==='image'&&!s.border){
        const q=[s.x-s.w/2,s.y-s.h/2,s.x+s.w/2,s.y+s.h/2];
        flush=flush?q.map((v,i)=>Math[i<2?'min':'max'](v,flush[i])):q;continue;
      }
      const angle=(s.rotate||0)*Math.PI/180, ca=Math.abs(Math.cos(angle)),sa=Math.abs(Math.sin(angle));
      const ext=(s.stroke??3)+(s.shadow?12:0), rows=s.text.split('\n');
      const w=Math.max(s.w,(s.paragraph?.w??Math.max(...rows.map(v=>measure(v,s.fs))))+(s.highlight?s.fs*.45:0));
      const h=Math.max(s.h,s.paragraph?.h??s.fs*(s.text?rows.length:0)*1.35);
      include(s.x,s.y,w*ca+h*sa+ext,w*sa+h*ca+ext);
    }
    route(shapes,edges);
    const line=(e,i)=>'<g data-edge="'+i+'" data-from="'+esc(e.from)+'" data-to="'+esc(e.to)+'"'+(e.bundle?' data-bundle="'+esc(e.bundle)+'"':'')+'>'+
      (e.points?wireSVG(e,include):edgeSVG(e,index.get(e.from),index.get(e.to),include))+'</g>';
    // An annotation covers the wires. Its leader belongs directly below it, so
    // a note about an annotated picture keeps a visible line.
    const leaders=new Map();
    let lines='';
    edges.forEach((e,i)=>{
      const svg=line(e,i);
      if(index.get(e.from).mark)leaders.set(e.from,svg);else lines+=svg;
    });
    if(measured)return {flush,ink:l<=r?[l,t,r,b]:null};
    const width=slide?slide.w:Math.ceil(r-l)+50,height=slide?slide.h:Math.ceil(b-t)+50;
    const draw=list=>list.map(s=>s.frameFor?'<g data-zone="'+esc(s.frameFor)+'">'+shapeSVG(s,ctx)+'</g>':shapeSVG(s,ctx)).join('');
    const content=draw(shapes.filter(s=>!s.mark))+lines+shapes.filter(s=>s.mark).map(s=>(leaders.get(s.id)||'')+shapeSVG(s,ctx)).join('');
    const area=slide?[0,0,width,height]:[Math.floor(l)-25,Math.floor(t)-25,width,height];
    const frame='<rect width="'+width+'" height="'+height+'"/>';
    if(slide)ctx.defs.push('<clipPath id="'+ctx.prefix+'page">'+frame+'</clipPath>');
    return '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="'+area.join(' ')+
      '" width="'+width+'" height="'+height+'" role="img" aria-label="'+esc(shapes.map(s=>s.paragraph?.plain||s.text||s.id).join('、').slice(0,500))+
      '" font-family="system-ui, Yu Gothic, Hiragino Sans, Noto Sans CJK JP, sans-serif">'+
      '<defs>'+ctx.defs.join('')+'</defs>'+(slide?'<g clip-path="url(#'+ctx.prefix+'page)"><g fill="'+pigment(slide.bg)+'">'+frame+'</g>'+content+'</g>':content)+'</svg>';
  }
// The caller formats the line number. Keep user-supplied IDs and unknown
// diagnostics intact, including errors already written in English.
function englishMessage(msg) {
  const fixed = {
    '文字列を半角の " で閉じてください。': 'Close the string with a straight double quote (").',
    '図のソースを文字列で渡してください。': 'Pass the drawing source as a string.',
    '入力は10万文字までです。': 'The drawing source may contain up to 100,000 characters.',
    '要素数は500個までです。': 'Use at most 500 shapes and connections in total.',
    '図形名は文字か _ で始めてください。': 'Start the shape ID with a letter or underscore. Example: item: box size=[100,80].',
    '文字列のエスケープを確認してください。': 'Check the escape sequences inside the quoted string.',
    'ラベルは制御文字を除く500文字以内にしてください。': 'Use at most 500 characters per label and remove control characters.',
    '色名か #rrggbb で色を指定してください。': 'Use a named color or a six-digit hex value such as #84ABED.',
    'slide は先頭に1回だけ書いてください。': 'Declare slide once, before any shapes or connections.',
    'slide は縦横比または幅と高さ、背景色の順に指定します。': 'Choose a slide aspect ratio or specify both width and height, then set the background color.',
    '接続先は別の図形を選んでください。': 'Connect two different shapes.',
    'in を使うには先頭に slide が必要です。': 'Declare slide before using a layout slot such as in=left.',
    'in の後に title、subtitle、left、right、body、page、または 1/3 等を指定してください。': 'Choose a slot for in. Use title, subtitle, left, right, body, page, or a column such as in=1/3.',
    '列番号は総列数以下にしてください。': 'The column number cannot exceed the number of columns.',
    '画面上の割合を使うときは先頭に slide を書きます。': 'Declare slide before using percentage coordinates on the page.',
    'at には座標か図形名を指定します。例　at A.ne': 'Specify coordinates or a shape reference, such as at=[100,80] or at=photo.ne.',
    '割合の前には図形名だけを書きます。': 'Use a shape ID without a compass point for percentage positions. Example: ref=photo at=[25%,50%].',
    '辺の数は整数で指定してください。': 'Use a whole number for sides.',
    '頂点は 0〜100 の x,y で指定してください。': 'Set both x and y of each vertex to a value between 0 and 100.',
    '頂点は3〜128個です。': 'Specify between 3 and 128 vertices.',
    'align は left、center、right から選びます。': 'Use align=left, align=center, or align=right.',
    'points と sides は片方だけ指定できます。': 'Choose either points or sides for this polygon.',
    'zoom は from で写真上の枠を選んでください。': 'Set from to the ID of a frame on the image. Example: detail: zoom from=frame.',
    'focus には at で画像を指定します。': 'Set the image for this focus frame with ref=photo.',
    'contain と cover は両方使えません。': 'Choose either contain or cover for the image.',
    'focus は画像の上に置いてください。': 'A focus frame must reference an image. Example: ref=photo.',
    '割合サイズには基準の図形か slide が必要です。': 'Percentage sizes require a reference shape or a slide.',
    '拡大する枠を at で画像上に置いてください。': 'Place the frame to magnify on an image with ref=photo.',
    'サイズまたは位置を確認してください。': 'Check the position and use positive dimensions, such as size=[100,80].',
    '図形が見つかりません。': 'Shape not found.',
    '移動量が不正です。': 'Use finite numbers for both movement offsets.',
    '移動範囲を超えました。': 'The move exceeds the allowed range of -10,000 to 10,000.',
    '設定名が不正です。': 'Unknown property name.',
    '図形を選択してください。': 'Select a shape first.',
    '設定値が不正です。': 'Invalid property value.',
    'PNG、JPEG、WebPを選択してください。': 'Choose a PNG, JPEG, or WebP image.',
    '画像は25 MB以内にしてください。': 'Choose an image of 25 MB or less.',
    '画像データが大きすぎます。サイズを下げてください。': 'The image data is too large. Try a smaller image.',
    '画像を開けませんでした。': 'Could not open the image.',
    'ファイルの大きさをご確認ください。': 'Check the file size.',
    'この形式のファイルは開けません。': 'This file format is not supported.',
    '使えない画像データが含まれています。': 'The file contains invalid image data.',
    'PNGを作成できません。': 'Could not create a PNG image.',
    'PNGへの変換に失敗しました。': 'PNG conversion failed.'
  };
  if (Object.prototype.hasOwnProperty.call(fixed, msg)) return fixed[msg];
  let m;
  if ((m = /^(-?[\d.]+)〜(-?[\d.]+) の数値を指定してください。$/.exec(msg)))
    return 'Enter a number between ' + m[1] + ' and ' + m[2] + '.';
  if ((m = /^割合は ([\d.]+%) から (100%) で指定してください。$/.exec(msg)))
    return 'Enter a percentage between ' + m[1] + ' and ' + m[2] + '.';
  if ((m = /^線の指定「(.*)」を確認してください。$/u.exec(msg)))
    return 'Check the connection property "' + m[1] + '".';
  if ((m = /^図形「(.*)」は未対応です。図形一覧をご覧ください。$/u.exec(msg)))
    return 'Unknown shape type "' + m[1] + '". Choose a type from the shape list.';
  if ((m = /^図形名「(.*)」が重複しています。$/u.exec(msg)))
    return 'Shape ID "' + m[1] + '" is already in use. Choose a unique ID.';
  if ((m = /^「(.*)」の指定が重複しています。$/u.exec(msg))) {
    const prop = m[1] === '位置' ? 'position' : m[1] === '色' ? 'color' : m[1];
    return 'Set "' + prop + '" only once per shape.';
  }
  if ((m = /^指定「(.*)」を確認してください。文字列は " " で囲みます。$/u.exec(msg)))
    return 'Check "' + m[1] + '". Use key=value properties and enclose strings in double quotes.';
  if ((m = /^図形「(.*)」の位置指定が循環しています。$/u.exec(msg)))
    return 'The position of "' + m[1] + '" depends on itself. Break the circular reference.';
  if ((m = /^図形「(.*)」が見つかりません。$/u.exec(msg)))
    return 'No shape has the ID "' + m[1] + '".';
  if ((m = /^拡大する枠「(.*)」が見つかりません。$/u.exec(msg)))
    return 'Cannot magnify the frame "' + m[1] + '". Check the frame ID.';
  if ((m = /^画像を選択　(.*)$/u.exec(msg))) return 'Choose image: ' + m[1];
  if ((m = /^読み込みエラー　(.*)$/u.exec(msg))) return 'Could not open the file. ' + englishMessage(m[1]);
  return msg;
}
  // Orbfin source and portable JSON share one small, declarative model.
  const figureKinds='annotation comparison layout structure concept report slide'.split(' ');
  const predicates='labels compares partOf causes prevents requires shows movesTo changesTo represents pointsTo overlaps contains'.split(' ');
  const flags='solid outline flat bold dashed shadow round decorative mono rich mark'.split(' ');
  const colorsKeys='fill color border ink highlight'.split(' ');
  const numericKeys='gap stroke font sides rotate radius alpha tint dim wrap leading'.split(' ');
  const directions=Object.keys(dirs);
  const refKeys=['group','from','ref',...directions];
  const propertyOrder='src labels shows from in ref at left right above below gap offset size points sides fit radius align font wrap leading rich color fill ink border stroke highlight rotate alpha tint dim bold solid outline flat dashed shadow round group frameFor alt decorative mono mark'.split(' ');
  const targetKeys=['labels','shows'];
  const ID=/^[A-Za-z_][A-Za-z0-9_]*$/;
  const isPct=v=>typeof v==='string'&&/^(?:[0-9]+\.?[0-9]*|\.[0-9]+)%$/.test(v);
  const isID=v=>typeof v==='string'&&ID.test(v);
  const isObj=v=>v&&typeof v==='object'&&!Array.isArray(v);
  const isPair=(v,test)=>Array.isArray(v)&&v.length===2&&v.every(test);
  const isNum=Number.isFinite;
  const isStr=v=>typeof v==='string'&&v.length<=500&&!/[\u0000-\u0009\u000b-\u001f\ufffe\uffff]/.test(v);
  const quote=JSON.stringify;
  const repeated=(k,l)=>fail(l,'Duplicate field "'+k+'".');
  function allowed(o,keys,l) {
    if(!isObj(o))fail(l,'Expected an object.');
    for(const k of Object.keys(o))if(!keys.includes(k))fail(l,'Unknown field "'+k+'".');
  }
  // No eval or expression language. A string uses JSON escaping, arrays are
  // bounded to two dimensions, percentages keep their units.
  function readOrbfin(source){
    const doc={version:1,nodes:[],edges:[]}, marks=new Map(),lines=source.split(/\r\n?|\n/);
    const add=(bucket,o,line)=>{
      if(bucket==='slide'||bucket==='figure'){
        if(doc[bucket])repeated(bucket,line);
        if(doc.nodes.length||doc.edges.length)fail(line,'Place the header before the drawing.');
        doc[bucket]=o;
      }else (doc[bucket]??=[]).push(o);
      const mark={line,last:line,comments:[],bucket};marks.set(o,mark);return mark;
    };
    let prev=null;
    for(let i=0;i<lines.length;i++){
      const raw=lines[i],line=i+1;
      let p=0;
      const bad=m=>fail(line,m+' (column '+(p+1)+')');
      const space=()=>{while(p<raw.length&&/\s/.test(raw[p]))p++};
      const take=re=>{re.lastIndex=p;const m=re.exec(raw);if(m){p=re.lastIndex;return m[0]}return ''};
      const word=()=>{space();return take(/[A-Za-z_][A-Za-z0-9_]*/y)||bad('Expected an ASCII identifier. Put display text in double quotes.')};
      function string(){
        space();const s=take(/"(?:\\.|[^"\\])*"/y);
        if(!s)bad('Expected a double-quoted string.');
        try{return JSON.parse(s)}catch{bad('Invalid escape sequence.')}
      }
      function value(depth=0){
        space();
        if(raw[p]==='"')return string();
        if(raw[p]==='['){
          if(depth>1)bad('Expected a number or percentage.');
          p++;space();const a=[];
          if(raw[p]!==']'){
            for(;;){
              a.push(value(depth+1));space();
              if(raw[p]!==',')break;
              p++;
            }
          }
          if(raw[p++]!==']')bad('Expected ] or comma.');
          return a;
        }
        const t=take(/(?:(?!\/\/)[^ \t\r\n,\[\]"=])+/y);
        if(!t)bad('Missing value.');
        return numeric.test(t)?Number(t):t;
      }
      space();if(p===raw.length||raw.startsWith('//',p)){prev=null;continue}
      let obj,mark;
      if(p>0&&prev&&/^[A-Za-z_]\w*\s*=/.test(raw.slice(p))){
        obj=prev;mark=marks.get(obj);mark.last=line;
      }else{
        const name=word();space();
        if(raw[p]===':'){
          p++;obj={id:name,type:word()};space();
          if(raw[p]==='"')obj.text=string();
          mark=add('nodes',obj,line);
        } else if(arrows.some(a=>raw.startsWith(a,p))){
          const kind=take(/<->|--|->/y);obj={fromNode:name,kind,toNode:word()};space();
          if(raw[p]==='"')obj.text=string();
          mark=add('edges',obj,line);
        } else if(name==='slide'){
          obj={};const ratio=take(/[0-9]+:[0-9]+/y);
          if(ratio)obj.ratio=ratio;
          mark=add('slide',obj,line);
        } else if(name==='figure'){
          obj={kind:word(),summary:string()};mark=add('figure',obj,line);
        } else if(name==='group'){
          obj={id:word(),label:string()};mark=add('groups',obj,line);
        } else if(name==='rel'){
          obj={from:word(),kind:word(),to:word()};space();
          if(raw[p]==='"')obj.text=string();
          mark=add('relations',obj,line);
        } else bad('Expected "id: type" or "id -> id".');
      }
      space();
      while(p<raw.length&&!raw.startsWith('//',p)){
        const k=word();space();
        if(own(obj,k))repeated(k,line);
        if(targetKeys.includes(k)&&mark.bucket==='nodes'&&raw[p]!=='='){
          obj[k]=take(/[A-Za-z_]\w*(?:->[A-Za-z_]\w*)?(?:#[1-9]\d*)?(?![^\s\/])/y)||bad('Name the target of '+k+' by its id, or a connector as from->to.');
          space();continue;
        }
        if(!['nodes','edges','slide'].includes(mark.bucket)||['__proto__','constructor','prototype','text'].includes(k))
          bad('Unexpected property "'+k+'".');
        if(raw[p]==='='){
          p++;space();
          if((k==='alt'||k==='src'||k==='xLabel'||k==='yLabel')&&raw[p]!=='"')bad('Use double quotes for '+k+'.');
          const v=value();
          obj[k]=flags.includes(k)&&['true','false'].includes(v)?v==='true':v;
        }else if(flags.includes(k))obj[k]=true;
        else bad('Use '+k+'=value.');
        space();
      }
      if(raw.startsWith('//',p))mark.comments.push(raw.slice(p));
      prev=obj;
    }
    return {doc,marks,lines};
  }


  function checkModel(state){
    const {doc,marks}=state;
    const loc=o=>marks.get(o)?.line||1;
    const err=(o,msg)=>fail(loc(o),msg);
    allowed(doc,['version','figure','slide','nodes','edges','groups','relations'],1);
    if(doc.version!==1||!Array.isArray(doc.nodes))fail(1,'Expected Orbfin JSON with version 1 and a nodes array.');
    for(const k of ['groups','relations','edges'])if(own(doc,k)&&(!Array.isArray(doc[k])||doc[k].length>500))fail(1,'Expected '+k+' to be an array of at most 500 items.');
    const {slide,figure,groups=[],nodes,relations=[],edges=[]}=doc;
    if(nodes.length+edges.length>500)fail(1,'At most 500 nodes and edges combined.');
    const all=new Set(),gids=new Set(),byID=new Map(),refs=new Set(),lines=[],renderLines=[];
    function add(o,row){lines.push(row);renderLines.push(loc(o))}
    if(own(doc,'figure')){
      allowed(figure,['kind','summary'],loc(figure));
      if(!figureKinds.includes(figure.kind)||!isStr(figure.summary)||!figure.summary.trim())err(figure,'Use figure '+figureKinds.join(' | ')+' followed by a quoted summary.');
    }
    if(own(doc,'slide')){
      allowed(slide,['ratio','size','background','align'],loc(slide));
      if(own(slide,'align')&&!['left','center','right'].includes(slide.align))err(slide,'Use align=left, align=center or align=right for the place of the figure in the text.');
      if(own(slide,'ratio')&&!['16:9','1:1','9:16','4:3'].includes(slide.ratio))err(slide,'Unknown slide ratio.');
      if(own(slide,'size')&&(slide.ratio||!isPair(slide.size,isNum)))err(slide,'Choose a ratio or size=[width,height].');
      if(own(slide,'background')&&!(typeof slide.background==='string'&&color(slide.background)))err(slide,'Invalid slide background.');
      add(slide,'slide '+(slide.size?slide.size.join(' '):slide.ratio||'16:9')+' '+(slide.background||'white'));
    }
    function register(o){
      if(!isID(o.id))err(o,'Use an ASCII id starting with a letter or _.');
      if(all.has(o.id))err(o,'Duplicate id "'+o.id+'".');all.add(o.id);
    }
    for(const g of groups){
      allowed(g,['id','label'],loc(g));register(g);gids.add(g.id);
      if(!isStr(g.label)||!g.label.trim())err(g,'Give the group a quoted label.');
    }
    for(const n of nodes){
      allowed(n,['id','type','text',...propertyOrder],loc(n));register(n);byID.set(n.id,n);
      const bad=msg=>err(n,n.id+' — '+msg),has=k=>own(n,k);
      if(has('labels')||has('shows'))bad('Use labels with note, badge or frame, and shows with image.');
      if(!types.includes(n.type))bad('Unknown shape type "'+n.type+'".');
      if(n.type!=='text'&&['wrap','leading','rich'].some(has))bad('wrap, leading and rich are text options.');
      if(has('frameFor')&&(n.type!=='box'||n.frameFor!==n.group||!n.decorative||!gids.has(n.group)))bad('frameFor needs a decorative group rectangle.');
      if(has('group')&&!gids.has(n.group))bad('Undefined group "'+n.group+'".');
      for(const k of ['text','alt','src'])if(has(k)&&!isStr(n[k]))bad('Invalid '+k+' string.');
      const photoBox=n.type==='box'&&has('src')&&!n.frameFor;
      if(n.type==='image'?has('text'):!photoBox&&(has('src')||has('fit')))
        bad('Use src and fit on an image or a photo box. Only a box can also have a caption.');
      if(has('src')&&!n.src.trim())bad('Empty asset name.');
      if(has('from')!==(n.type==='zoom'))bad('Only zoom requires from=frame.');
      if(has('fit')&&!['cover','contain'].includes(n.fit))bad('Use fit=cover or fit=contain.');
      for(const k of flags)if(has(k)&&typeof n[k]!=='boolean')bad(k+' must be a boolean.');
      for(const k of numericKeys)if(has(k)&&!isNum(n[k]))bad(k+' must be numeric.');
      for(const k of colorsKeys)if(has(k)&&!(typeof n[k]==='string'&&color(n[k])))bad('Invalid '+k+' color.');
      for(const k of refKeys)if(has(k)&&!isID(n[k]))bad(k+' must be an id.');
      if(has('round')&&!['image','zoom','focus'].includes(n.type))bad('round is available for image, focus and zoom.');
      if(n.type==='focus'&&!(n.ref||typeof n.at==='string'))bad('A focus requires an image reference.');
      if(has('align')&&!['left','center','right'].includes(n.align))bad('Invalid text alignment.');
      if(has('in')&&!(typeof n.in==='string'&&/^(?:title|subtitle|body|left|right|page|[1-6]\/[1-6])$/.test(n.in)))bad('Invalid layout slot.');
      if(has('points')&&(!Array.isArray(n.points)||n.points.length>128||n.points.length<3||!n.points.every(a=>isPair(a,isNum))))bad('Expected points=[[x,y],[x,y],[x,y],...].');
      if(has('offset')&&!isPair(n.offset,isNum))bad('Use offset=[dx,dy].');
      const dir=directions.find(has);
      if(has('gap')&&!dir)bad('gap requires a relative direction.');
      if([...directions,'in'].filter(has).length+Number(has('at')||has('ref'))>1)bad('Use one position per node.');
      if(has('ref')&&has('at')&&!isPair(n.at,isPct))bad('Use ref=parent with at=[x%,y%].');
      if(has('at')&&!isPair(n.at,isNum)&&!isPair(n.at,isPct)&&!(typeof n.at==='string'&&/^[A-Za-z_]\w*(?:\.(?:n|s|e|w|ne|nw|se|sw|c))?$/.test(n.at)))bad('Use at=[x,y], at=[x%,y%] or at=id.ne.');
      const row=[n.type,n.id];
      if(has('text'))row.push(quote(n.text));
      else if(n.type==='image'&&has('src'))row.push(quote(n.src));
      if(has('ref'))row.push('at',n.ref,...(n.at||[]));
      else if(has('at'))row.push('at',...[n.at].flat());
      else if(dir)row.push(dir,n[dir],n.gap??'');
      else if(has('in'))row.push('in',n.in);
      if(has('from'))row.push('from',n.from);
      if(has('size')){
        const single=['pin','circle','star','burst','ring','line'].includes(n.type);
        let v=n.size;
        if(isNum(v)||isPct(v))v=single?[v]:[v,v];
        else if(!isPair(v,isNum)&&!(isPair(v,isPct)&&!single))bad('Expected a scalar size or a matching [width,height] pair.');
        row.push('size',...v);
      }
      if(has('offset'))row.push('offset',...n.offset);
      if(has('fit'))row.push(n.fit);
      if(has('points'))row.push('points',...n.points.map(a=>a.join(',')));
      if(has('color'))row.push(n.color);
      for(const k of ['align',...colorsKeys,...numericKeys])if(has(k)&&k!=='gap'&&k!=='color')row.push(k,n[k]);
      for(const k of flags)if(n[k]===true&&!['decorative','mark'].includes(k))row.push(k);
      add(n,row.join(' '));
    }
    for(const e of edges){
      allowed(e,['fromNode','toNode','kind','text','stroke','color','dashed','route','bundle'],loc(e));
      if(!isID(e.fromNode)||!isID(e.toNode)||!arrows.includes(e.kind))err(e,'Invalid connector.');
      const row=[e.fromNode,e.kind,e.toNode];
      if(own(e,'text')){if(!isStr(e.text))err(e,'Invalid edge label.');row.push(quote(e.text))}
      if(own(e,'color')){if(typeof e.color!=='string'||!color(e.color))err(e,'Invalid connector color.');row.push(e.color)}
      if(own(e,'stroke')){if(!isNum(e.stroke))err(e,'Expected a numeric stroke.');row.push('stroke',e.stroke)}
      if(own(e,'dashed')&&typeof e.dashed!=='boolean')err(e,'dashed must be a boolean.');
      if(own(e,'route')){
        if(!['direct','horizontal','vertical','auto','ortho'].includes(e.route))err(e,'Expected route=auto, horizontal, vertical, ortho or direct.');
        row.push('route',e.route);
      }
      if(own(e,'bundle')){
        if(!isID(e.bundle)||e.text||e.kind!=='->'||e.route==='direct')err(e,'Use bundle=name on unlabelled one-way arrows.');
        row.push('bundle',e.bundle);
      }
      if(e.dashed)row.push('dashed');add(e,row.join(' '));
    }
    const sets=new Map();
    for(const e of edges)if(e.bundle){
      if(!sets.has(e.bundle))sets.set(e.bundle,[]);
      sets.get(e.bundle).push(e);
    }
    for(const list of sets.values()){
      const e=list[0],a=new Set(list.map(t=>t.fromNode)),b=new Set(list.map(t=>t.toNode));
      if(list.length<2||!(a.size===1&&b.size===list.length||b.size===1&&a.size===list.length))
        err(e,'A bundle needs two or more distinct branches with one common source or target.');
      if(list.some(x=>(x.color??'gray')!==(e.color??'gray')||!!x.dashed!==!!e.dashed||(x.stroke??2.25)!==(e.stroke??2.25)))
        err(e,'Use matching color, dash and stroke in a bundle.');
    }
    for(const r of relations){
      allowed(r,['from','kind','to','text'],loc(r));
      if(!predicates.includes(r.kind))err(r,'Unknown relation. Use '+predicates.join(', ')+'.');
      if(!all.has(r.from)||!all.has(r.to)||r.from===r.to)err(r,'Relation endpoints must reference two different nodes or groups.');
      if(own(r,'text')&&!isStr(r.text))err(r,'Invalid relation text.');
      refs.add(r.from);refs.add(r.to);
    }
    for(const n of nodes)if(n.decorative&&refs.has(n.id))err(n,'A decorative node cannot be a semantic endpoint.');
    // Only composition is acyclic. A process or feedback loop may have cycles.
    const parents=new Map();
    const parent=(child,id)=>{if(!parents.has(child))parents.set(child,new Set());parents.get(child).add(id)};
    for(const n of nodes)if(n.group)parent(n.id,n.group);
    for(const r of relations){
      if(r.kind==='partOf')parent(r.from,r.to);
      if(r.kind==='contains')parent(r.to,r.from);
    }
    const inPath=new Set(),done=new Set();
    const visit=id=>{
      if(done.has(id))return;
      if(inPath.has(id))fail(loc(relations.find(r=>r.from===id||r.to===id)),'Circular containment at '+id+'.');
      inPath.add(id);for(const p of parents.get(id)||[])visit(p);inPath.delete(id);done.add(id);
    };
    for(const id of parents.keys())visit(id);
    Object.assign(state,{raw:lines.join('\n'),renderLines,byID});
    return state;
  }

  function compile(s,assets={},marks=new Map()){
    const state=checkModel({doc:s,marks});
    try{state.scene=parse(state.raw,assets,state.doc.nodes,state.doc.relations)}
    catch(e){if(e.line)fail(state.renderLines[e.line-1]||1,e.message.replace(/^Line \d+: /,''));throw e}
    for(const el of [...state.scene.shapes,...state.scene.edges])el.line=state.renderLines[el.line-1]||el.line;
    return state;
  }
  function renderDoc(s,a={}){

    const state=compile(s,a);
    const data=render(state.raw,a,state.doc.nodes,state.doc.relations);
    // The host reads this to place the figure in its text.
    const placed=state.doc.slide?.align?data.replace('<svg ','<svg data-align="'+state.doc.slide.align+'" '):data;
    if(!state.doc.figure)return placed;
    return placed.replace(/aria-label="[^"]*"/,()=> 'aria-label="'+esc(state.doc.figure.summary)+'"');
  }
  function extent(s,a={}){
    const state=compile(s,a);
    return render(state.raw,a,state.doc.nodes,state.doc.relations,true);
  }
  function literal(v){
    if(Array.isArray(v))return '['+v.map(literal).join(',')+']';
    return String(v);
  }
  function settings(o,keys){
    return keys.filter(k=>own(o,k)).map(k=>{
      const v=o[k];
      if(targetKeys.includes(k))return k+' '+v;
      return v===true?k:k+'='+(['src','alt','xLabel','yLabel'].includes(k)?quote(v):literal(v));
    });
  }
  function statement(o,kind){
    const text=own(o,'text')?' '+quote(o.text):'';
    if(kind==='figure')return 'figure '+o.kind+' '+quote(o.summary);
    if(kind==='groups')return 'group '+o.id+' '+quote(o.label);
    if(kind==='relations')return ['rel',o.from,o.kind,o.to].join(' ')+text;
    if(kind==='slide')return ['slide',...(o.ratio?[o.ratio]:[]),...settings(o,['size','background'])].join(' ');
    if(kind==='edges')return [[o.fromNode,o.kind,o.toNode].join(' ')+text,...settings(o,['color','stroke','dashed','route','bundle'])].join(' ');
    const first=o.id+': '+o.type+text,parts=settings(o,propertyOrder);
    const rows=[first];
    for(const p of parts){
      // A continued line starts with a property assignment, never a bare flag.
      if(p.includes('=') && (rows.at(-1).length+p.length>68 || p.startsWith('alt=')&&p.length>28))
        rows.push('  '+p);
      else rows[rows.length-1]+=' '+p;
    }
    return rows.join('\n');
  }
  function serialize(doc){
    const chunks=[];
    const header=[];
    if(doc.figure)header.push(statement(doc.figure,'figure'));
    if(doc.slide)header.push(statement(doc.slide,'slide'));
    if(header.length)chunks.push(header.join('\n'));
    for(const k of ['groups','nodes','edges','relations']){
      if(doc[k]?.length)chunks.push(doc[k].map(o=>statement(o,k)).join('\n'));
    }
    return chunks.join('\n\n');
  }
  function describe(src,a={}){

    const {doc,scene}=compile(src,a);
    const warnings=[],structure=[],nodes=[],unverified=[];
    if(!doc.figure)warnings.push('Figure purpose is unspecified.');
    const groups=(doc.groups||[]).map(g=>({...g,members:doc.nodes.filter(n=>n.group===g.id).map(n=>n.id)}));
    const named=new Set((doc.relations||[]).filter(r=>r.kind==='labels').map(r=>r.to));
    const endpoints=new Set([...(doc.edges||[]).flatMap(e=>[e.fromNode,e.toNode]),...scene.shapes.flatMap(n=>[n.ref,n.from])]);
    for(const [i,n] of doc.nodes.entries()){
      const q=scene.shapes[i];
      if(n.decorative&&!endpoints.has(n.id))continue;
      const v={id:n.id,type:n.type};
      for(const k of ['text','alt','group','decorative'])if(n[k])v[k]=n[k];
      if(q.paragraph){
        v.text=q.paragraph.plain;
        v.lines=q.paragraph.lines;
        for(const k of ['wrap','leading','rich'])if(own(n,k))v[k]=n[k];
      }
      if(n.type==='image'||q.attachment){
        v.asset=q.asset;v.fit=q.fit;
        if(q.attachment){
          const p=q.attachment;
          v.imageBounds=[p.x,p.y,Math.min(p.w,p.iw),Math.min(p.h,p.ih)].map(round);
        }
        unverified.push(n.id);
        if(!n.alt?.trim())warnings.push(n.id+': image content unknown. Supply alt text.');
        if(q.missing)warnings.push(n.id+': no image supplied to layout. Bounds use placeholder proportions.');
      }else if(['focus','box','ellipse','circle','polygon','pin'].includes(n.type)&&
         scene.shapes.some(p=>p.id===q.ref&&p.type==='image')&&!n.alt&&!n.text&&!named.has(n.id)&&!n.decorative)
        warnings.push(n.id+': the marked feature is unnamed.');
      v.bounds=[q.x,q.y,q.w,q.h].map(round);
      if(n.rotate)v.rotation=n.rotate;
      if(n.type==='polygon'&&n.points)v.points=n.points;
      if(n.sides)v.sides=n.sides;
      for(const k of ['highlight','border','fill','dashed','color'])if(n[k])v[k]=n[k];
      if(n.in)v.slot=n.in;
      if(n.type==='zoom')structure.push({from:n.id,kind:'magnifies',to:n.from});
      if(q.ref){
        const e={from:n.id,kind:q.dir||'anchoredTo',to:q.ref};
        if(q.fx!=null)e.at=n.at;
        if(q.anchor&&q.anchor!=='c')e.anchor=q.anchor;
        if(n.size)e.size=n.size;
        if(n.offset)e.offset=n.offset;
        structure.push(e);
      }
      nodes.push(v);
    }
    const present=new Set(nodes.map(n=>n.id));
    for(const g of groups)g.members=g.members.filter(id=>present.has(id));
    const edges=(doc.edges||[]).map(e=>({...e}));
    const relations=(doc.relations||[]).map(r=>({...r}));
    const marks=new Set(doc.nodes.filter(n=>n.mark).map(n=>n.id));
    if(edges.some(e=>!e.text&&!marks.has(e.fromNode)&&!marks.has(e.toNode)&&!structure.some(s=>s.kind==="magnifies"&&s.from===e.toNode&&s.to===e.fromNode)&&!relations.some(r=>r.from===e.fromNode&&r.to===e.toNode)))
      warnings.push('Unlabelled connectors have no declared semantic meaning.');
    return {figure:doc.figure||null,groups,relations,structure,nodes,edges,
      reading:'Figure, labels, alt text and relations are author statements. Structure records geometric references. Edges are drawn connectors only. No pixels were analyzed.',
      coordinates:'bounds=[centerX,centerY,width,height], origin top left on slides, +y down. Percentages refer to the parent image or shape.',
      slide:scene.slide,unverifiedImages:unverified,warnings};
  }


  return { route, reach:distance, readOrbfin, fail, compile, render:renderDoc, extent, statement, describe, serialize, settings,
    assetOK, predicates:Object.freeze(predicates), photoBoxSize, inkOn:fill=>contrast(pigment(fill)), types, propertyOrder, isStr, isID, isPair, color };
})();

// Position natural rectangles. The optional frame supplies a center, not a
// scale factor: text stays readable even when the host asks for a small box.
function polarPlan(n, sizes, frame=null) {
  const isHub = n.type==='radial', packed = n.type==='cluster';
  const error = s => { throw new Error(n.id+' — '+s); };
  if(!packed && !isHub && n.type!=='orbit')error('Unknown layout.');
  const count = sizes.length, minimum = packed ? 1 : isHub ? 3 : 2;
  if(count<minimum)error(isHub ? 'radial needs a hub followed by at least two items.' :
    packed ? 'cluster needs at least one item.' : 'orbit needs at least two items.');
  const gap = n.gap ?? (packed ? 14 : isHub ? 32 : 20);
  if(!Number.isFinite(gap) || gap<0)error('gap must be a nonnegative number.');
  if(sizes.some(s=>![s.w,s.h].every(v=>Number.isFinite(v)&&v>0)))error('Expected positive item dimensions.');
  const cx = frame?.x ?? 0, cy = frame?.y ?? 0;
  const avg = k => sizes.reduce((sum,s)=>sum+s[k],0)/count;
  const mw = avg('w'), mh = avg('h');
  let best, cost = Infinity;
  // Center the actual bounds rather than the mathematical hub. Odd numbers
  // of satellites and mixed label lengths need different margins per side.
  function consider(points,preferred,penalty,weight=1) {
    let l=Infinity,t=Infinity,r=-Infinity,b=-Infinity;
    points.forEach(({x,y},i)=>{
      const {w,h}=sizes[i];
      l=Math.min(l,x-w/2); r=Math.max(r,x+w/2);
      t=Math.min(t,y-h/2); b=Math.max(b,y+h/2);
    });
    const w=r-l,h=b-t;
    const score=weight*Math.sqrt(w*h)*Math.exp(penalty*Math.abs(Math.log(w/h/preferred)));
    if(score>=cost)return;
    cost=score;
    best={w,h,slots:points.map(({x,y},i)=>({
      x:cx+x-(l+r)/2,y:cy+y-(t+b)/2,w:sizes[i].w,h:sizes[i].h
    }))};
  }
  if(packed) {
    // Approximate a disk with horizontal rows sampled at their midpoints.
    // Adjacent equal-length rows are staggered to avoid a rectangular grid.
    const expected=Math.sqrt(count*(mw+gap)/(mh+gap)/1.48);
    const low=count<=20 ? 1 : Math.max(1,Math.floor(expected*.6));
    const high=Math.min(count, Math.max(low,Math.ceil(expected*1.5)+1));
    for(let rows=Math.min(low,count);rows<=high;rows++) {
      const chord=Array.from({length:rows},(_,i)=>Math.sqrt(1-((2*i+1)/rows-1)**2));
      const total=chord.reduce((a,b)=>a+b,0);
      const lengths=chord.map(v=>1+(count-rows)*v/total);
      const sizesByRow=lengths.map(Math.floor);
      const remainder=count-sizesByRow.reduce((a,b)=>a+b,0);
      lengths.map((v,i)=>({i,f:v-sizesByRow[i]}))
        .sort((a,b)=>b.f-a.f||a.i-b.i)
        .slice(0,remainder).forEach(({i})=>sizesByRow[i]++);
      // Score a symmetric honeycomb candidate too. With eight items,
      // for example, three, two and three keep both outer rows balanced.
      const variants=[sizesByRow];
      if(count%rows===Math.ceil(rows/2)&&rows%2===1&&rows>1)
        variants.push(Array.from({length:rows},(_,j)=>Math.floor(count/rows)+(j%2===0?1:0)));
      for(const sizesByRow of variants) {
        const positions=[];
        let y=0;
        sizesByRow.forEach((len,j)=>{
          const row=sizes.slice(positions.length,positions.length+len);
          const height=Math.max(...row.map(s=>s.h));
          const width=row.reduce((acc,s)=>acc+s.w,0)+(len-1)*gap;
          const stagger=len===sizesByRow[j-1]||len===sizesByRow[j+1];
          let x=-width/2+(stagger ? (j%2?1:-1)*Math.min((mw+gap)/4,height*.46) : 0);
          for(const item of row) {
            positions.push({x:x+item.w/2,y:y+height/2});
            x+=item.w+gap;
          }
          y+=height+gap;
        });
        const unequal=sizesByRow.reduce((sum,len,j)=>sum+Math.abs(len-sizesByRow[rows-1-j]),0);
        consider(positions,1.56,.43,1+.04*unequal/rows);
      }
    }
    return best;
  }

  const satellites=count-(isHub?1:0);
  const unit=sizes.map((s,i)=>{
    if(isHub&&i===0)return {x:0,y:0};
    const index=i-(isHub?1:0);
    if(satellites===2)return {x:index?1:-1,y:0};
    const theta=index*2*Math.PI/satellites - Math.PI/2;
    const snap=v=>Math.abs(v)<1e-10 ? 0 : v;
    return {x:snap(Math.cos(theta)),y:snap(Math.sin(theta))};
  });
  // For a chosen ellipse ratio, a single scale controls all positions.
  // Each pair contributes a lower bound on that scale. One separated axis
  // suffices. Testing several ratios avoids waste with long horizontal labels.
  const preferred=Math.max(.88,Math.min(2.1,Math.sqrt(mw/mh)*1.12));
  const ratios=count>128||satellites===2 ? [preferred] :
    [1,1.12,1.25,1.4,1.55,1.7,1.85,2,2.2,2.5,2.8,preferred];
  const ratioFor=(d,extent)=>d<1e-10 ? Infinity : extent/d;
  for(const aspect of ratios) {
    const p=unit.map(u=>({x:u.x*aspect,y:u.y}));
    let radius=0;
    for(let i=0;i<count;i++){
      for(let j=0;j<i;j++){
        const xgap=ratioFor(Math.abs(p[i].x-p[j].x),(sizes[i].w+sizes[j].w)/2+gap);
        const ygap=ratioFor(Math.abs(p[i].y-p[j].y),(sizes[i].h+sizes[j].h)/2+gap);
        radius=Math.max(radius,Math.min(xgap,ygap));
      }
    }
    if(isHub){
      // A spoke must also miss every unrelated label. Test separation along
      // X, Y or the normal of the spoke, using a small allowance for ink.
      const span=(u,v)=>Math.max(0,Math.min(0,u)-v,v-Math.max(0,u));
      for(let i=1;i<count;i++){
        const a=p[i];
        for(let j=1;j<count;j++){
          if(j===i)continue;
          const b=p[j], x=sizes[j].w/2+5, y=sizes[j].h/2+5;
          const outside=Math.min(ratioFor(span(a.x,b.x),x),ratioFor(span(a.y,b.y),y),
            ratioFor(Math.abs(a.x*b.y-a.y*b.x),Math.abs(a.y)*x+Math.abs(a.x)*y));
          radius=Math.max(radius,outside);
        }
      }
    }else if(satellites>2){
      // Preserve visible negative space at the middle of an orbit.
      for(let j=0;j<count;j++)radius=Math.max(radius,Math.min(
        ratioFor(Math.abs(p[j].x),sizes[j].w/2+mw*.28+gap/2),
        ratioFor(Math.abs(p[j].y),sizes[j].h/2+mh*.28+gap/2)));
    }
    radius+=.001;
    consider(p.map(v=>({x:v.x*radius,y:v.y*radius})),preferred,.32);
  }
  return best;
}

// Intrinsic sizing is independent of a DOM, device pixel ratio and available fonts.
// It deliberately leaves a little room for cross-platform text metrics.
const polarTypes=new Set(['radial','orbit','cluster']);
const squareTypes=new Set(['circle','ring','pin','star','burst','line']);
const locations=['at','in','ref','left','right','above','below'];
const positioned=n=>locations.some(k=>own(n,k));
const sum=a=>a.reduce((t,x)=>t+x,0);
const maxOf=(a,k)=>Math.max(0,...a.map(v=>v[k]));
const digit=x=>Math.round(x*10000)/10000;
function advance(c){
  if(/[\u0300-\u036f\ufe0e\ufe0f\u200d]/u.test(c))return 0;
  if(/[MW@%]/.test(c))return 1.04;
  if(/[A-Z]/.test(c))return .81;
  return c.charCodeAt(0)<128 ? .66 : 1.06;
}
function textInfo(text,fs,limit=Infinity){
  const lines=[];
  for(const line of String(text??'').split('\n')){
    let row='',width=0;
    for(const token of line.match(/[A-Za-z0-9_.-]+|./gu)||[]){
      const chars=Array.from(token);
      const units=sum(chars.map(advance))*fs;
      if(units<=limit){
        if(row && width+units>limit){lines.push(row.trimEnd());width=0;row=''}
        if(!row&&token===' '&&lines.length)continue;
        row+=token;width+=units;
      }else for(const ch of chars){
        const cw=advance(ch)*fs;
        if(row&&width+cw>limit){lines.push(row);width=0;row=''}
        row+=ch;width+=cw;
      }
    }
    lines.push(row);
  }
  const value=lines.join('\n');
  return {display:value.length<=500?value:String(text??''),w:Math.ceil(Math.max(...lines.map(t=>sum(Array.from(t).map(advance))))*fs),
    h:Math.ceil(lines.length*fs*1.35)};
}
function intrinsicLeaf(n,assets,excerpt){
  const fs=n.font??(n.type==='code'?16:18);
  const txt=n.type==='code'?excerpt(n):n.text;
  const limit=({code:Infinity,text:540,box:310})[n.type]??210;
  const paragraph=n.type==='text'&&(n.rich||n.wrap!==undefined||n.leading!==undefined);
  const m=paragraph?paragraphInfo(txt??'',fs,n):textInfo(txt,fs,limit);
  let tw=m.w+(n.highlight?fs*.46:0),th=m.h;
  let w=Math.max(128,tw+42),h=Math.max(60,th+28);
  switch(n.type){
    case 'box': if(n.src)({w,h}=Core.photoBoxSize(own(assets,n.src)?assets[n.src]:null,tw,txt?th:0)); break;
    case 'image':{
      const a=assets[n.src??n.id], [iw,ih]=Core.assetOK(a)?[a.w,a.h]:[600,400];
      const k=Math.min(500/iw,320/ih);
      w=Math.max(1,iw*k);h=Math.max(1,ih*k);break;
    }
    case 'zoom': w=h=184;break;
    case 'pin': w=h=Math.max(34,tw+13);break;
    case 'text':case 'code': w=tw+8;h=th+4;break;
    case 'circle':case 'ring': w=h=Math.max(92,Math.hypot(tw,th)+34);break;
    case 'star':case 'burst':w=h=Math.max(118,Math.hypot(tw,th)*2.35+22);break;
    case 'pentagon':case 'polygon':case 'octagon':case 'hexagon':
      w=h=Math.max(104,Math.hypot(tw,th)*((n.sides===3)?2.25:1.36)+30);break;
    case 'triangle':w=Math.max(136,tw*2.25+36);h=Math.max(108,th*2.8+24);break;
    case 'diamond':w=Math.max(140,tw*1.95+40);h=Math.max(102,th*2+48);break;
    case 'cylinder':h=Math.max(94,th*1.75+36);break;
    case 'ellipse':case 'cloud':w=Math.max(152,tw*1.4+44);h=Math.max(94,th*1.8+34);break;
    case 'trapezoid':case 'parallelogram':w=Math.max(148,tw*1.5+42);h=Math.max(72,th+34);break;
    case 'doubleArrow':case 'arrow':w=Math.max(168,tw*1.65+44);h=Math.max(88,th*2.5+28);break;
    case 'chevron':w=Math.max(148,tw+82);h=Math.max(68,th+34);break;
    case 'callout':h=Math.max(92,th*1.5+34);break;
    case 'cross':w=h=Math.max(110,tw+38,3.25*th+15);break;
    case 'heart':case 'flag':case 'lightning':case 'corner':w=Math.max(112,tw*1.8+46);h=Math.max(104,th*2+40);break;
  }
  if(pair(n.size))[w,h]=n.size;
  else if(Number.isFinite(n.size))w=h=n.size;
  if(n.type==='line'){w=n.size??160;h=Math.max(1,n.stroke??2)}
  const rot=Math.abs((n.rotate??0)*Math.PI/180),si=Math.abs(Math.sin(rot)),co=Math.abs(Math.cos(rot));
  const ext=Math.max(0,(n.stroke??2)-3)+(n.shadow?12:0);
  return {w:Math.ceil(w*co+h*si+ext),h:Math.ceil(w*si+h*co+ext),bodyW:w,bodyH:h,display:paragraph?txt:m.display};
}
// Balance wrap lines, keeping source order. A final, very short line is costly too.
function wrapPlan(items,limit,gap){
  const count=items.length,best=Array(count+1).fill(Infinity),next=[];
  best[count]=0;
  for(let a=count-1;a>=0;a--){
    let w=0;
    for(let b=a;b<count;b++){
      w+=items[b].w+(b===a?0:gap);
      if(b!==a&&w>limit)break;
      const cost=(limit-w)**2+best[b+1]+limit*limit*.04;
      if(cost<best[a]){best[a]=cost;next[a]=b+1}
    }
  }
  const slots=[];
  let top=0,maxW=0;
  for(let i=0;i<count;i=next[i]){
    const line=items.slice(i,next[i]),w=sum(line.map(s=>s.w))+(line.length-1)*gap,h=maxOf(line,'h');
    let left=-w/2;
    maxW=Math.max(w,maxW);
    for(const it of line){
      slots.push({x:left+it.w/2,y:top+h/2,w:it.w,h:it.h});
      left+=it.w+gap;
    }
    top+=h+gap;
  }
  const height=top-gap;
  for(const s of slots)s.y-=height/2;
  return {w:maxW,h:height,slots};
}
function layoutPlan(n,items,frame=null){
  const k=n.type, count=items.length, gap=n.gap??16;
  if(polarTypes.has(k))return polarPlan(n,items);
  if(k==='wrap')return wrapPlan(items,frame?.w??n.size?.[0]??Math.max(660,maxOf(items,'w')),gap);
  if(k==='overlay'){
    const w=frame?.w??maxOf(items,'w'),h=frame?.h??maxOf(items,'h');
    const slots=items.map((q,i)=>{
      const anchor=n.children[i].anchor??'c';
      if(!/^(c|n|s|e|w|ne|nw|se|sw)$/.test(anchor))throw Error(n.children[i].id+' — Unknown anchor.');
      const dx=anchor.includes('e')?1:anchor.includes('w')?-1:0,dy=anchor.includes('s')?1:anchor.includes('n')?-1:0;
      const x=dx*Math.max(0,(w-q.w)/2-gap),y=dy*Math.max(0,(h-q.h)/2-gap);
      return {x,y,w:q.w,h:q.h};
    });
    return {w,h,slots};
  }
  const cols=k==='grid'?n.cols??2:k==='stack'?1:count,rows=Math.ceil(count/cols);
  const equal=k==='grid'||n.equal===true;
  const maxW=maxOf(items,'w'),maxH=maxOf(items,'h');
  let widths=Array.from({length:cols},(_,i)=>equal||cols===1?maxW:items[i].w);
  let heights=Array.from({length:rows},(_,i)=>equal||rows===1?maxH:items[i].h);
  const fit=(natural,available,weights)=>{
    if(weights){
      const unit=available===undefined?Math.max(...natural.map((x,i)=>x/weights[i])):(available-gap*(weights.length-1))/sum(weights);
      return weights.map(v=>unit*v);
    }
    if(available===undefined)return natural;
    const spare=(available-sum(natural)-gap*(natural.length-1))/natural.length;
    return natural.map(d=>d+spare);
  };
  widths=fit(widths,frame?.w,k==='row'?n.weights:null);
  heights=fit(heights,frame?.h,k==='stack'?n.weights:null);
  const w=sum(widths)+gap*(cols-1),h=sum(heights)+gap*(rows-1);
  const slots=[];
  let y=-h/2;
  for(let row=0;row<rows;row++){
    let x=-w/2;
    for(let col=0;col<cols&&slots.length<count;col++){
      slots.push({x:x+widths[col]/2,y:y+heights[row]/2,w:widths[col],h:heights[row]});
      x+=widths[col]+gap;
    }
    y+=heights[row]+gap;
  }
  return {w,h,slots};
}

// One annotation vocabulary for Orbfin figures and for Mermaid diagrams.
// Both readers validate against this table and both renderers use the same
// geometry, so a line means the same thing in either kind of code block.
//   note1: note "Check this" labels judge offset=[120,-60] color=red
const annotationSpec={
  note:  {verb:'labels',text:true, keys:['at','offset','color']},
  badge: {verb:'labels',text:true, keys:['at','offset','color']},
  frame: {verb:'labels',text:false,keys:['at','size','color','dashed']},
  image: {verb:'shows', text:false,keys:['src','alt','at','offset','size','color']}
};
const annotationStyle={
  note:{font:15,limit:210,padX:12,padY:8}, badge:{font:15,size:30},
  frame:{pad:11,region:['30%','30%']}, image:{width:160,height:120}
};
const percentValue=v=>typeof v==='string'&&/^(?:\d+\.?\d*|\.\d+)%$/.test(v)&&parseFloat(v)<=100;
const pairOf=(v,test)=>Array.isArray(v)&&v.length===2&&v.every(test);

// Returns a message for the first problem, or an empty string. onImage says
// whether the target is a picture, the only place where a region has a size.
function annotationError(n,colorOK,onImage) {
  const spec=annotationSpec[n.type];
  if(spec.text?typeof n.text!=='string'||!n.text.trim():n.text!==undefined)
    return spec.text?n.type+' needs quoted text before '+spec.verb+'.':n.type+' does not take text. Add a note instead.';
  if(n.type==='image'&&(typeof n.src!=='string'||!n.src.trim()))return 'An image needs src="asset".';
  if(n.alt!==undefined&&typeof n.alt!=='string')return 'alt must be quoted text.';
  if(n.at!==undefined&&!pairOf(n.at,percentValue))return 'at is a point inside the target, such as at=[40%,50%].';
  if(n.offset!==undefined&&!pairOf(n.offset,Number.isFinite))return 'Use offset=[dx,dy].';
  if(n.color!==undefined&&!(typeof n.color==='string'&&colorOK(n.color)))return 'Unknown color.';
  if(n.dashed!==undefined&&typeof n.dashed!=='boolean')return 'dashed is a flag.';
  if(n.type==='frame'){
    if(!onImage&&(n.at!==undefined||n.size!==undefined))return 'A frame takes at and size only on an image. Elsewhere it surrounds its target.';
    if(n.size!==undefined&&(!pairOf(n.size,percentValue)||n.size.some(v=>parseFloat(v)<=0)))return 'Use size=[width%,height%] for a frame on an image.';
  }else if(n.size!==undefined&&(!pairOf(n.size,Number.isFinite)||n.size.some(v=>v<=0)))return 'Use size=[width,height].';
  return '';
}

// Wrap like the rest of the engine, but never start a line with a closing mark.
function annotationText(text,font,limit) {
  const rows=textInfo(text,font,limit).display.split('\n');
  for(let i=1;i<rows.length;i++){
    const m=rows[i].match(/^[、。，．,.!?！？」』）)\]ー]+/);
    if(m){rows[i-1]+=m[0];rows[i]=rows[i].slice(m[0].length)}
  }
  return textInfo(rows.filter((s,i)=>s||!i||text.includes('\n')).join('\n'),font);
}
const overlaps=(a,b,air=0)=>Math.abs(a.x-b.x)<(a.w+b.w)/2+air&&Math.abs(a.y-b.y)<(a.h+b.h)/2+air;
// The point that at=[x%,y%] selects. Without at, the center.
function annotationPoint(n,target) {
  if(n.at===undefined)return {x:target.x,y:target.y};
  const [u,v]=n.at.map(s=>parseFloat(s)/100);
  return {x:target.x+(u-.5)*target.w,y:target.y+(v-.5)*target.h};
}
// Pick free space near the target. Prefer above, then below, then the corners.
// An obstacle with a weight is a wire or a caption. It costs less to cover.
function annotationSpot(target,w,h,obstacles,area) {
  let best=null;
  const holds=(o,x,y)=>Math.abs(x-o.x)<=o.w/2&&Math.abs(y-o.y)<=o.h/2;
  const inWay=obstacles.filter(o=>!o.weight||o.weight>=500).filter(o=>!holds(o,target.x,target.y));
  // The leader should not run through other shapes or their text either.
  const crossed=q=>inWay.filter(o=>[.2,.3,.4,.5,.6,.7,.8].some(t=>holds(o,target.x+(q.x-target.x)*t,target.y+(q.y-target.y)*t))).length;
  const around=[[0,-1],[0,1],[1,-1],[-1,-1],[1,1],[-1,1],[1,0],[-1,0]].filter(([,v])=>!target.beside||!v);
  for(const gap of [34,70,120,190])
    for(const [u,v] of around){
      const q={x:target.x+u*(target.w/2+w/2+gap),y:target.y+v*(target.h/2+h/2+gap),w,h};
      const outside=area?(Math.abs(q.x-area.x)+w/2>area.w/2?260:0)+(Math.abs(q.y-area.y)+h/2>area.h/2?40:0):0;
      const cost=sum(obstacles.map(o=>overlaps(o,q,o.weight?2:8)?o.weight??900:0))+crossed(q)*300+gap*2+(u&&v?25:0)+outside;
      if(!best||cost<best.cost)best={cost,q};
    }
  return best.q;
}
// Place an annotation. obstacles exclude the target. asset is {w,h} or null.
// around is the shape that a small target sits in, such as a class around a
// member. Automatic placement keeps clear of it.
function annotationBox(n,target,obstacles=[],area=null,asset=null,around=target) {
  const p=annotationPoint(n,target),[dx,dy]=n.offset??[0,0];
  if(n.type==='frame'){
    if(target.image){
      const [w,h]=(n.size??annotationStyle.frame.region).map(v=>parseFloat(v)/100);
      return {x:p.x,y:p.y,w:w*target.w,h:h*target.h};
    }
    const pad=2*annotationStyle.frame.pad;
    return {x:target.x,y:target.y,w:target.w+pad,h:target.h+pad};
  }
  if(n.type==='badge'){
    const {font,size}=annotationStyle.badge,m=textInfo(n.text,font);
    const w=Math.max(size,m.w+16),h=Math.max(size,m.h+8);
    const corner=n.at===undefined&&n.offset===undefined;
    // On a caption, sit beside the text instead of covering its last letter.
    const beside=corner&&target.h<size*1.2&&target.w?w/2:0;
    return {x:p.x+(corner?target.w/2+beside:dx),y:p.y-(corner?target.h/2:-dy),w,h};
  }
  let w,h,display;
  if(n.type==='note'){
    const {font,limit,padX,padY}=annotationStyle.note,m=annotationText(n.text,font,limit);
    w=m.w+2*padX;h=m.h+2*padY;display=m.display;
  }else if(n.size)[w,h]=n.size;
  else{
    const {width,height}=annotationStyle.image,k=asset?Math.min(width/asset.w,height/asset.h):1;
    w=Math.round(asset?asset.w*k:width);h=Math.round(asset?asset.h*k:height);
  }
  const q=n.offset?{x:p.x+dx,y:p.y+dy}:annotationSpot(around,w,h,obstacles,area);
  return {x:q.x,y:q.y,w,h,...(display===undefined?{}:{display})};
}
// The end of a leader. A named point stays exact. Otherwise stop at the edge.
// reach(u,v) is the distance from the target center to its contour.
function annotationTip(n,target,box,reach) {
  const p=annotationPoint(n,target);
  if(n.at!==undefined||!target.w||!target.h)return p;
  const x=box.x-target.x,y=box.y-target.y,l=Math.hypot(x,y);
  if(!l)return p;
  // Leave air around a caption so that the dot does not cover its letters.
  const air=target.caption?12:0,u=x/l,v=y/l;
  const d=Math.min(reach?reach(u,v):1/Math.max(2*Math.abs(u)/(target.w+air),2*Math.abs(v)/(target.h+air)),l);
  return {x:target.x+u*d,y:target.y+v*d};
}
// A leader is needed only when the tip lies outside the annotation.
const annotationLeader=(box,tip)=>Math.abs(tip.x-box.x)>box.w/2+3||Math.abs(tip.y-box.y)>box.h/2+3;
// Visit an annotation after the one it refers to. loop reports a cycle.
function annotationOrder(list,loop) {
  const byId=new Map(list.map(n=>[n.id,n])),done=new Set(),open=new Set(),out=[];
  const visit=n=>{
    if(done.has(n))return;
    if(open.has(n)){loop(n);return}
    open.add(n);
    const parent=byId.get(n[annotationSpec[n.type].verb]);
    if(parent)visit(parent);
    open.delete(n);done.add(n);out.push(n);
  };
  list.forEach(visit);
  return out;
}

// Layer directed networks without altering the authored nodes or connectors.
// Use u along the flow and v across it. Only the final projection swaps axes.
function networkPlan(n,items,edges=[]) {
  const failPlan=msg=>{throw Error(n.id+' — '+msg)};
  const direction=n.direction??'right', down=direction==='down', gap=n.gap??36;
  if(!down&&direction!=='right')failPlan('direction must be right or down.');
  if(!Number.isFinite(gap)||gap<0)failPlan('Expected a nonnegative gap.');
  if(!items.length||items.length!==n.children.length)failPlan('Expected one measurement per network item.');
  const vertices=items.map(({w,h},i)=>{
    if(![w,h].every(v=>Number.isFinite(v)&&v>0))failPlan('Expected positive item dimensions.');
    if(n.children[i].children)failPlan('Use individual shapes inside a network.');
    return {i,len:down?h:w,span:down?w:h,incoming:0,out:new Set(),near:new Set(),rank:-1};
  });
  const byId=new Map(n.children.map((c,i)=>[c.id,vertices[i]]));
  // Repeated links need space for labels but must not distort graph ordering.
  const links=[];
  for(const e of edges){
    const a=byId.get(e?.fromNode), b=byId.get(e?.toNode);
    if(!a||!b||a===b)continue;
    if(!a.out.has(b)){a.out.add(b);b.incoming++}
    a.near.add(b);b.near.add(a);
    const rows=typeof e.text==='string'&&e.text ? e.text.split('\n') : [];
    const w=Math.max(0,...rows.map(t=>[...t].reduce((u,c)=>u+(c.charCodeAt(0)<128?10:16),0)));
    links.push({a,b,w,h:rows.length*22});
  }

  function component(nodes){
    const layers=[];
    // Kahn ordering, with a deterministic cycle break when no source remains.
    // Back links keep their direction and are left to the edge router.
    const pending=new Set(nodes);
    while(pending.size){
      let x;
      for(const v of pending){
        if(!x||v.incoming<x.incoming)x=v;
        if(x.incoming===0)break;
      }
      pending.delete(x);
      x.rank=1+Math.max(-1,...Array.from(x.near,v=>v.rank));
      (layers[x.rank]??=[]).push(x);
      for(const y of x.out)y.incoming--;
    }
    const pairs=[],members=new Set(nodes);
    for(const a of nodes)for(const b of a.near)if(a.rank<b.rank)pairs.push([a,b]);
    const widths=layers.map(row=>Math.max(...row.map(v=>v.len)));
    const spacing=layers.map(()=>Math.max(gap,down?90:96));
    const annotations=layers.map(()=>[]);
    for(const e of links)if(members.has(e.a)&&e.w){
      const j=Math.min(e.a.rank,e.b.rank);
      annotations[j].push(e);
    }
    annotations.forEach((list,j)=>{
      for(const e of list)spacing[j]=Math.max(spacing[j],
        down ? e.h+72 : e.w+(list.length>1?110:72));
    });

    // Sweep both ways; a later pass may trade one crossing for several others.
    // Preserve the best ordering found, with edge length as the tiebreaker.
    const setOrder=row=>row.forEach((v,i)=>v.order=(i+.5)/row.length);
    layers.forEach(setOrder);
    let best, least=Infinity;
    function save(){
      let score=0;
      for(let i=0;i<pairs.length;i++){
        const [a,b]=pairs[i];
        score+=Math.abs(a.order-b.order)/(pairs.length+1);
        for(let j=0;j<i;j++){
          const [c,d]=pairs[j];
          if(a.rank===c.rank&&b.rank===d.rank&&(a.order-c.order)*(b.order-d.order)<0)score++;
        }
      }
      if(score<least){least=score;best=layers.map(row=>row.slice())}
    }
    save();
    const reverse=layers.slice().reverse();
    for(let pass=0;pass<6&&least>0;pass++){
      const forward=pass%2===0;
      for(const row of forward?layers:reverse){
        for(const v of row){
          let sum=0,weight=0;
          for(const p of v.near)if(forward?p.rank<v.rank:p.rank>v.rank){
            const f=1/Math.abs(v.rank-p.rank);sum+=p.order*f;weight+=f;
          }
          v.key=weight?sum/weight:v.order;
        }
        row.sort((a,b)=>a.key-b.key);
        setOrder(row);
      }
      save();
    }

    // Give parallel chains shared tracks, including where the two ends use
    // unlike shapes. Only the clearance expands, never the drawn boxes.
    for(let i=0;i<best.length;){
      let j=i+1;
      while(j<best.length&&best[i].length===best[j].length&&
        best[j].every((v,k)=>v.near.has(best[j-1][k])))j++;
      if(j>i+1&&best[i].length>1){
        const group=best.slice(i,j);
        for(let k=0;k<best[i].length;k++){
          const lane=Math.max(...group.map(row=>row[k].span));
          for(const row of group)row[k].span=lane;
        }
      }
      i=j;
    }
    const occupied=best.map(row=>row.reduce((t,v)=>t+v.span+gap,-gap));
    const span=Math.max(...occupied);
    let length=0;
    best.forEach((row,j)=>{
      let edge=-span/2;
      for(const v of row){
        v.u=length+widths[j]/2;
        v.base=edge+v.span/2;
        v.v=v.base+(span-occupied[j])/2;
        edge+=v.span+gap;
      }
      length+=widths[j]+(j<best.length-1?spacing[j]:0);
    });
    // Align chains and branches. Increasing offsets from a packed row preserve
    // both order and clearance. Pool adjacent offsets that violate that rule.
    for(let pass=0;pass<20;pass++)for(let r=0;r<best.length;r++){
      const j=pass%2?best.length-1-r:r,row=best[j],slack=span-occupied[j];
      if(slack<=0)continue;
      const pools=[];
      for(const v of row){
        let shift=0,weight=0;
        for(const p of v.near){
          const f=1/Math.abs(v.rank-p.rank);
          shift+=f*(p.v-v.base);weight+=f;
        }
        const cur={shift,weight:weight||1,count:1};
        while(pools.length){
          const last=pools.at(-1);
          if(last.shift*cur.weight<=cur.shift*last.weight)break;
          pools.pop();
          cur.shift+=last.shift;cur.weight+=last.weight;cur.count+=last.count;
        }
        pools.push(cur);
      }
      let i=0;
      for(const block of pools){
        const shift=Math.max(0,Math.min(slack,block.shift/block.weight));
        for(let k=0;k<block.count;k++,i++)row[i].v=row[i].base+shift;
      }
    }
    return {nodes,length,span};
  }

  // Separate weak components. Pack many isolated pieces across several bands.
  const parts=[],seen=new Set();
  for(const v of vertices)if(!seen.has(v)){
    const group=[v];seen.add(v);
    for(const a of group)for(const b of a.near)if(!seen.has(b)){seen.add(b);group.push(b)}
    parts.push(component(group.sort((a,b)=>a.i-b.i)));
  }
  const sep=Math.max(gap,52),area=parts.reduce((s,p)=>s+(p.span+sep)*(p.length+sep),0);
  const target=Math.max(...parts.map(p=>p.length),Math.sqrt(area*(down ? 0.7 : 1.5))-sep);
  const bands=[];
  for(const p of parts){
    let band=bands.at(-1);
    if(!band||band.len+sep+p.length>target){
      band={parts:[],len:0,span:0};bands.push(band);
    }
    band.len+=(band.parts.length?sep:0)+p.length;
    band.span=Math.max(band.span,p.span);band.parts.push(p);
  }
  const length=Math.max(...bands.map(b=>b.len)),span=bands.reduce((s,b)=>s+b.span+sep,-sep);
  let top=-span/2;
  const slots=items.map(()=>null);
  for(const band of bands){
    let left=-band.len/2;
    for(const p of band.parts){
      for(const v of p.nodes){
        const u=v.u+left,t=top+band.span/2+v.v;
        const {w,h}=items[v.i];
        slots[v.i]={x:down?t:u,y:down?u:t,w,h};
      }
      left+=p.length+sep;
    }
    top+=band.span+sep;
  }
  return {w:down?span:length,h:down?length:span,slots};
}

// A registry belongs to an engine instance. Registration is atomic and additive.
// JSON recipes describe ordered groups. Only host code can supply compiler functions.
const layoutTypes=['row','stack','grid','network','zone','radial','orbit','wrap','cluster','overlay'];
const {fail,isStr,isPair,isID}=Core;
const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
const pair=a=>isPair(a,Number.isFinite);
const isObject=o=>o!==null && typeof o==='object'&&!Array.isArray(o);
const reserved=new Set(['table','tr','head','master','use',...layoutTypes,...Core.types,'code',...Object.keys(annotationSpec),'tier','cell','set','intersection','stage','layer','detail',
  'figure','slide','rel','group','constructor','prototype','__proto__',...Object.getOwnPropertyNames(Object.prototype)]);
const kit=Object.freeze({textInfo,maxOf,sum,assetOK:Core.assetOK,isStr:Core.isStr,inkOn:Core.inkOn});
function install(state,input){
  const error=message=>{throw new TypeError('Orbfin extension: '+message)};
  function keys(o,list){
    if(!isObject(o))error('expected an object');
    for(const k of Object.keys(o))if(!list.includes(k))error('unexpected field '+k);
  }
  keys(input,['api','name','version','concepts']);
  const {api,name,version,concepts}=input;
  if(api!==1)error('unsupported API. Expected api 1.');
  if(typeof name!=='string'||!/^[a-zA-Z][a-zA-Z0-9_-]{0,63}$/.test(name))error('invalid package name');
  if(typeof version!=='string'||!/^\d+\.\d+\.\d+(-[a-zA-Z0-9.-]+)?$/.test(version))error('expected version x.y.z');
  if(state.packages.some(p=>p.name===name))error('package already registered: '+name);
  if(!isObject(concepts)||!Object.keys(concepts).length||Object.keys(concepts).length>64)error('expected 1 to 64 concepts');
  const registry=new Map(state.registry), names=[];
  for(const [type,incoming] of Object.entries(concepts)){
    if(!isID(type)||type.length>64||type.includes('__')||reserved.has(type)||registry.has(type))error('reserved or duplicate concept '+type);
    if(!isObject(incoming))error(type+' needs a rule');
    const spec={...incoming};
    const compiler=own(spec,'measure')||own(spec,'compose');
    keys(spec,['min','max',...(compiler?['measure','compose','metadata','options']:['layout','relation','connect','cols','equal','alignRows','gap'])]);
    const min=spec.min??1,max=spec.max??500;
    if(![min,max].every(Number.isInteger)||min<1||min>max||max>500)error(type+' needs 1 <= min <= max <= 500');
    if(compiler){
      if(typeof spec.measure!=='function'||typeof spec.compose!=='function'||(own(spec,'metadata')&&typeof spec.metadata!=='function'))
        error(type+' requires host-provided functions');
      const opts=spec.options??[];
      if(!Array.isArray(opts)||opts.some(v=>!['xLabel','yLabel','gap','font','direction','cols'].includes(v)))error(type+' unsupported options');
      spec.options=Object.freeze(opts.slice());
    }else{
      if(!['row','stack','grid'].includes(spec.layout))error(type+' needs layout row, stack or grid');
      if(own(spec,'relation')&&!Core.predicates.includes(spec.relation))error('unknown relation '+spec.relation);
      if(own(spec,'connect')&&!['->','<->','--'].includes(spec.connect))error('invalid connector');
      if(own(spec,'cols')&&(spec.layout!=='grid'||!Number.isInteger(spec.cols)||spec.cols<1||spec.cols>500))error('cols requires a grid');
      if(own(spec,'gap')&&(!Number.isFinite(spec.gap)||spec.gap<0||spec.gap>10000))error('invalid gap');
      for(const key of ['equal','alignRows'])if(own(spec,key)&&(spec.layout!=='row'||typeof spec[key]!=='boolean'))error(key+' requires a row and a boolean');
    }
    registry.set(type,Object.freeze({...spec,name,version,min,max,compiler}));
    names.push(type);
  }
  const record=Object.freeze({name,version,api,concepts:Object.freeze(names)});
  return createEngine({registry,packages:Object.freeze([...state.packages,record])});
}

// A master belongs to a deck, not the per-page JSON format. Keep the author's
// declaration and page bodies separate from the independently renderable pages.
function readDeck(source, numbering={}) {
  if(typeof source!=='string')throw new TypeError('Pass an Orbfin string.');
  const text=source.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n');
  // The old grammar permits shapes named "master" or "use", including wires.
  const directive=/^\s*(master|use)\b(?!\s*(?::|=|--|->|<->))/;
  const divider=/^[ \t]*---[ \t]*$/;
  const comment=/^\s*(?:\/\/.*)?$/;
  const reserved=new Set(['page','pages','title','__proto__','constructor','prototype']);
  const entries=new Map();
  const lines=text.split('\n');
  const readString=(token,line)=>{
    try{return JSON.parse(token)}catch{fail(line,'Invalid quoted string in deck.')}
  };
  const skip=from=>{
    while(from<lines.length&&comment.test(lines[from]))from++;
    return from;
  };
  // Tokenize strings separately. Values are substituted once, then JSON-quoted
  // again. A quote, newline, comment or brace in a field cannot emit source.
  function template(raw,line,names){
    let mask='',at=0;
    const parts=[];
    for(const match of raw.matchAll(/"(?:\\.|[^"\\])*"|\/\/.*/g)){
      const literal=raw.slice(at,match.index),token=match[0];
      mask+=literal;
      if(token.startsWith('//')){parts.push(raw.slice(at));at=raw.length;break}
      mask+='X';
      const s=readString(token,line);
      const re=/\{\{([A-Za-z_]\w*)\}\}/g;
      if(s.replace(re,'').includes('{{'))fail(line,'Use {{field}} inside a quoted string.');
      if(s.includes('{{')){
        for(const m of s.matchAll(re))names.add(m[1]);
        parts.push(literal, values=>{
          let length=0;
          return JSON.stringify(s.replace(re,(_,k)=>{
            const value=values.get(k);
            length+=value.length;
            if(length>500)fail(line,'A substituted string exceeds 500 characters.');
            return value;
          }));
        });
      }else parts.push(literal,token);
      at=match.index+token.length;
    }
    const tail=raw.slice(at);
    mask+=tail;parts.push(tail);
    if(mask.includes('"'))fail(line,'Unclosed string in master.');
    return {mask:mask.trim(),line,render:values=>parts.map(p=>typeof p==='string'?p:p(values)).join('')};
  }
  let cursor=0;
  while(true){
    const first=skip(cursor), header=lines[first];
    if(!header||directive.exec(header)?.[1]!=='master')break;
    const name=/^\s*master\s+([A-Za-z_]\w*)\s*\{\s*(?:\/\/.*)?$/.exec(header)?.[1];
    if(!name)fail(first+1,'Expected master name { on its own line.');
    if(entries.has(name))fail(first+1,'Duplicate master "'+name+'".');
    if(entries.size>=64)fail(first+1,'At most 64 masters per deck.');
    const rows=[],names=new Set();
    let depth=1,content=false;
    cursor=first+1;
    while(cursor<lines.length){
      const raw=lines[cursor++];
      if(divider.test(raw))fail(cursor,'Close the master before the page separator.');
      const row=template(raw,cursor,names),s=row.mask;
      if(s==='}'){
        if(!--depth)break;
      }else if(/[{}]/.test(s)){
        if(!/^[^{}]+\{$/.test(s))fail(cursor,'Use one block per line. Put {{fields}} in quoted strings.');
        if(++depth>9)fail(cursor,'At most eight nested blocks inside a master.');
      }
      if(directive.test(s)||/^figure\s+\w/.test(s))fail(cursor,'Put master, figure and use declarations outside masters.');
      if(/^\w+\s*(?:->|<->|--)/.test(s))fail(cursor,'Place connectors on the page, outside the master.');
      if(s)content=true;
      rows.push(row);
    }
    if(depth)fail(first+1,'Missing } for master "'+name+'".');
    if(!content)fail(first+1,'Empty master "'+name+'".');
    entries.set(name,{rows,names});
  }
  // An optional separator after the definitions belongs to neither the
  // declaration nor page one. Retain any comments that precede it.
  const separator=cursor>0&&divider.test(lines[skip(cursor)]);
  if(separator)cursor=skip(cursor);
  const preamble=lines.slice(0,cursor).join('\n');
  if(preamble.length>500000)fail(1,'Master declarations exceed 500,000 characters.');
  if(separator)cursor++;
  const pages=[],starts=[];
  for(let i=cursor;i<=lines.length;i++){
    if(i!==lines.length&&!divider.test(lines[i]))continue;
    while(cursor<i&&!lines[cursor].trim())cursor++;
    starts.push(cursor+1);
    pages.push(lines.slice(cursor,i).join('\n').trim());
    cursor=i+1;
  }
  const {page=1,pages:count=pages.length}=numbering;
  if(!Number.isSafeInteger(page)||!Number.isSafeInteger(count)||page<1||page+pages.length-1>count)
    fail(1,'Expected a valid first page and total page count.');
  const pad=n=>String(n).padStart(2,'0');
  const bindings=[];
  let expanded=0;
  const resolved=pages.map((raw,index)=>{
    const rows=raw.split('\n'),base=starts[index];
    const binding={name:null,body:[],master:[],start:null,end:null,fields:{}};
    bindings.push(binding);
    if(!rows.some(s=>directive.test(s))){
      binding.body=rows.map((_,i)=>i+1);
      binding.master=rows.map(()=>null);
      return raw;
    }
    if(raw.length>500000)fail(base,'Page exceeds 500,000 characters.');
    const output=[];
    function append(row,body,master=null){
      output.push(row);binding.body.push(body);binding.master.push(master);
    }
    let title,content=false;
    for(let i=0;i<rows.length;i++){
      const row=rows[i],line=base+i;
      const kind=directive.exec(row)?.[1];
      if(kind==='master')fail(line,'Declare masters before the first page.');
      if(kind!=='use'){
        const figure=/^\s*figure\s+\w+\s*("(?:\\.|[^"\\])*")/.exec(row);
        if(figure){
          title=readString(figure[1],line);
          if(!isStr(title))fail(line,'Invalid figure title.');
        }
        else if(!comment.test(row)&&!/^\s*slide(?:\s|$)(?!\s*(?::|->|--|<->))/.test(row))content=true;
        append(row,i+1);
        continue;
      }
      if(binding.name)fail(line,'Use only one master per page.');
      if(content)fail(line,'Place use before all page content, after the figure header.');
      const header=/^\s*use\s+([A-Za-z_]\w*)/.exec(row);
      if(!header)fail(line,'Expected use followed by a master name.');
      const name=header[1],entry=entries.get(name);
      if(!entry)fail(line,'Unknown master "'+name+'".');
      binding.name=name;binding.start=i+1;
      const fields=new Map();
      function readFields(s,at,n){
        const assignment=/\s+([A-Za-z_]\w*)\s*=\s*("(?:\\.|[^"\\])*")/y;
        while(at<s.length){
          assignment.lastIndex=at;
          const match=assignment.exec(s);
          if(!match){
            if(comment.test(s.slice(at)))break;
            fail(n,'Expected field="value" after the master name.');
          }
          const key=match[1],value=readString(match[2],n);
          if(reserved.has(key)||fields.has(key))fail(n,'Reserved or duplicate field "'+key+'".');
          if(!isStr(value))fail(n,'Master fields must be strings of at most 500 characters.');
          fields.set(key,value);
          at=assignment.lastIndex;
        }
      }
      readFields(row,header[0].length,line);
      while(i+1<rows.length&&/^\s+[A-Za-z_]\w*\s*=/.test(rows[i+1])){
        i++;readFields(rows[i],0,base+i);
      }
      binding.end=i+1;binding.fields=Object.fromEntries(fields);
      fields.set('page',pad(page+index));fields.set('pages',pad(count));
      if(title!==undefined)fields.set('title',title);
      for(const key of entry.names)if(!fields.has(key))
        fail(line,'Master "'+name+'" needs '+(key==='title'?'a figure title':'field "'+key+'"')+'.');
      let length=raw.length;
      for(const item of entry.rows){
        const inherited=item.render(fields);
        length+=inherited.length+1;expanded+=inherited.length+1;
        if(length>500000||expanded>16000000)fail(line,'Expanded master exceeds the page or deck limit.');
        append(inherited,null,item.line);
      }
    }
    return output.join('\n');
  });
  return {preamble,pages,resolved,masters:[...entries.keys()],bindings};
}

// Authored tables retain rows and cells. The flat drawing is one projection,
// shared by the SVG writer, the canvas editor and the structure report.
const tableKeys=['at','widths','maxHeight','align','pad','font','leading','ink','headFont','headFill','headInk',
  'firstInk','fill','stripe','rule','rich'];
const tableRowKeys=['cells','fill','ink','bold'];
function layoutTable(n,bad){
  const checkKeys=(obj,keys)=>{
    for(const k of Object.keys(obj)){
      if(!keys.includes(k))bad(obj,'Unexpected '+obj.type+' property '+k+'.');
    }
  };
  const checkColors=(obj,keys)=>{
    for(const key of keys){
      if(own(obj,key)&&!(typeof obj[key]==='string'&&Core.color(obj[key])))bad(obj,'Invalid '+key+' color.');
    }
  };
  checkKeys(n,['id','type','text','children',...tableKeys]);
  checkColors(n,['ink','headFill','headInk','firstInk','fill','stripe','rule']);
  if(own(n,'text')&&(!isStr(n.text)||!n.text.trim()))bad(n,'Give the table a non-empty title or omit it.');
  if(!Array.isArray(n.children)||!n.children.length)bad(n,'Provide at least one table row.');
  const {at=[0,0],widths,align,pad=[12,10],font=18,headFont=font,leading=1.5,rich=false,
    ink='#172444',headInk=ink,headFill='#EEF0FB',rule='#D6DDEC'}=n;
  if(!pair(at)||![...at].every(x=>Math.abs(x)<=100000))bad(n,'Use a numeric table origin at=[left,top].');
  const padding=Number.isFinite(pad)?[pad,pad]:pad;
  if(!pair(padding)||![...padding].every(x=>x>=0))bad(n,'Use non-negative pad or pad=[horizontal,vertical].');
  const [px,py]=padding;
  if(!Array.isArray(widths)||!widths.length||widths.length>500||
     ![...widths].every(x=>Number.isFinite(x)&&x>=1&&x>2*px)||sum(widths)>100000)
    bad(n,'Use widths=[...] with one numeric width per column greater than the two side paddings.');
  if(own(n,'align')&&(!Array.isArray(align)||align.length!==widths.length||
     ![...align].every(v=>['left','center','right'].includes(v))))
    bad(n,'Use one left, center or right alignment per column.');
  if(![font,headFont].every(f=>Number.isFinite(f)&&f>=6&&f<=160))
    bad(n,'Use font and headFont from 6 to 160.');
  if(!Number.isFinite(leading)||leading<.8||leading>4)bad(n,'Use leading from 0.8 to 4.');
  if(typeof rich!=='boolean')bad(n,'rich must be boolean.');

  const w=sum(widths), [x,top]=at, nodes=[], rows=[];
  const rect=(id,y,h,fill)=>({id,type:'box',at:[digit(x+w/2),digit(y+h/2)],size:[w,h],
    radius:0,flat:true,fill,group:n.id,decorative:true});
  const limit=n.maxHeight, plan=[];
  if(own(n,'maxHeight')&&(!Number.isFinite(limit)||limit<=0||limit>100000))
    bad(n,'Use a positive maxHeight up to 100000.');
  let count=0,body=0;
  for(const [i,row] of n.children.entries()){
    const head=row.type==='head';
    if(!head&&row.type!=='tr')bad(row,'Use head or tr inside a table.');
    if(head&&i!==0)bad(row,'A single optional head must be the first row.');
    checkKeys(row,['id','type',...tableRowKeys]);
    checkColors(row,['ink','fill']);
    if(own(row,'bold')&&typeof row.bold!=='boolean')bad(row,'bold must be boolean.');
    if(!Array.isArray(row.cells)||row.cells.length!==widths.length||![...row.cells].every(isStr))
      bad(row,'Expected '+widths.length+' strings in cells, each at most 500 characters.');
    if(!head)body++;
    const fill=row.fill??(head?headFill:body%2===0?n.stripe??n.fill:n.fill);
    count+=widths.length+1+Number(!!fill);
    if(count>500)
      bad(row,'The table would exceed 500 shapes. Split it across multiple pages.');

    // The left and right edges of a row stay fixed when a cell wraps. Measure
    // and render with exactly the same rich text, inner width and line spacing.
    const fs=head?headFont:font;
    let left=x, height=fs*leading;
    const cells=[], textNodes=[];
    for(const [j,text] of row.cells.entries()){
      const first=!head&&j===0&&!!n.firstInk;
      const bold=row.bold??(head||first);
      const color=row.ink??(head?headInk:first?n.firstInk:ink);
      const a=align?.[j]??'left', width=widths[j], wrap=width-2*px;
      const anchor=a==='left'?left+px:a==='right'?left+width-px:left+width/2;
      let info;
      try{info=paragraphInfo(text,fs,{wrap,leading,rich,bold})}
      catch(e){bad(row,'Column '+(j+1)+': '+e.message)}
      if(info.w>wrap+1e-7)bad(row,'Column '+(j+1)+' is too narrow for a character. Increase its width or reduce pad.');
      height=Math.max(height,info.h);
      cells.push(info.plain);
      textNodes.push({id:row.id+'__c'+(j+1),type:'text',text,group:row.id,
        at:[digit(anchor),info.h/2],align:a,wrap,leading,font:fs,ink:color,
        ...(bold?{bold:true}:{}),...(rich?{rich:true}:{})});
      left+=width;
    }
    plan.push({row,cells,height,fill,textNodes});
  }
  // An optional height budget protects the fixed content below the table.
  // Shrink vertical padding symmetrically without reducing type or clipping.
  const inkHeight=sum(plan.map(p=>digit(p.height+1)));
  let inset=py,y=top;
  if(limit!==undefined&&inkHeight+2*py*plan.length>limit+1e-7){
    inset=Math.floor(((limit-inkHeight)/(2*plan.length)+1e-9)*10000)/10000;
    if(inset<Math.min(py,2))bad(n,'Table exceeds maxHeight. Increase it or split the rows across pages.');
  }
  for(const {row,cells,height,fill,textNodes} of plan){
    // A row owns its one-unit bottom rule, including the final row.
    const h=digit(height+2*inset+1);
    for(const t of textNodes)t.at[1]=digit(y+inset+t.at[1]);
    if(y+h>100000||x+w>100000)bad(row,'The table exceeds the coordinate limit.');
    if(fill)nodes.push(rect(row.id+'__fill',y,h,fill));
    nodes.push(...textNodes,rect(row.id+'__rule',y+h-1,1,rule));
    rows.push({id:row.id,type:row.type,cells,bounds:[digit(x+w/2),digit(y+h/2),w,h]});
    y=digit(y+h);
  }
  return {nodes,rows,w,h:digit(y-top)};
}

// Orbfin's public model is a tree. The flat model is a rendering target only.
function createEngine(state){
const {registry,packages}=state;
const blocks=new Set(['table',...layoutTypes, ...registry.keys()]);
const use=plugin=>install(state,plugin);
function pages(deck){return readDeck(deck).resolved}
const hasMaster=s=>typeof s==='string'&&/^[ \t]*master\s+[A-Za-z_]\w*\s*\{/m.test(s.replace(/^\uFEFF/,''));
function readTree(source) {
  if(hasMaster(source)){
    const list=pages(source);
    if(list.length!==1)fail(1,'Use pages() to render a deck one page at a time.');
    source=list[0];
  }
  if(typeof source!=='string'||/^\s*\{/.test(source)){
    const doc=typeof source==='string'?JSON.parse(source):source;
    if(!isObject(doc)||![1,2].includes(doc.version)||!Array.isArray(doc.nodes))fail(1,'Expected an Orbfin JSON document.');
    return {doc:{edges:[],...doc,version:2},marks:new Map()};
  }
  if(source.length>500000)fail(1,'Page exceeds 500,000 characters.');
  const braces=new Map();
  const clean=source.replace(/^\uFEFF/,'').split(/\r\n?|\n/).map((row,i)=>{
    const mask=row.replace(/"(?:\\.|[^"\\])*"|\/\/.*/g,m=>m[0]==='"'?'X'.repeat(m.length):' '.repeat(m.length));
    if(!/[{}]/.test(mask))return row;
    if(/^\s*}\s*$/.test(mask)){braces.set(i+1,'}');return ''}
    if(!/^[^{}]+\{\s*$/.test(mask))fail(i+1,'End a block header with { and close with } on its own line.');
    braces.set(i+1,'{'); const j=mask.indexOf('{');
    return row.slice(0,j)+' '+row.slice(j+1);
  });
  const {doc,marks}=Core.readOrbfin(clean.join('\n'));
  const events=new Map([...marks].map(([n,m])=>[m.line,n]));
  const stack=[];
  doc.nodes=[];doc.version=2;
  for(let line=1;line<=clean.length;line++){
    const b=braces.get(line),node=events.get(line);
    if(b==='}'){
      if(!stack.length)fail(line,'Unexpected }.');
      const top=stack.pop();marks.get(top).end=line;continue;
    }
    if(!node||marks.get(node).bucket!=='nodes'){
      if(b)fail(line,'Only a node can open a block.');
      if(node&&stack.length)fail(line,'Place headers, groups, relations and connectors outside blocks.');
      continue;
    }
    if(own(node,'children'))fail(line,'Use { } for children.');
    (stack.length?stack.at(-1).children:doc.nodes).push(node);
    if(b){
      if(marks.get(node).last!==line)fail(line,'Put block options before { on the same line.');
      if(stack.length>=8)fail(line,'At most eight nested blocks.');
      node.children=[]; stack.push(node);
    }
  }
  if(stack.length)fail(marks.get(stack.at(-1)).line,'Missing } for '+stack.at(-1).id+'.');
  return {doc,marks};
}
const blockOrder=['in','at','size','offset','layout','color','border','fill','dashed','cols','direction','gap','pad','weights','xLabel','yLabel','font'];
function nodeSource(n, indent='', width=88) {
  const isBlock=blocks.has(n.type);
  const first=indent+n.id+': '+n.type+(own(n,'text')?' '+JSON.stringify(n.text):'');
  const row=n.type==='tr'||n.type==='head';
  const keys=n.type==='table'?tableKeys:row?tableRowKeys.filter(k=>k!=='cells'):isBlock?blockOrder:['of','anchor','region',...Core.propertyOrder];
  const rows=[row?first+' cells='+JSON.stringify(n.cells):first];
  for(const p of Core.settings(n,keys)){
    if(!isBlock && !row && p.includes('=') && rows.at(-1).length+p.length+1>width)rows.push(indent+'  '+p);
    else rows[rows.length-1]+=' '+p;
  }
  if(!isBlock)return rows.join('\n');
  return rows.join('\n')+' {\n'+n.children.map(c=>nodeSource(c,indent+'  ',width)).join('\n')+'\n'+indent+'}';
}
function printTree(d) {
  const lines=[];
  for(const k of ['figure','slide'])if(d[k])lines.push(Core.statement(d[k],k));
  for(const k of ['groups','nodes','edges','relations']){
    if(d[k]?.length)lines.push(d[k].map(n=>k==='nodes'?nodeSource(n):Core.statement(n,k)).join('\n'));
  }
  return lines.join('\n');
}
function lower(source,assets={}) {
  const {doc,marks}=readTree(source);
  const registered=new Map(),outMarks=new Map(),hierarchy=[],projections=[];
  const loc=n=>marks.get(n)?.line??1;
  const bad=(n,msg)=>fail(loc(n),(n?.id?n.id+' — ':'')+msg);
  function allowed(n,keys){
    if(!isObject(n))bad(n,'Expected a record.');
    for(const k of Object.keys(n))if(!keys.includes(k))bad(n,'Unexpected property '+k+'.');
  }
  allowed(doc,['version','slide','figure','edges','relations','groups','nodes']);
  for(const k of ['edges','relations','groups','nodes'])if(own(doc,k)&&(!Array.isArray(doc[k])||doc[k].length>500))fail(1,'Expected up to 500 '+k+'.');
  const flat={...doc,version:1,nodes:[],edges:doc.edges.slice(),groups:[...(doc.groups||[])],relations:[...(doc.relations||[])]};
  for(const [item,m] of marks)outMarks.set(item,m);
  const isNote=n=>n.type!=='image'?own(annotationSpec,n.type):own(n,'shows')||own(n,'labels');
  function index(n,depth=0,parent=null) {
    if(!isObject(n)||!isID(n.id)||!isID(n.type))bad(n,'Use ASCII identifiers for id and type.');
    if(registered.has(n.id))bad(n,'Duplicate id.');
    if(registered.size>=500)bad(n,'At most 500 authored nodes.');
    if(n.type==='table'&&depth)bad(n,'Use table at the top level.');
    if((n.type==='tr'||n.type==='head')&&parent!=='table')bad(n,'Use head or tr inside a table.');
    registered.set(n.id,n);
    if(isNote(n)){
      if(depth)bad(n,'Place annotations outside blocks and name the target with '+annotationSpec[n.type].verb+'.');
      return;
    }
    if(blocks.has(n.type)){
      if(depth>=8)bad(n,'At most eight nested blocks.');
      if(!Array.isArray(n.children)||!n.children.length)bad(n,'Expected a non-empty block.');
      for(const child of n.children)index(child,depth+1,n.type);
    }else if(own(n,'children'))bad(n,'Unknown block '+n.type+'. Check the name or register its extension.');
  }
  doc.nodes.forEach(n=>index(n));
  const notes=doc.nodes.filter(isNote),drawn=doc.nodes.filter(n=>!isNote(n));
  const hasBlocks=[...registered.values()].some(n=>blocks.has(n.type));
  if(hasBlocks||notes.length)for(const n of registered.values())if(n.id.includes('__'))bad(n,'Double underscores are reserved for generated IDs.');
  function emit(t,key,origin){flat[key].push(t);outMarks.set(t,{line:loc(origin)})}
  function relation(from,kind,to,origin) {
    if(!flat.relations.some(r=>r&&r.from===from&&r.kind===kind&&r.to===to))emit({from,kind,to},'relations',origin);
  }
  const r=v=>Math.round(v*10000)/10000;
  const metrics=new Map(), roots=new Map(), autoItems=new Set();
  const checkError=(n,fn)=>{
    try{return fn()}catch(e){if(e.line)throw e;fail(loc(n),e.message)}
  };
  function excerpt(n){
    const target=registered.get(n.of);
    if(!target||target===n)bad(n,'of must name another node.');
    const text=nodeSource(target,'',38);
    if(text.length>500)bad(n,'Code excerpt exceeds 500 characters. Select a smaller subtree.');
    return text;
  }
  // Each connector gets its axis from the smallest common layout block.
  // Store defaults on the projection, never on the author's tree.
  const implicitNetwork=doc.edges.length>0&&!hasBlocks&&drawn.length>0&&
    drawn.every(n=>!positioned(n)&&!n.group&&!['focus','zoom'].includes(n.type));
  const rules=n=>registry.get(n?.type);
  const layoutOf=n=>n?.type==='zone'?(n.layout??'stack'):(rules(n)?.layout??n?.type);
  // Generate adjacency before placement. The author's tree remains unchanged.
  // An explicit wire for the same ordered pair takes precedence.
  for(const n of registered.values()){
    const rule=rules(n);
    if(!rule?.connect)continue;
    for(let i=1;i<n.children.length;i++){
      const a=n.children[i-1],b=n.children[i];
      if(blocks.has(a.type)||blocks.has(b.type))bad(n,'Automatic connectors need individual shapes.');
      if(!flat.edges.some(e=>e?.fromNode===a.id&&e?.toNode===b.id))
        emit({fromNode:a.id,kind:rule.connect,toNode:b.id},'edges',n);
    }
  }
  const endpoints=new Map(), channels=new Map(),portNeeds=new Map();
  function trace(n,parents){
    if(n.children)n.children.forEach(c=>trace(c,parents.concat(n)));
    else endpoints.set(n.id,parents);
  }
  drawn.forEach(n=>trace(n,[]));
  for(const [j,e] of flat.edges.entries()){
    if(!isObject(e))bad(e,'Expected a connector.');
    const a=endpoints.get(e.fromNode)||[],b=endpoints.get(e.toNode)||[];
    let i=0;
    while(i<a.length&&a[i]===b[i])i++;
    const n=a[i-1],mode=layoutOf(n);
    const axis=mode==='network'?(n.direction==='down'?'vertical':'horizontal'):
      mode==='row'||implicitNetwork?'horizontal':mode==='stack'?'vertical':'auto';
    if(!own(e,'route') && axis!=='auto'){
      const projected={...e,route:axis};
      flat.edges[j]=projected;outMarks.set(projected,{line:loc(e)});
    }
    if(e.route==='direct')continue;
    const label=typeof e.text==='string'?textInfo(e.text,15):{w:0,h:0};
    if(n&&['row','stack','grid'].includes(mode)&&!n.size&&!n.in&&n.gap===undefined){
      const g=axis==='vertical'?Math.max(62,label.h+56):Math.max(86,label.w+(label.w?115:0));
      channels.set(n,Math.max(channels.get(n)||0,g));
    }
    for(const id of [e.fromNode,e.toNode]){
      const q=portNeeds.get(id)||{w:0,h:0};
      if(axis==='vertical')q.w+=Math.max(label.w+24,25);
      else q.h+=Math.max(20,label.h+12);
      portNeeds.set(id,q);
    }
  }
  // A nested zone occupies one vertex of its enclosing network. Each wire
  // still refers to its exact leaf in the stored tree and in the SVG.
  function arrange(n,items,frame){
    const kind=layoutOf(n),rule=rules(n);
    const def={...n,type:kind,gap:n.gap??Math.max(channels.get(n)??0,rule?.gap??0),equal:rule?.equal,cols:n.cols??rule?.cols};
    if(n.gap===undefined&&!channels.has(n)&&rule?.gap===undefined)delete def.gap;
    if(kind==='network'){
      const projection=new Map();
      function attach(c,parent){
        if(c.children)c.children.forEach(ch=>attach(ch,parent));
        else projection.set(c.id,parent);
      }
      for(const c of n.children)attach(c,c.id);
      const edges=flat.edges.map(e=>({...e,fromNode:projection.get(e.fromNode),toNode:projection.get(e.toNode)}));
      def.children=n.children.map(c=>({id:c.id}));
      return networkPlan(def,items,edges);
    }
    if(n.type==='zone'&&def.gap===undefined)def.gap=22;
    return layoutPlan(def,items,frame);
  }
  function planZone(n,items) {
    const main=arrange(n,items),caption=textInfo(n.text,16,340);
    const pad=n.pad??23, title=caption.h+17;
    const w=Math.max(main.w,caption.w+12)+2*pad;
    return {w,h:main.h+title+2*pad,caption,title,pad,
      slots:main.slots.map(q=>({...q,y:q.y+title/2}))};
  }
  function validateBlock(n){
    const {children,type}=n;
    const opts=['id','type','text','children','at','in','size','offset','pad'];
    const rule=rules(n);
    if(rule&&(children.length<rule.min||children.length>rule.max))
      bad(n,type+' requires '+(rule.min===rule.max?rule.min:rule.min+' to '+rule.max)+' children.');
    if(rule?.compiler)opts.push(...rule.options);else opts.push('gap');
    if(type==='row'||type==='stack')opts.push('weights');
    if(type==='zone'){
      opts.push('color','layout','border','fill','dashed');
      if(!isStr(n.text)||!n.text.trim())bad(n,'Give the zone a quoted title.');
      if(!['row','stack','grid','network'].includes(layoutOf(n)))bad(n,'Choose layout=row, stack, grid or network.');
      if(n.layout===null||n.size||n.in)bad(n,'Use a natural zone inside a layout or slide.');
      if(n.pad!==undefined&&n.pad<10)bad(n,'Use at least 10 units of padding for a zone.');
      for(const k of ['color','border','fill'])if(own(n,k)&&!(typeof n[k]==='string'&&Core.color(n[k])))bad(n,'Invalid '+k+'.');
      if(own(n,'dashed')&&typeof n.dashed!=='boolean')bad(n,'dashed must be boolean.');
    }
    if(layoutOf(n)==='grid')opts.push('cols');
    if(layoutOf(n)==='network'){
      opts.push('direction');
      if(own(n,'direction')&&!['right','down'].includes(n.direction))bad(n,'Use direction=right or down.');
      if(n.size||n.in)bad(n,'A network uses intrinsic dimensions. Use a slide to fit it to a page.');
      if(children.some(c=>blocks.has(c.type)&&c.type!=='zone'))bad(n,'Use primitive children or zones inside a network.');
    }
    allowed(n,opts);
    for(const k of ['text','xLabel','yLabel'])if(own(n,k)&&(!isStr(n[k])||!n[k].trim()))bad(n,'Invalid '+k+'.');
    if(n.at!==undefined&&(!pair(n.at)||n.in!==undefined))bad(n,'Use either in or at=[x,y].');
    if(n.in!==undefined&&!doc.slide)bad(n,'in requires a slide.');
    if(n.size!==undefined&&(!pair(n.size)||n.size.some(v=>v<=0)))bad(n,'Use a positive size=[width,height].');
    if(n.offset!==undefined&&!pair(n.offset))bad(n,'Expected offset=[dx,dy].');
    if(!Number.isFinite(n.pad??0)||(n.pad??0)<0)bad(n,'Invalid pad.');
    if(!Number.isFinite(n.gap??0)||(n.gap??0)<0)bad(n,'Invalid gap.');
    if(layoutOf(n)==='grid'&&(!Number.isInteger(n.cols??2)||(n.cols??2)<1||n.cols>500))bad(n,'Expected cols from 1 to 500.');
    if(own(n,'weights')&&(!Array.isArray(n.weights)||n.weights.length!==children.length||n.weights.some(v=>!Number.isFinite(v)||v<=0)))bad(n,'Use one positive weight per child.');
    if(!rule?.compiler)for(const c of children){
      if(positioned(c)||own(c,'group'))bad(c,'A managed child inherits its position. Use offset to adjust.');
      if(own(c,'anchor')&&type!=='overlay')bad(c,'anchor is for overlay children.');
    }
  }
  function measure(n){
    if(metrics.has(n))return metrics.get(n);
    let m;
    if(n.type==='table'){
      const plan=layoutTable(n,bad);
      m={w:plan.w,h:plan.h,plan};
    }else if(!blocks.has(n.type)){
      if(n.text!==undefined&&!isStr(n.text))bad(n,'Invalid text string.');
      if(n.font!==undefined&&(!Number.isFinite(n.font)||n.font<6||n.font>160))bad(n,'Invalid font size.');
      m=checkError(n,()=>intrinsicLeaf(n,assets,excerpt));
      const need=portNeeds.get(n.id);
      if(need&&!n.size&&n.type==='box'&&!n.rotate){
        m.h=m.bodyH=Math.max(m.h,need.h+4);
        m.w=m.bodyW=Math.max(m.w,need.w+4);
      }
    }else{
      validateBlock(n);
      let plan;
      const rule=rules(n);
      if(rule?.compiler){
        plan=checkError(n,()=>rule.measure(n,assets,kit));
        if(!plan||![plan.w,plan.h].every(q=>Number.isFinite(q)&&q>0))bad(n,'Concept measurement needs positive dimensions.');
      }else{
        const items=n.children.map(measure);
        // In a comparison, align corresponding headings/rows across peer stacks.
        if(rule?.alignRows&&n.children.length===2&&n.children.every(c=>c.type==='stack'&&!c.size&&!c.weights)
            && n.children[0].children.length===n.children[1].children.length){
          const rows=n.children.map(c=>c.children.map(measure));
          const heights=rows[0].map((a,i)=>Math.max(a.h,rows[1][i].h));
          n.children.forEach((c,i)=>{
            const p=arrange(c,rows[i].map((r,j)=>({...r,h:heights[j]})));
            const m=items[i];
            m.plan=p;m.h=p.h+(c.pad??0)*2;m.alignRows=true;
          });
        }
        plan=checkError(n,()=>n.type==='zone'?planZone(n,items):arrange(n,items));
      }
      const pad=n.type==='zone'?0:(n.pad??0);
      m={w:n.size?.[0]??(plan.w+pad*2),h:n.size?.[1]??(plan.h+pad*2),plan};
      if(m.w<=pad*2||m.h<=pad*2)bad(n,'Empty inner frame.');
    }
    if(![m.w,m.h].every(Number.isFinite)||m.w<=0||m.h<=0)bad(n,'Invalid natural size.');
    metrics.set(n,m);return m;
  }
  function slideBox(n,area){
    const probe={id:'frame',type:'box',in:area};
    return Core.compile({version:1,slide:doc.slide,nodes:[probe]}, {}, new Map([[probe,{line:loc(n)}]])).scene.shapes[0];
  }
  // Unplaced roots form a document flow. Anchored marks are not separate rows.
  const free=drawn.filter(n=>!positioned(n)&&n.type!=='focus'&&n.type!=='table');
  let fitPage=null;
  if(free.length){
    const sizes=free.map(measure);
    // Consecutive, independent compare blocks act as rows of a common table.
    for(let i=0;i<free.length;){
      const compatible=q=>q?.type===free[i].type&&rules(q)?.alignRows&&!q.size&&q.gap===undefined&&!q.pad;
      if(!compatible(free[i])){i++;continue}
      let j=i+1;
      while(compatible(free[j]))j++;
      if(j-i>1){
        const w=maxOf(sizes.slice(i,j),'w');
        for(let k=i;k<j;k++){
          sizes[k].w=w;
          sizes[k].plan=arrange(free[k],free[k].children.map(measure),sizes[k]);
        }
      }
      i=j;
    }
    const compounds=free.some(n=>blocks.has(n.type));
    const cascade=implicitNetwork?networkPlan({id:'page',children:free},sizes,doc.edges):compounds?layoutPlan({type:'stack',gap:doc.edges.length?64:32},sizes):wrapPlan(sizes,Math.max(maxOf(sizes,'w'),760),40);
    let cx=0,cy=0;
    if(doc.slide){
      const page=slideBox(free[0],'page');
      const headline=doc.nodes.some(n=>['title','subtitle'].includes(n.in));
      const top=page.h*(headline ? .24 : .055);
      const room=page.h-top-page.h*.055;
      cx=page.w/2;cy=top+room/2;
      const k=Math.min(1,(page.w*.91)/cascade.w,room/cascade.h);
      if(k<1)fitPage={cx,cy,k};
    }else{
      const fixed=drawn.filter(n=>pair(n.at)||n.type==='table');
      if(fixed.length)cy=Math.max(...fixed.map(n=>n.type==='table'?(n.at?.[1]??0)+measure(n).h:n.at[1]+(n.offset?.[1]||0)+measure(n).h/2))+32+cascade.h/2;
    }
    free.forEach((n,i)=>{
      const p=cascade.slots[i],m=sizes[i];
      roots.set(n,{x:cx+p.x,y:cy+p.y,w:m.w,h:m.h});
    });
  }
  function prepareBlock(n,slot,parent){
    const m=measure(n);
    let base=slot;
    if(!base&&doc.slide&&!n.at)base=slideBox(n,n.in??'body');
    const [x,y]=n.at??[base?.x??0,base?.y??0], [dx,dy]=n.offset??[0,0];
    const [w,h]=n.size??[base?.w??m.w,base?.h??m.h], pad=n.type==='zone'?0:(n.pad??0);
    if(Math.min(w,h)<=pad*2)bad(n,'Invalid pad or empty inner frame.');
    const frame={x:x+dx,y:y+dy,w:w-2*pad,h:h-2*pad};
    emit({id:n.id,label:n.text??n.id},'groups',n);
    if(parent)relation(n.id,'partOf',parent,n);
    const {type,id,children}=n;
    const s={id,type,children:children.map(c=>c.id)};
    if(n.text)s.label=n.text;
    const rule=rules(n);
    if(rule){
      if(rule.metadata)Object.assign(s,checkError(n,()=>rule.metadata(n)));
      s.provider={name:rule.name,version:rule.version};
      if(rule.layout)s.layout=rule.layout;
      if(rule.relation)for(let j=1;j<children.length;j++)
        relation(children[j-1].id,rule.relation,children[j].id,n);
    }
    if(layoutOf(n)==='network')s.direction=n.direction??'right';
    if(type==='zone'){
      s.layout=layoutOf(n);
      s.members=children.map(c=>c.id);
    }
    if(layoutOf(n)==='grid')s.cols=n.cols??rule?.cols??2;
    if(type==='overlay')s.anchors=Object.fromEntries(children.map(c=>[c.id,c.anchor??'c']));
    if(type==='radial')s.hub=children[0].id;
    if(type==='orbit')s.order='clockwise';
    hierarchy.push(s);
    return frame;
  }
  function visit(n,slot=null,parent=null,auto=false){
    if(n.type==='table'){
      const {w,h,rows,nodes}=measure(n).plan,[x,y]=n.at??[0,0];
      emit({id:n.id,label:n.text??n.id},'groups',n);
      for(const row of n.children){
        emit({id:row.id,label:row.id},'groups',row);
        relation(row.id,'partOf',n.id,row);
      }
      for(const t of nodes)emit(t,'nodes',registered.get(t.group)||n);
      hierarchy.push({id:n.id,type:'table',...(n.text?{label:n.text}:{}),
        children:rows.map(row=>row.id),widths:n.widths.slice(),rows,bounds:[r(x+w/2),r(y+h/2),w,h]});
      return;
    }
    if(blocks.has(n.type)){
      const {type,id,children}=n, frame=prepareBlock(n,slot,parent),m=measure(n);
      const natural=auto&&!n.size&&!n.in;
      if(type==='zone'){
        const {w,h,x,y}=frame;
        const {pad,caption,slots}=m.plan, hue=n.color??'blue';
        if(w+.01<m.w||h+.01<m.h)bad(n,'The enclosing frame cannot hold this zone.');
        const outline={id:id+'__frame',group:id,type:'box',frameFor:id,decorative:true,
          at:[r(x),r(y)],size:[r(w),r(h)],color:hue,border:n.border??hue,stroke:1.65,radius:16,
          tint:n.fill?100:39,...(n.fill?{fill:n.fill}:{}),...(n.dashed?{dashed:true}:{})};
        const title={id:id+'__title',group:id,type:'text',text:caption.display,ink:hue,bold:true,
          align:'left',font:16,decorative:true,at:[r(x-w/2+pad),r(y-h/2+18+caption.h/2)]};
        emit(outline,'nodes',n);emit(title,'nodes',n);
        children.forEach((c,i)=>{
          const q=slots[i];
          visit(c,{...q,x:x+q.x,y:y+q.y},id,true);
        });
        return;
      }
      const rule=rules(n);
      if(rule?.compiler){
        const node=natural?(m.plan.model??n):n;
        const result=checkError(n,()=>rule.compose(node,frame,assets,kit));
        if(!Array.isArray(result?.nodes)||!result.nodes.length)bad(n,'A concept compiler must return a nonempty nodes array.');
        for(const item of result.nodes)emit({...item,group:id},'nodes',registered.get(item.id)||registered.get(item.id.split('__')[0])||n);
        for(const rel of result.relations||[])relation(rel.from,rel.kind,rel.to,n);
        for(const edge of result.edges||[])emit(edge,'edges',n);
        return;
      }
      if(type==='radial'){
        const hub=children[0];
        for(const c of children.slice(1)){
          projections.push({from:c.id,kind:'spokeOf',to:hub.id});
          if(!blocks.has(hub.type)&&!blocks.has(c.type)&&!flat.edges.some(e=>e&&
             (e.fromNode===hub.id&&e.toNode===c.id||e.toNode===hub.id&&e.fromNode===c.id)))
            emit({fromNode:hub.id,kind:'--',toNode:c.id,color:'#89A6B6',stroke:2,route:'direct'},'edges',n);
        }
      }
      if(natural||['wrap','overlay','network'].includes(type)||polarTypes.has(type)||(rule?.layout&&!rule.alignRows)){
        let plan=m.plan;
        if(!natural||type==='overlay'||(type==='stack'&&!m.alignRows&&frame.w>m.w+.001)){
          plan=checkError(n,()=>arrange(n,children.map(measure),frame));
        }
        children.forEach((c,i)=>{
          const rect=plan.slots[i];
          visit(c,{...rect,x:frame.x+rect.x,y:frame.y+rect.y},id,true);
        });
        return;
      }
      // Explicit frames retain the equal-track layout of 0.4.
      const count=children.length,gap=n.gap??16;
      const cols=type==='grid'?n.cols??2:type==='stack'?1:count;
      const rows=Math.ceil(count/cols);
      const aw=frame.w-(cols-1)*gap, ah=frame.h-(rows-1)*gap;
      if(aw<=0||ah<=0)bad(n,'Not enough room for gaps.');
      const weights=n.weights??children.map(()=>1);
      const total=sum(weights);
      let cursor=0;
      children.forEach((c,i)=>{
        const w=type==='row'?aw*weights[i]/total:aw/cols,h=type==='stack'?ah*weights[i]/total:ah/rows;
        const x=frame.x-frame.w/2+w/2+(type==='row'?cursor:i%cols*(w+gap));
        const y=frame.y-frame.h/2+h/2+(type==='stack'?cursor:Math.floor(i/cols)*(h+gap));
        if(type==='row'||type==='stack')cursor+=(type==='row'?w:h)+gap;
        visit(c,{x,y,w,h},id,false);
      });
      return;
    }
    let t={...n};
    if(parent)delete t.anchor;
    if(n.type==='code'){
      allowed(t,['id','type','of','at','in','offset','font','ink','bold','align','decorative','group']);
      delete t.of; Object.assign(t,{type:'text',text:excerpt(n),mono:true,align:n.align??'left',font:n.font??16});
      projections.push({from:n.id,kind:'sourceOf',to:n.of});
    }
    if(slot){
      if(typeof t.size==='string'||Array.isArray(t.size)&&!pair(t.size))bad(n,'Managed sizes must be numeric.');
      const {x,y,w,h}=slot;
      if(parent)t.group=parent;
      t.at=[r(x+(t.align==='left'?-w/2:t.align==='right'?w/2:0)),r(y)];
      if(auto){
        const m=measure(n);
        if(t.text!==undefined&&n.type!=='code')t.text=m.display;
        if(t.type!=='text'&&t.size===undefined){
          const flex=['box','chevron','ellipse','trapezoid','parallelogram'].includes(t.type)&&!t.rotate;
          t.size=squareTypes.has(t.type)?r(m.bodyW):
            flex?[r(w),r(h)]:[r(m.bodyW),r(m.bodyH)];
        }
      }else if(t.type!=='text'&&t.size===undefined)t.size=t.type==='line'?r(w):squareTypes.has(t.type)?r(Math.min(w,h)):[r(w),r(h)];
    }
    emit(t,'nodes',n);
  }
  for(const n of drawn){
    const first=flat.nodes.length;
    visit(n,roots.get(n)??null,null,roots.has(n)||(!doc.slide&&blocks.has(n.type)&&!n.size));
    if(fitPage&&roots.has(n))for(let j=first;j<flat.nodes.length;j++)autoItems.add(flat.nodes[j]);
  }
  if(fitPage){
    const {k,cx,cy}=fitPage;
    const scale=x=>r(Math.max(1,x*k));
    for(const t of autoItems){
      if(pair(t.at))t.at=[r(cx+(t.at[0]-cx)*k),r(cy+(t.at[1]-cy)*k)];
      if(pair(t.size))t.size=t.size.map(scale);
      else if(Number.isFinite(t.size))t.size=scale(t.size);
      if(t.offset)t.offset=t.offset.map(v=>r(v*k));
      if(t.text){
        const fs=t.font??18;
        t.font=Math.max(6,r(fs*k));
        if(t.wrap)t.wrap=r(t.wrap*t.font/fs);
      }
      for(const key of ['radius','stroke'])if(t[key])t[key]=r(t[key]*k);
    }
  }
  const annotations=notes.length?annotate():[];
  if(!flat.groups.length)delete flat.groups;
  if(!flat.relations.length)delete flat.relations;
  const {scene}=Core.compile(flat,assets,outMarks);
  return {doc,flat,scene,hierarchy,projections,annotations};

  // Annotations are placed last, against the finished layout and wiring. They
  // never move what they describe. A frame on an image becomes a focus region
  // first, so a zoom can magnify it.
  function annotate(){
    const ids=new Set(notes.map(n=>n.id)),verb=n=>annotationSpec[n.type].verb;
    const picture=id=>registered.get(id)?.type==='image';
    for(const e of flat.edges)for(const id of [e.fromNode,e.toNode])if(ids.has(id))
      bad(e,'Connect shapes, not the annotation '+id+'. It already points to its target.');
    for(const n of notes){
      const v=verb(n),to=n[v],spec=annotationSpec[n.type];
      if(typeof to!=='string'||!/^[A-Za-z_]\w*(?:->[A-Za-z_]\w*)?(?:#[1-9]\d*)?$/.test(to))bad(n,n.type+' needs '+v+' and the id of its target.');
      if(to===n.id)bad(n,'An annotation cannot refer to itself.');
      allowed(n,['id','type','text',v,...spec.keys]);
      if(n.text!==undefined&&!isStr(n.text))bad(n,'Invalid text string.');
      const msg=annotationError(n,Core.color,picture(to));
      if(msg)bad(n,msg);
      if(!to.includes('->')&&!registered.has(to)&&!(doc.groups||[]).some(g=>g.id===to))bad(n,'No shape or annotation has the id '+to+'.');
    }
    const tone=n=>n.color??(n.type==='image'?'gray':'red');
    const region=n=>n.type==='frame'&&picture(n.labels);
    for(const n of notes)if(region(n))emit({id:n.id,type:'focus',ref:n.labels,at:n.at??['50%','50%'],
      size:n.size??annotationStyle.frame.region,border:tone(n),stroke:3,dim:0,radius:2,...(n.dashed?{dashed:true}:{})},'nodes',n);
    // Measure without relations. They may refer to annotations not placed yet.
    const base=Core.compile({...flat,relations:flat.relations.filter(q=>!ids.has(q?.from)&&!ids.has(q?.to))},assets,outMarks).scene;
    Core.route(base.shapes,base.edges);
    const boxes=new Map(),shapes=new Map(base.shapes.map(s=>[s.id,s]));
    // Point at the middle of a line, or at its end when the leader would run
    // along it.
    const along=(s,u,v)=>{const a=(s.rotate||0)*Math.PI/180;return Math.abs(u*Math.cos(a)+v*Math.sin(a))>.95?s.w/2:0};
    const turned=s=>{const a=(s.rotate||0)*Math.PI/180,c=Math.abs(Math.cos(a)),d=Math.abs(Math.sin(a));return {x:s.x,y:s.y,w:s.w*c+s.h*d,h:s.w*d+s.h*c}};
    const visible=s=>s.type==='line'?turned(s):s.photo&&s.type==='image'?{x:s.photo.x,y:s.photo.y,w:s.photo.w,h:s.photo.h,image:true}:{x:s.x,y:s.y,w:s.w,h:s.h};
    for(const s of base.shapes)boxes.set(s.id,visible(s));
    const members=new Map();
    for(const n of flat.nodes)for(let g=n.group;g;g=flat.relations.find(q=>q.kind==='partOf'&&q.from===g)?.to){
      if(!members.has(g))members.set(g,[]);
      members.get(g).push(boxes.get(n.id));
    }
    for(const [id,list] of members){
      const x=[Math.min(...list.map(b=>b.x-b.w/2)),Math.max(...list.map(b=>b.x+b.w/2))];
      const y=[Math.min(...list.map(b=>b.y-b.h/2)),Math.max(...list.map(b=>b.y+b.h/2))];
      boxes.set(id,{x:(x[0]+x[1])/2,y:(y[0]+y[1])/2,w:x[1]-x[0],h:y[1]-y[0]});
    }
    function wire(n,to){
      const [,from,end,k]=to.match(/^(\w+)->(\w+?)(?:#(\d+))?$/);
      const e=base.edges.filter(q=>q.from===from&&q.to===end)[(k??1)-1];
      if(!e)bad(n,'No connector '+to+'. Write the ids in the order of the connector line.');
      if(e.caption)return {...e.caption,caption:true};
      const a=shapes.get(from),b=shapes.get(end),l=Math.hypot(b.x-a.x,b.y-a.y)||1,u=(b.x-a.x)/l,v=(b.y-a.y)/l;
      const p=e.points??[[a.x+u*Core.reach(a,u,v),a.y+v*Core.reach(a,u,v)],[b.x-u*Core.reach(b,-u,-v),b.y-v*Core.reach(b,-u,-v)]];
      let half=0;
      for(let i=1;i<p.length;i++)half+=Math.hypot(p[i][0]-p[i-1][0],p[i][1]-p[i-1][1])/2;
      for(let i=1;i<p.length;i++){
        const d=Math.hypot(p[i][0]-p[i-1][0],p[i][1]-p[i-1][1]);
        if(d>=half&&d>0)return {x:p[i-1][0]+(p[i][0]-p[i-1][0])*half/d,y:p[i-1][1]+(p[i][1]-p[i-1][1])*half/d,w:0,h:0};
        half-=d;
      }
      return {x:p[0][0],y:p[0][1],w:0,h:0};
    }
    const area=base.slide?{x:base.slide.w/2,y:base.slide.h/2,w:base.slide.w,h:base.slide.h}:null;
    // Prefer spots that leave wires and their captions readable.
    const wires=base.edges.flatMap(e=>{
      const a=shapes.get(e.from),b=shapes.get(e.to),p=e.points??[[a.x,a.y],[b.x,b.y]];
      const thin=p.slice(1).map(([x,y],i)=>({x:(x+p[i][0])/2,y:(y+p[i][1])/2,w:Math.abs(x-p[i][0]),h:Math.abs(y-p[i][1]),weight:120}));
      return e.caption?[...thin,{...e.caption,weight:500}]:thin;
    });
    const report=[];
    for(const n of annotationOrder(notes,q=>bad(q,'Annotations refer to each other in a circle.'))){
      const to=n[verb(n)],connector=to.includes('->');
      const target=connector?wire(n,to):boxes.get(to);
      if(!target)bad(n,'No shape or annotation has the id '+to+'.');
      const entry={id:n.id,type:n.type,...(n.text?{text:n.text}:{}),kind:verb(n),to,...(n.at?{at:n.at}:{})};
      report.push(entry);
      if(!connector)relation(n.id,verb(n),to,n);
      if(region(n))continue;
      const asset=n.type==='image'&&own(assets,n.src)&&Core.assetOK(assets[n.src])?assets[n.src]:null;
      const blocked=[...boxes].filter(([id])=>id!==to&&!members.has(id)).map(([,b])=>b).filter(b=>b!==target).concat(wires);
      const box=annotationBox(n,target,blocked,area,asset);
      const c=tone(n),place={at:[r(box.x),r(box.y)],size:[r(box.w),r(box.h)],mark:true};
      const p=annotationPoint(n,target);
      if(n.type!=='frame')entry.offset=[r(box.x-p.x),r(box.y-p.y)];
      boxes.set(n.id,{...box,image:n.type==='image'});
      if(n.type==='frame'){
        emit({id:n.id,type:'box',...place,outline:true,color:c,border:c,stroke:3,radius:10,...(n.dashed?{dashed:true}:{})},'nodes',n);
        continue;
      }
      if(n.type==='badge'){
        emit({id:n.id,type:'box',text:n.text,...place,font:annotationStyle.badge.font,color:c,solid:true,bold:true,border:'white',stroke:2,radius:r(box.h/2)},'nodes',n);
        continue;
      }
      if(n.type==='note')emit({id:n.id,type:'box',text:box.display,...place,font:annotationStyle.note.font,color:c,fill:'white',border:c,ink:c,stroke:2,radius:6,bold:true},'nodes',n);
      else emit({id:n.id,type:'image',src:n.src,...(n.alt?{alt:n.alt}:{}),...place,border:c,stroke:1.5},'nodes',n);
      const shape=shapes.get(to),tip=annotationTip(n,target,box,shape?.type==='line'?(u,v)=>along(shape,u,v):shape&&!shape.rotate&&!target.image?(u,v)=>Core.reach(shape,u,v):null);
      if(!annotationLeader(box,tip)&&n.at===undefined)continue;
      const dot=n.id+'__point';
      emit({id:dot,type:'circle',at:[r(tip.x),r(tip.y)],size:n.type==='image'?6:9,color:c,solid:true,border:'white',stroke:1.5,decorative:true,mark:true},'nodes',n);
      if(annotationLeader(box,tip))emit({fromNode:n.id,kind:'--',toNode:dot,color:c,stroke:n.type==='image'?1.5:2,route:'direct',...(n.type==='image'?{dashed:true}:{})},'edges',n);
    }
    return report;
  }
}
function render(s,a={}){return Core.render(lower(s,a).flat,a)}
// How far the drawing reaches, also beyond the page.
function extent(s,a={}){return Core.extent(lower(s,a).flat,a)}
function describe(s,a={}){
  const {flat,hierarchy,projections,doc,annotations,scene:geometry}=lower(s,a);
  const report=Core.describe(flat,a);
  if(flat.edges.length){
    Core.route(geometry.shapes,geometry.edges);
    for(const e of geometry.edges){
      if(e.route==='ortho'&&!e.points)report.warnings.push('No room for orthogonal routing. Using a straight line: '+e.from+' '+e.kind+' '+e.to);
      if(e.obstructed)report.warnings.push('Connector may pass behind a shape: '+e.from+' '+e.kind+' '+e.to);
      if(e.crowded)report.warnings.push('Check clearance for the connector label: '+e.from+' '+e.kind+' '+e.to);
    }
  }
  // Record transitions without asking a reader to infer containment from pixels.
  const lookup=new Map(geometry.shapes.map(s=>[s.id,s]));
  const boundaries=geometry.shapes.filter(s=>s.frameFor).map(s=>({
    id:s.frameFor,label:flat.groups.find(g=>g.id===s.frameFor)?.label,
    bounds:[s.x,s.y,s.w,s.h],members:geometry.shapes.filter(q=>q.zones?.includes(s.frameFor)&&!q.decorative).map(q=>q.id)
  }));
  if(boundaries.length)report.zones=boundaries;
  const bundles=new Map();
  for(const [i,e] of report.edges.entries()){
    const from=lookup.get(e.fromNode)?.zones||[],to=lookup.get(e.toNode)?.zones||[];
    const exit=from.filter(id=>!to.includes(id)),enter=to.filter(id=>!from.includes(id)).reverse();
    if(exit.length||enter.length)e.boundaries={exit,enter};
    if(e.bundle){
      if(!bundles.has(e.bundle))bundles.set(e.bundle,[]);
      bundles.get(e.bundle).push(i);
    }
  }
  if(bundles.size)report.bundles=Array.from(bundles,([id,indices])=>{
    const shared=indices.every(i=>geometry.edges[i]?.joined);
    if(!shared)report.warnings.push('No clear shared channel for '+id+'. Using separate paths.');
    return {id,indices,shared};
  });
  report.structure.push(...projections);
  if(annotations.length)report.annotations=annotations;
  const byId=new Map(report.nodes.map(n=>[n.id,n]));
  function restoreText(n){
    const copy=byId.get(n.id);
    if(copy&&n.text!==undefined&&copy.text!==undefined)copy.text=n.rich?paragraphInfo(n.text,n.font??18,n).plain:n.text;
    n.children?.forEach(restoreText);
  }
  doc.nodes.forEach(restoreText);
  if(!doc.edges.length&&projections.some(r=>r.kind==='spokeOf'))
    report.warnings=report.warnings.filter(w=>!w.startsWith('Unlabelled connectors'));
  return {figure:report.figure,hierarchy,...report};
}
function run(root=document,assets={}){
  const results=[];
  for(const el of root.querySelectorAll('pre.orbfin,pre > code.language-orbfin,pre.draw,pre > code.language-draw')){
    const pre=el.tagName==='PRE'?el:el.parentElement;
    if(!root.contains(pre))continue;
    const container=pre.ownerDocument.createElement('div');
    container.className='orbfin-figure';
    container.innerHTML=pages(pre.textContent).map(p=>render(p,assets)).join('');
    for(const svg of container.children)svg.style.cssText='max-width:100%;height:auto;display:block'+({center:';margin:0 auto',right:';margin:0 0 0 auto'}[svg.dataset.align]??'');
    pre.replaceWith(container); results.push(container);
  }
  return results;
}
const parse=(s,a={})=>{
  const scene=lower(s,a).scene;
  Core.route(scene.shapes,scene.edges);
  return scene;
};
const toJSON=s=>lower(s).doc;
const format=s=>{
  // Formatting a deck must never inline its shared definitions.
  if(hasMaster(s)){
    const deck=readDeck(s);
    deck.resolved.forEach(toJSON);
    return [deck.preamble,deck.pages.join('\n\n---\n\n')].join('\n\n');
  }
  return printTree(toJSON(s));
};
const expand=(s,a={})=>Core.serialize(lower(s,a).flat);
return Object.freeze({version:'0.10.1',packages,use,render,extent,parse,describe,readDeck,pages,expand,format,toJSON,run,
  types:Object.freeze([...Core.types,'code','note','badge','frame','tr','head',...blocks]),assetOK:Core.assetOK});
}
return createEngine({registry:new Map(),packages:Object.freeze([])});

})().use(/* Orbfin 0.10.1 | MIT License */
(()=>{
'use strict';
// Standard concepts use the same public registration contract as third-party
// extensions. The compiler functions live here, outside the Core bundle.
const libraries=new WeakMap();
function library(kit){
  if(libraries.has(kit))return libraries.get(kit);
  const Core=kit,{textInfo,maxOf,sum}=kit;
  // Leave room for the caption and its thumbnail as a single annotation.
// Image aspect is preserved by the ordinary image renderer (fit=contain).
// Horizontal strips are shallow. Narrow regions use stacked photos and captions.
function conceptFootprint(type, child, label) {
  if (child.src === undefined) return label;
  const vertical = type === 'matrix' || type === 'venn' || type === 'pyramid';
  const [iw,ih] = type === 'matrix' ? [204,116] : type === 'venn' ? [130,78] :
    type === 'pyramid' ? [120,72] : [102,68];
  const gap = vertical ? 9 : 14;
  const w = vertical ? Math.max(label.w, iw) : label.w + iw + gap;
  const h = vertical ? label.h + ih + gap : Math.max(label.h, ih);
  return { w, h, iw, ih, gap, vertical };
}
function conceptMeasure(n){
  const text=n.children.map(c=>textInfo(c.text,c.font??n.font??20,n.type==='venn'?168:260));
  const children=n.children.map((c,i)=>({...c,text:text[i].display}));
  const parts=children.map((c,i)=>conceptFootprint(n.type,c,text[i]));
  const fs=n.font??20;
  let w,h;
  if(n.type==='venn'){
    const radius=Math.ceil(Math.max(135,...parts.map((p,i)=>Math.max((p.w+14)/(children[i].type==='set' ? .84 : .76), (p.h+6)/(children[i].type==='set' && children[i].src!==undefined ? .75 : .57)))));
    w=3*radius+2;h=2*radius+2;
  }else if(n.type==='rings'){
    let radius=0;
    for(let j=parts.length-1;j>=0;j--){
      const p=parts[j], extra=j===parts.length-1?0:radius+p.h/2+13;
      radius=Math.ceil(Math.hypot(p.w/2+12,extra+p.h/2+9)+5);
    }
    w=h=2*Math.max(radius,122);
  }else if(n.type==='funnel'){
    h=children.length*Math.max(67,maxOf(parts,'h')+34);
    w=Math.max(370,...parts.map((p,i)=>(p.w+36)/(1-.60*(i+1)/parts.length)));
  }else if(n.type==='matrix'){
    const x=textInfo(n.xLabel,fs), y=textInfo(n.yLabel,fs);
    w=Math.max(380,maxOf(parts,'w')*2.25+76,x.w+32)+(n.yLabel?y.h+20:0);
    h=Math.max(220,maxOf(parts,'h')*2.25+88,y.w+32)+(n.xLabel?x.h+20:0);
  }else{
    const tiers=children.length+1;
    h=tiers*Math.max(68,maxOf(parts,'h')*1.25+26);
    w=Math.max(h*1.44,...parts.map((p,i)=>(p.w+19)*tiers/(i+1)/.94));
  }
  return {w:Math.ceil(w),h:Math.ceil(h),model:{...n,children}};
}

function layoutConcept(n, frame) {
  const { x, y, w, h } = frame;
  const nodes = [], relations = [], items = n.children;
  const navy = '#122D43', teal = '#087E72', mint = '#5EE0C0', blue = '#4176E0', amber = '#F1AB53';
  const error = msg => { throw new Error(n.id + ' — ' + msg); };
  if (![x, y, w, h].every(Number.isFinite) || w <= 0 || h <= 0) error('Expected a positive frame.');
  if (!Array.isArray(items)) error('Expected a list of children.');
  const validFont = f => Number.isInteger(f) && f >= 6 && f <= 160;
  if (n.font !== undefined && !validFont(n.font)) error('Use an integer font from 6 to 160.');
  for (const c of items) {
    const key = Object.keys(c).find(k => !['id','type','text','fill','ink','font','alt','src','fit'].includes(k));
    if (key) error(c.id + ' does not accept ' + key + '.');
    if (typeof c.text !== 'string' || !c.text.trim()) error(c.id + ' needs a label.');
    if (c.src !== undefined && c.fill !== undefined && typeof c.fill !== 'string') error(c.id+' needs a color for fill.');
    if (c.src !== undefined && (typeof c.src !== 'string' || !c.src.trim())) error(c.id + ' needs an asset name.');
    if (c.fit !== undefined && (c.src === undefined || !['contain','cover'].includes(c.fit))) error(c.id + ' needs src and fit=contain or fit=cover.');
    if (c.font !== undefined && !validFont(c.font)) error(c.id + ' needs an integer font from 6 to 160.');
  }
  // Estimate glyph widths without a browser. An explicit font is never reduced.
  function label(c, at, width, height, ink) {
    const rows = c.text.split('\n');
    const units = rows.reduce((longest, row) => {
      let em = 0;
      for (const ch of row) em += /[MW@%]/.test(ch) ? 1.03 : /[A-Z]/.test(ch) ? .8 : ch.charCodeAt(0) < 128 ? .65 : 1.04;
      return Math.max(em, longest);
    }, 1);
    const limit = Math.floor(Math.min(width / units, height / (1.35 * rows.length)));
    const font = c.font ?? n.font ?? Math.min(20, limit);
    if (font < 6 || font > limit) error(c.id + ' label does not fit. Break the line, reduce font or enlarge the frame.');
    const node = { id:c.id, type:'text', text:c.text, at, font, bold:true };
    if (c.ink ?? ink) node.ink = c.ink ?? ink;
    if (c.alt !== undefined && c.src === undefined) node.alt = c.alt;
    return node;
  }
  // The underlying region retains the authored ID. Its photograph and
  // caption have independent roles so text-only readers can find them.
  function illustrated(c, at, width, height, owner, ink) {
    const text = textInfo(c.text, c.font ?? n.font ?? 20);
    const dims = conceptFootprint(n.type, c, text);
    const scale = Math.min(1, width / dims.w, height / dims.h);
    const iw = dims.iw * scale, ih = dims.ih * scale, gutter = dims.gap * scale;
    if (scale < .35) error(c.id + ' needs more space for its image and caption.');
    const [cx,cy] = at;
    const tw = dims.vertical ? width : width - iw - gutter;
    const th = dims.vertical ? height - ih - gutter : height;
    const labelAt = dims.vertical ? [cx, cy + (ih+gutter)/2] : [cx+(iw+gutter)/2, cy];
    const caption = label(c, labelAt, tw, th, ink);
    const measured = textInfo(c.text, caption.font);
    const imageAt = dims.vertical ? [cx, cy-(Math.min(th,measured.h)+gutter)/2] :
      [cx-(Math.min(tw,measured.w)+gutter)/2, cy];
    // A set's side label is its existing logical node; other shapes own
    // separate labels. In a rings block the circle has already been emitted.
    if (owner) {
      if (owner.type !== 'circle') nodes.push({id:c.id,at,alt:c.text,flat:true,...owner});
      caption.id = c.id + '__caption';
      relations.push({from:caption.id,kind:'labels',to:c.id});
    }
    const image = {id:c.id+'__image', type:'image', src:c.src, fit:c.fit??'contain',
      size:[iw,ih], at:imageAt, radius:Math.min(7,ih*.08)};
    if (c.alt !== undefined) image.alt=c.alt;
    nodes.push(image,caption);
    relations.push({from:image.id,kind:'shows',to:c.id});
  }
  const gap = Math.min(8, Math.min(w,h) * .022);
  if (n.type === 'venn') {
    const sets = items.filter(c => c.type === 'set');
    const common = items.find(c => c.type === 'intersection');
    if (sets.length !== 2 || !common || items.length !== 3) error('A venn needs two sets and one intersection.');
    const r = Math.min((w-2)/3, (h-2)/2);
    sets.forEach((c, i) => {
      const fill = c.fill ?? [blue, teal][i];
      nodes.push({ id:n.id+'__disc'+i, type:'circle', decorative:true, at:[x+(i-.5)*r, y],
        size:2*r, fill, tint:19, border:fill, stroke:2 });
      relations.push({ from:c.id, kind:'contains', to:common.id });
    });
    sets.forEach((c,i) => {
      const at = [x+(2*i-1)*r,y];
      if(c.src !== undefined) illustrated(c,at,.84*r,.75*r,null,navy);
      else nodes.push(label(c, at, .84*r, .75*r, navy));
    });
    if(common.src !== undefined){
      const fill=common.fill??teal;
      illustrated(common,[x,y],.76*r,.57*r,{type:'box',fill,radius:.08*r,size:[.87*r,.69*r]},Core.inkOn(fill));
    }else{
      const middle = label(common, [x,y], .76*r, .57*r);
      nodes.push({ ...middle, type:'box', fill:common.fill ?? teal, flat:true, radius:.09*r,
        size:[.91*r, middle.font*1.35*common.text.split('\n').length + .12*r] });
    }
  } else if(n.type==='rings'){
    if(items.length<2||items.length>6||items.some(c=>c.type!=='layer'))
      error('rings needs two to six layers in outer-to-inner order.');
    const palette=['#E1F0F9','#B3DEEB','#87DBC8','#52BDAA','#087E72',navy];
    const data=items.map(c=>conceptFootprint(n.type,c,textInfo(c.text,c.font??n.font??20)));
    let r=0;
    const radii=[],positions=[];
    for(let j=items.length-1;j>=0;j--){
      const t=data[j];
      positions[j]=j===items.length-1?0:r+t.h/2+13;
      radii[j]=r=Math.ceil(Math.hypot(t.w/2+12,positions[j]+t.h/2+9)+5);
    }
    const scale=Math.min(w,h)/(2*r);
    if(scale<.99)error('The rings need more room for these labels.');
    items.forEach((c,i)=>{
      const tone=Math.round(i*5/(items.length-1));
      const fill=c.fill??palette[tone], at=[x,y-positions[i]*scale];
      nodes.push({id:c.id,type:'circle',at:[x,y],size:2*radii[i]*scale,flat:true,fill,alt:c.src===undefined?(c.alt??c.text):c.text});
      if(c.src !== undefined) illustrated(c,at,data[i].w+8,data[i].h+5,{type:'circle'},c.fill?Core.inkOn(fill):tone>=4?'white':navy);
      else{
        const v=label(c,at,data[i].w+8,data[i].h+5,tone>=4?'white':navy);
        v.id=c.id+'__caption';
        nodes.push(v);
        relations.push({from:v.id,kind:'labels',to:c.id});
      }
      if(i>0)relations.push({from:items[i-1].id,kind:'contains',to:c.id});
    });
  } else if(n.type==='funnel'){
    if(items.length<2||items.length>6||items.some(c=>c.type!=='stage'))
      error('funnel needs two to six stages, ordered from top to bottom.');
    const colors=[navy,'#255AA4','#317DB4','#087E72','#45B79C','#9FEACE'];
    const step=h/items.length;
    items.forEach((c,i)=>{
      const a=w*(1-.60*i/items.length),b=w*(1-.60*(i+1)/items.length);
      const bh=step-gap*.75,dx=50*(1-b/a);
      const at=[x,y-h/2+(i+.5)*step];
      const fill=c.fill??colors[Math.round(i*5/(items.length-1))];
      const shape={type:'polygon',size:[a,bh],points:[[0,0],[100,0],[100-dx,100],[dx,100]],fill,flat:true};
      if(c.src !== undefined) illustrated(c,at,b*.98,bh-4,shape,Core.inkOn(fill));
      else nodes.push({...label(c,at,b*.98,bh-4),...shape});
    });
  } else if (n.type === 'pyramid') {
    if (items.length < 2 || items.length > 6 || items.some(c => c.type !== 'tier'))
      error('A pyramid needs two to six tiers, ordered from top to bottom.');
    const colors = [navy, teal, mint, '#DCF4EF', '#FFE8C6', amber];
    const step = h / (items.length+1), top = y-h/2;
    // A slight overlap with the top tier prevents a hairline at fractional pixels.
    const cap = step + Math.min(1, step / 20);
    nodes.push({ id:n.id+'__cap', type:'polygon', decorative:true, at:[x,top+cap/2], flat:true,
      points:[[50,0],[100,100],[0,100]], size:[w*cap/h,cap], fill:items[0].fill ?? navy });
    items.forEach((c,i) => {
      const start = (i+1)*step + (i ? gap : 0), end = (i+2)*step;
      const inset = 50*(1-start/end);
      const at=[x,top+(start+end)/2], sw=.95*w*start/h, sh=.9*(end-start);
      const shape = { type:'polygon', size:[w*end/h,end-start], fill:c.fill ?? colors[i], flat:true,
        points:[[inset,0],[100-inset,0],[100,100],[0,100]] };
      if(c.src !== undefined) illustrated(c,at,sw,sh,shape,Core.inkOn(shape.fill));
      else nodes.push({...label(c,at,sw,sh),...shape});
    });
  } else if (n.type === 'matrix') {
    if (items.length !== 4 || items.some(c => c.type !== 'cell')) error('A matrix needs four cells in row-major order.');
    const reserve = key => {
      if (n[key] === undefined) return 0;
      if (typeof n[key] !== 'string' || !n[key].trim()) error(key + ' needs a label.');
      return n[key].split('\n').length * (n.font ?? 20) * 1.35 + gap * 2;
    };
    const left = reserve('yLabel'), bottom = reserve('xLabel');
    const cx = x+left/2, cy = y-bottom/2, cw = (w-left-gap)/2, ch = (h-bottom-gap)/2;
    const colors = ['#DBE7FB', mint, '#EAF0F4', '#FFE8C6'];
    items.forEach((c,i) => {
      const at = [cx+(i%2-.5)*(cw+gap),cy+(Math.floor(i/2)-.5)*(ch+gap)];
      const shape={type:'box', size:[cw,ch], radius:gap, fill:c.fill ?? colors[i], flat:true};
      if(c.src !== undefined) illustrated(c,at,.9*cw,.86*ch,shape,Core.inkOn(shape.fill));
      else nodes.push({...label(c,at,.9*cw,.86*ch,c.fill ? undefined : navy),...shape});
    });
    if (bottom) nodes.push(label({id:n.id+'__x',text:n.xLabel}, [cx,y+(h-bottom)/2], w-left, bottom, navy));
    if (left) nodes.push({ ...label({id:n.id+'__y',text:n.yLabel}, [x-(w-left)/2,cy], h-bottom, left, navy), rotate:-90 });
  } else error('Unknown concept ' + n.type + '.');
  return {nodes, relations};
}

// Annotations refer to the source image, never to a page or a particular asset.
// A compass direction selects one third along each axis. Long names select halves.
function photoPlan(n, assets = {}, frame = null) {
  const error = message => { throw new Error(n.id + ' — ' + message); };
  const [image, ...items] = n.children;
  if (image?.type !== 'image' || items.length < 1 || items.length > 4)
    error('annotate needs an image followed by one to four detail items.');
  const check = (o, keys) => {
    const bad = Object.keys(o).find(k => !keys.includes(k));
    if (bad) error(o.id + ' does not accept ' + bad + '.');
    if (o.alt !== undefined && !Core.isStr(o.alt)) error(o.id + ' needs valid alt text.');
  };
  check(image, ['type','id','src','alt']);
  if (image.src !== undefined && (!Core.isStr(image.src) || !image.src.trim()))
    error('An image needs a non-empty asset name.');
  const key = image.src ?? image.id;
  const asset = Object.prototype.hasOwnProperty.call(assets, key) && assets[key];
  const ratio = Core.assetOK(asset) ? asset.w / asset.h : 1.5;
  const gap = n.gap ?? 52;
  if (!Number.isFinite(gap) || gap < 0) error('Use a nonnegative gap.');
  const iw = Math.min(items.length > 1 ? 448 : 504, 330 * ratio), ih = iw / ratio;
  if (Math.min(iw, ih) < 1) error('The aspect ratio of this photo is too extreme.');
  const compass = ['nw','n','ne','w','c','e','sw','s','se'];
  const halves = {left:[25,50,50,100], right:[75,50,50,100], top:[50,25,100,50], bottom:[50,75,100,50]};
  const pct = v => Math.round(v * 1000000) / 1000000 + '%';
  const pair = a => Array.isArray(a) && a.length === 2 && a.every(v => typeof v === 'string' && /^(?:\d+(?:\.\d+)?|\.\d+)%$/.test(v));
  function area(d) {
    if (d.region === undefined) {
      if (!pair(d.at) || !pair(d.size)) error(d.id + ' needs a region or percentage pairs for at and size.');
      const [x,y,w,h] = [...d.at, ...d.size].map(parseFloat);
      if (![x,y,w,h].every(Number.isFinite) || w < .01 || h < .01 ||
          x-w/2 < 0 || x+w/2 > 100 || y-h/2 < 0 || y+h/2 > 100)
        error(d.id + ' must be fully inside the photo.');
      return [x,y,w,h];
    }
    if (d.at !== undefined || d.size !== undefined) error(d.id + ' cannot combine region and coordinates.');
    if (typeof d.region === 'string' && Object.prototype.hasOwnProperty.call(halves, d.region)) return halves[d.region];
    const k = compass.indexOf(d.region);
    if (k < 0) error(d.id + ' region must be nw, n, ne, w, c, e, sw, s, se, left, right, top or bottom.');
    return [100 * (k%3+.5)/3, 100 * (Math.floor(k/3)+.5)/3, 100/3, 100/3];
  }

  const notes = items.map((d,i) => {
    if (d.type !== 'detail' || !Core.isStr(d.text) || !d.text.trim()) error(d.id + ' needs a detail with a quoted label.');
    check(d, ['id','type','text','region','at','size','alt','border','ink']);
    const [x,y,w,h] = area(d);
    const tx = iw * (x/100-.5), ty = ih * (y/100-.5);
    const tw = iw * w/100, th = ih * h/100;
    const limit = items.length === 1 ? 326 : 252;
    const scale = Math.max(1.12, Math.min(limit / tw, (limit * .84) / th));
    const zw = tw * scale, zh = th * scale;
    if (Math.min(zw,zh) < 1) error('Detail is too narrow to show.');
    const rows = d.text.split('\n'), lh = rows.length * 25;
    const lw = Math.max(...rows.map(row => [...row].reduce((v,c) => v + (/^[a-z0-9 ]$/.test(c) ? 12 : 19),0))) + 12;
    const border = d.border ?? ['#F2A92D','#18BDA4','#608BF4','#E5758A'][i];
    return {d, tx, ty, x, y, w, h, zw, zh, lh, bw: Math.max(zw, lw), bh: zh + 13 + lh, border};
  });

  // Keep a wide, shallow strip above or below the photo. Put other callouts
  // beside it, sorted in source order along the edge to avoid crossing leaders.
  const lanes = {left:[], right:[], top:[], bottom:[]};
  for (const p of notes) {
    if (p.zw > 340 && p.zh < p.zw/2) lanes[p.y < 50 ? 'top' : 'bottom'].push(p);
    else if (p.x === 50) lanes[lanes.left.length < lanes.right.length ? 'left' : 'right'].push(p);
    else lanes[p.x < 50 ? 'left' : 'right'].push(p);
  }
  let l = -iw/2, r = iw/2, t = -ih/2, b = ih/2;
  function record(p, zx, zy, above) {
    p.zx = zx; p.zy = zy;
    p.ly = zy + (above ? -1 : 1) * (p.zh/2 + 13 + p.lh/2);
    l = Math.min(l,zx-p.bw/2); r = Math.max(r,zx+p.bw/2);
    t = Math.min(t,zy-p.zh/2,p.ly-p.lh/2); b = Math.max(b,zy+p.zh/2,p.ly+p.lh/2);
  }
  for (const side of ['left','right','top','bottom']) {
    const lane = lanes[side];
    if (!lane.length) continue;
    const lateral = side === 'left' || side === 'right', sign = side === 'left' ? -1 : 1;
    lane.sort((u,v) => lateral ? u.ty-v.ty || sign*(u.tx-v.tx) : u.tx-v.tx);
    const length = lane.reduce((sum,p) => sum + (lateral ? p.bh : p.bw),0) + (lane.length-1)*22;
    const maxWidth = Math.max(...lane.map(p => p.bw));
    const yEdge = side === 'top' ? t-gap : b+gap;
    let cursor = -length/2;
    for (const p of lane) {
      if (lateral) {
        record(p, sign*(iw/2 + gap + maxWidth/2), cursor + p.zh/2, false);
        cursor += p.bh + 22;
      } else {
        record(p, cursor + p.bw/2, yEdge + (side === 'top' ? -1 : 1)*p.zh/2, side === 'top');
        cursor += p.bw + 22;
      }
    }
  }
  const dx = (frame?.x ?? 0) - (l+r)/2, dy = (frame?.y ?? 0) - (t+b)/2;
  const nodes = [{...image, at:[dx,dy], size:[iw,ih], radius:7}], relations = [], edges = [];
  for (const p of notes) {
    const {d,border} = p, region = d.id+'__focus', label = d.id+'__label';
    nodes.push({id:region, type:'focus', ref:image.id, at:[pct(p.x),pct(p.y)], size:[pct(p.w),pct(p.h)],
      alt:d.alt ?? d.text, border, stroke:3.5, radius:4, dim:notes.length === 1 ? 25 : 0});
    nodes.push({id:d.id, type:'zoom', from:region, at:[p.zx+dx,p.zy+dy], size:[p.zw,p.zh],
      border, stroke:3.5, radius:7, alt:d.alt ?? d.text});
    nodes.push({id:label, type:'text', text:d.text, ink:d.ink ?? '#17394B', at:[p.zx+dx,p.ly+dy], font:18, bold:true});
    relations.push({from:label,kind:'labels',to:region});
    edges.push({fromNode:region,kind:'--',toNode:d.id,color:border,stroke:2.5});
  }
  return {w:r-l+4,h:b-t+4,nodes,relations,edges};
}

  const methods={conceptMeasure,layoutConcept,photoPlan};
  libraries.set(kit,methods);
  return methods;
}
const concept=(min,max,metadata,options=['font'])=>({
  min,max,options,
  measure:(n,assets,kit)=>library(kit).conceptMeasure(n),
  compose:(n,frame,assets,kit)=>library(kit).layoutConcept(n,frame),
  metadata
});
const ordered=()=>({order:'top to bottom'});
const definitions={
  compare:{layout:'row',equal:true,alignRows:true,min:2,max:2,relation:'compares'},
  venn:concept(3,3,n=>({roles:Object.fromEntries(n.children.map(c=>[c.id,c.type]))})),
  pyramid:concept(2,6,ordered),
  matrix:concept(4,4,n=>({xLabel:n.xLabel,yLabel:n.yLabel,order:'top-left, top-right, bottom-left, bottom-right'}),['font','xLabel','yLabel']),
  annotate:{
    min:2,max:5,options:['gap'],
    measure:(n,assets,kit)=>library(kit).photoPlan(n,assets),
    compose:(n,frame,assets,kit)=>library(kit).photoPlan(n,assets,frame),
    metadata:n=>({image:n.children[0].id,regions:n.children.slice(1).map(c=>({id:c.id,region:c.region??{at:c.at,size:c.size}}))})
  },
  rings:concept(2,6,()=>({order:'outer to inner'})),
  funnel:concept(2,6,ordered)
};
for(const def of Object.values(definitions)){
  if(def.options)Object.freeze(def.options);
  Object.freeze(def);
}
return Object.freeze({api:1,name:'standard',version:'0.10.1',concepts:Object.freeze(definitions)});

})());
const OrbfinMermaid=/* Orbfin 0.10.1 | MIT License */
(()=>{
'use strict';
// Light fill, contour / solid fill, text.
const palette = {
  blue:   ['#e2edff','#386fd9','#1c4a9a'],
  navy:   ['#dfe6f1','#203855','#1b324e'],
  mint:   ['#d8f5ef','#118476','#096559'],
  amber:  ['#fff1cf','#d88b16','#915006'],
  red:    ['#ffebe6','#e45142','#b72e22'],
  purple: ['#ede8ff','#7853d3','#5837a8'],
  gray:   ['#f1f4f8','#8b9aae','#465872'],
  yellow: ['#fff7bb','#ffdf50','#654600'],
  pink:   ['#fee2f4','#ed70b5','#9e2266'],
  black:  ['#222222','#111111','#111111'],
  white:  ['#ffffff','#ffffff','#162943']
};

const sum=a=>a.reduce((t,x)=>t+x,0);

function advance(c){
  if(/[\u0300-\u036f\ufe0e\ufe0f\u200d]/u.test(c))return 0;
  if(/[MW@%]/.test(c))return 1.04;
  if(/[A-Z]/.test(c))return .81;
  return c.charCodeAt(0)<128 ? .66 : 1.06;
}

function textInfo(text,fs,limit=Infinity){
  const lines=[];
  for(const line of String(text??'').split('\n')){
    let row='',width=0;
    for(const token of line.match(/[A-Za-z0-9_.-]+|./gu)||[]){
      const chars=Array.from(token);
      const units=sum(chars.map(advance))*fs;
      if(units<=limit){
        if(row && width+units>limit){lines.push(row.trimEnd());width=0;row=''}
        if(!row&&token===' '&&lines.length)continue;
        row+=token;width+=units;
      }else for(const ch of chars){
        const cw=advance(ch)*fs;
        if(row&&width+cw>limit){lines.push(row);width=0;row=''}
        row+=ch;width+=cw;
      }
    }
    lines.push(row);
  }
  const value=lines.join('\n');
  return {display:value.length<=500?value:String(text??''),w:Math.ceil(Math.max(...lines.map(t=>sum(Array.from(t).map(advance))))*fs),
    h:Math.ceil(lines.length*fs*1.35)};
}

// One annotation vocabulary for Orbfin figures and for Mermaid diagrams.
// Both readers validate against this table and both renderers use the same
// geometry, so a line means the same thing in either kind of code block.
//   note1: note "Check this" labels judge offset=[120,-60] color=red
const annotationSpec={
  note:  {verb:'labels',text:true, keys:['at','offset','color']},
  badge: {verb:'labels',text:true, keys:['at','offset','color']},
  frame: {verb:'labels',text:false,keys:['at','size','color','dashed']},
  image: {verb:'shows', text:false,keys:['src','alt','at','offset','size','color']}
};
const annotationStyle={
  note:{font:15,limit:210,padX:12,padY:8}, badge:{font:15,size:30},
  frame:{pad:11,region:['30%','30%']}, image:{width:160,height:120}
};
const percentValue=v=>typeof v==='string'&&/^(?:\d+\.?\d*|\.\d+)%$/.test(v)&&parseFloat(v)<=100;
const pairOf=(v,test)=>Array.isArray(v)&&v.length===2&&v.every(test);

// Returns a message for the first problem, or an empty string. onImage says
// whether the target is a picture, the only place where a region has a size.
function annotationError(n,colorOK,onImage) {
  const spec=annotationSpec[n.type];
  if(spec.text?typeof n.text!=='string'||!n.text.trim():n.text!==undefined)
    return spec.text?n.type+' needs quoted text before '+spec.verb+'.':n.type+' does not take text. Add a note instead.';
  if(n.type==='image'&&(typeof n.src!=='string'||!n.src.trim()))return 'An image needs src="asset".';
  if(n.alt!==undefined&&typeof n.alt!=='string')return 'alt must be quoted text.';
  if(n.at!==undefined&&!pairOf(n.at,percentValue))return 'at is a point inside the target, such as at=[40%,50%].';
  if(n.offset!==undefined&&!pairOf(n.offset,Number.isFinite))return 'Use offset=[dx,dy].';
  if(n.color!==undefined&&!(typeof n.color==='string'&&colorOK(n.color)))return 'Unknown color.';
  if(n.dashed!==undefined&&typeof n.dashed!=='boolean')return 'dashed is a flag.';
  if(n.type==='frame'){
    if(!onImage&&(n.at!==undefined||n.size!==undefined))return 'A frame takes at and size only on an image. Elsewhere it surrounds its target.';
    if(n.size!==undefined&&(!pairOf(n.size,percentValue)||n.size.some(v=>parseFloat(v)<=0)))return 'Use size=[width%,height%] for a frame on an image.';
  }else if(n.size!==undefined&&(!pairOf(n.size,Number.isFinite)||n.size.some(v=>v<=0)))return 'Use size=[width,height].';
  return '';
}

// Wrap like the rest of the engine, but never start a line with a closing mark.
function annotationText(text,font,limit) {
  const rows=textInfo(text,font,limit).display.split('\n');
  for(let i=1;i<rows.length;i++){
    const m=rows[i].match(/^[、。，．,.!?！？」』）)\]ー]+/);
    if(m){rows[i-1]+=m[0];rows[i]=rows[i].slice(m[0].length)}
  }
  return textInfo(rows.filter((s,i)=>s||!i||text.includes('\n')).join('\n'),font);
}
const overlaps=(a,b,air=0)=>Math.abs(a.x-b.x)<(a.w+b.w)/2+air&&Math.abs(a.y-b.y)<(a.h+b.h)/2+air;
// The point that at=[x%,y%] selects. Without at, the center.
function annotationPoint(n,target) {
  if(n.at===undefined)return {x:target.x,y:target.y};
  const [u,v]=n.at.map(s=>parseFloat(s)/100);
  return {x:target.x+(u-.5)*target.w,y:target.y+(v-.5)*target.h};
}
// Pick free space near the target. Prefer above, then below, then the corners.
// An obstacle with a weight is a wire or a caption. It costs less to cover.
function annotationSpot(target,w,h,obstacles,area) {
  let best=null;
  const holds=(o,x,y)=>Math.abs(x-o.x)<=o.w/2&&Math.abs(y-o.y)<=o.h/2;
  const inWay=obstacles.filter(o=>!o.weight||o.weight>=500).filter(o=>!holds(o,target.x,target.y));
  // The leader should not run through other shapes or their text either.
  const crossed=q=>inWay.filter(o=>[.2,.3,.4,.5,.6,.7,.8].some(t=>holds(o,target.x+(q.x-target.x)*t,target.y+(q.y-target.y)*t))).length;
  const around=[[0,-1],[0,1],[1,-1],[-1,-1],[1,1],[-1,1],[1,0],[-1,0]].filter(([,v])=>!target.beside||!v);
  for(const gap of [34,70,120,190])
    for(const [u,v] of around){
      const q={x:target.x+u*(target.w/2+w/2+gap),y:target.y+v*(target.h/2+h/2+gap),w,h};
      const outside=area?(Math.abs(q.x-area.x)+w/2>area.w/2?260:0)+(Math.abs(q.y-area.y)+h/2>area.h/2?40:0):0;
      const cost=sum(obstacles.map(o=>overlaps(o,q,o.weight?2:8)?o.weight??900:0))+crossed(q)*300+gap*2+(u&&v?25:0)+outside;
      if(!best||cost<best.cost)best={cost,q};
    }
  return best.q;
}
// Place an annotation. obstacles exclude the target. asset is {w,h} or null.
// around is the shape that a small target sits in, such as a class around a
// member. Automatic placement keeps clear of it.
function annotationBox(n,target,obstacles=[],area=null,asset=null,around=target) {
  const p=annotationPoint(n,target),[dx,dy]=n.offset??[0,0];
  if(n.type==='frame'){
    if(target.image){
      const [w,h]=(n.size??annotationStyle.frame.region).map(v=>parseFloat(v)/100);
      return {x:p.x,y:p.y,w:w*target.w,h:h*target.h};
    }
    const pad=2*annotationStyle.frame.pad;
    return {x:target.x,y:target.y,w:target.w+pad,h:target.h+pad};
  }
  if(n.type==='badge'){
    const {font,size}=annotationStyle.badge,m=textInfo(n.text,font);
    const w=Math.max(size,m.w+16),h=Math.max(size,m.h+8);
    const corner=n.at===undefined&&n.offset===undefined;
    // On a caption, sit beside the text instead of covering its last letter.
    const beside=corner&&target.h<size*1.2&&target.w?w/2:0;
    return {x:p.x+(corner?target.w/2+beside:dx),y:p.y-(corner?target.h/2:-dy),w,h};
  }
  let w,h,display;
  if(n.type==='note'){
    const {font,limit,padX,padY}=annotationStyle.note,m=annotationText(n.text,font,limit);
    w=m.w+2*padX;h=m.h+2*padY;display=m.display;
  }else if(n.size)[w,h]=n.size;
  else{
    const {width,height}=annotationStyle.image,k=asset?Math.min(width/asset.w,height/asset.h):1;
    w=Math.round(asset?asset.w*k:width);h=Math.round(asset?asset.h*k:height);
  }
  const q=n.offset?{x:p.x+dx,y:p.y+dy}:annotationSpot(around,w,h,obstacles,area);
  return {x:q.x,y:q.y,w,h,...(display===undefined?{}:{display})};
}
// The end of a leader. A named point stays exact. Otherwise stop at the edge.
// reach(u,v) is the distance from the target center to its contour.
function annotationTip(n,target,box,reach) {
  const p=annotationPoint(n,target);
  if(n.at!==undefined||!target.w||!target.h)return p;
  const x=box.x-target.x,y=box.y-target.y,l=Math.hypot(x,y);
  if(!l)return p;
  // Leave air around a caption so that the dot does not cover its letters.
  const air=target.caption?12:0,u=x/l,v=y/l;
  const d=Math.min(reach?reach(u,v):1/Math.max(2*Math.abs(u)/(target.w+air),2*Math.abs(v)/(target.h+air)),l);
  return {x:target.x+u*d,y:target.y+v*d};
}
// A leader is needed only when the tip lies outside the annotation.
const annotationLeader=(box,tip)=>Math.abs(tip.x-box.x)>box.w/2+3||Math.abs(tip.y-box.y)>box.h/2+3;
// Visit an annotation after the one it refers to. loop reports a cycle.
function annotationOrder(list,loop) {
  const byId=new Map(list.map(n=>[n.id,n])),done=new Set(),open=new Set(),out=[];
  const visit=n=>{
    if(done.has(n))return;
    if(open.has(n)){loop(n);return}
    open.add(n);
    const parent=byId.get(n[annotationSpec[n.type].verb]);
    if(parent)visit(parent);
    open.delete(n);done.add(n);out.push(n);
  };
  list.forEach(visit);
  return out;
}

// Lines that Mermaid skips as comments. They hold everything Orbfin adds to a
// Mermaid diagram, so the same source still renders in any Mermaid host.
//   %% orbfin judge move=[40,-20] icon=camera
//   %% orbfin note1: note "0.2 mm or wider" labels judge offset=[120,-60]
// An annotation uses the statement of an Orbfin figure. Only the targets are
// wider: a Mermaid id, a connector from->to, or the displayed "text". Either
// end of a connector may be a text too: "Add to cart"->Buy.
// The yaml diagram has YAML comments, so its lines start with # %% orbfin.
const linePattern=/^(\s*(?:#[ \t]*)?)%%\s*orbfin(?=\s|$)[ \t]*(.*)$/;
const partKeys=['move','icon','image'];
const colorOK=c=>/^#[0-9a-f]{6}$/i.test(c)||Object.prototype.hasOwnProperty.call(palette,c);
const has=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
const mark=source=>/^\s*yaml\b/.test(source.replace(/^\s*---[ \t]*\r?\n[^]*?\n[ \t]*---[ \t]*\r?\n/,'').replace(/^(?:[ \t]*%%.*(?:\r?\n|$)|\s+)*/,''))?'# %% orbfin ':'%% orbfin ';
const isAnnotationType=t=>has(annotationSpec,t);
const splitLines=s=>s.split(/\r\n?|\n/);
const lineEnd=s=>s.match(/\r\n?|\n/)?.[0]??'\n';

// Read one statement. Throws an Error with a plain message.
function readStatement(text) {
  let p=0;
  const fail=m=>{throw new Error(m)};
  const space=()=>{while(p<text.length&&/\s/.test(text[p]))p++};
  const take=re=>{re.lastIndex=p;const m=re.exec(text);if(!m)return '';p=re.lastIndex;return m[0]};
  const comment=()=>text.startsWith('//',p);
  function string(){
    const s=take(/"(?:\\.|[^"\\])*"/y)||fail('Close the text with a straight double quote (").');
    try{return JSON.parse(s)}catch{fail('Invalid escape sequence in the text.')}
  }
  function target(){
    space();
    let out='';
    for(;;){
      if(text[p]==='"'){
        const name=string();
        if(!name.trim())fail('Name the target.');
        out+=JSON.stringify(name)+take(/#[1-9]\d*/y);
        const arrow=take(/->/y);
        if(!arrow)return out;
        out+=arrow;
      }else{
        // An id may hold almost anything. It also covers a whole from->to.
        const word=take(/(?:(?!\/\/)[^\s"])+/y);
        out+=word;
        if(!word||!word.endsWith('->')||text[p]!=='"')return word?out:fail('Name the target.');
      }
    }
  }
  function value(depth=0){
    space();
    if(text[p]==='"')return string();
    if(text[p]==='['){
      if(depth)fail('Use a pair such as [40,-20].');
      p++;const a=[];
      for(;;){
        a.push(value(1));space();
        if(text[p]!==',')break;
        p++;
      }
      if(text[p++]!==']')fail('Close the pair with ].');
      return a;
    }
    const v=take(/(?:(?!\/\/)[^\s,[\]"=])+/y)||fail('Missing value.');
    return /^-?(?:\d+\.?\d*|\.\d+)$/.test(v)?Number(v):v;
  }
  space();
  const item=text.slice(p).match(/^([^\s":=]+)\s*:(?=\s|$)\s*(\S*)/);
  const out={};
  let spec=null;
  if(item){
    [,out.id,out.type]=item;p+=item[0].length;
    if(!/^[A-Za-z_]\w*$/.test(out.id))fail('Use an ASCII id for an annotation, such as note1.');
    if(!isAnnotationType(out.type))fail('Unknown annotation '+(out.type||'type')+'. Use note, badge, frame or image.');
    spec=annotationSpec[out.type];space();
    if(text[p]==='"')out.text=string();
  }else out.target=target();
  for(space();p<text.length&&!comment();space()){
    const k=take(/[A-Za-z_]\w*/y)||fail('Unexpected '+text.slice(p).split(/\s/)[0]+'.');
    if(k!=='id'&&k!=='type'&&k!=='target'&&has(out,k))fail('Duplicate '+k+'.');
    if(spec&&(k==='labels'||k==='shows')){
      if(k!==spec.verb)fail(out.type+' uses '+spec.verb+'.');
      out[k]=target();continue;
    }
    if(!(spec?spec.keys:partKeys).includes(k))fail('Unknown property '+k+'.');
    space();
    if(text[p]==='='){p++;out[k]=value()}
    else if(k==='dashed')out[k]=true;
    else fail('Use '+k+'=value.');
    if(k==='dashed'&&['true','false'].includes(out[k]))out[k]=out[k]==='true';
  }
  return {statement:out,comment:text.slice(p)};
}
function checkStatement(o,onImage=true) {
  if(o.type){
    const verb=annotationSpec[o.type].verb;
    if(!o[verb])return o.type+' needs '+verb+' and a target.';
    if(o[verb]===o.id)return 'An annotation cannot refer to itself.';
    return annotationError(o,colorOK,onImage);
  }
  if(!partKeys.some(k=>o[k]!==undefined))return 'Add move, icon or image after the target.';
  if(o.move!==undefined&&!pairOf(o.move,Number.isFinite))return 'Use move=[dx,dy].';
  if(o.icon!==undefined&&typeof o.icon!=='string')return 'Use icon=name.';
  if(o.image!==undefined&&typeof o.image!=='string')return 'Use image="asset".';
  if(o.icon&&o.image)return 'Choose either icon or image.';
  return '';
}
// The canonical form. Property order follows Orbfin's own formatter.
function writeStatement(o) {
  const value=(k,v)=>['src','alt','image'].includes(k)?JSON.stringify(v):Array.isArray(v)?'['+v.join(',')+']':String(v);
  const keys=o.type?annotationSpec[o.type].keys:partKeys;
  const row=o.type?[o.id+':',o.type]:[o.target];
  if(o.text!==undefined)row.push(JSON.stringify(o.text));
  if(o.src!==undefined)row.push('src='+value('src',o.src));
  if(o.type)row.push(annotationSpec[o.type].verb,o[annotationSpec[o.type].verb]);
  for(const k of keys){
    if(k==='src'||o[k]===undefined||o[k]===null||o[k]===false)continue;
    row.push(o[k]===true?k:k+'='+value(k,o[k]));
  }
  return row.join(' ');
}
const problem=(code,message,more={})=>({code,message,...more});

function parse(source) {
  if(typeof source!=='string')throw new TypeError('Pass a Mermaid source string.');
  const parts=[],items=[],problems=[],body=[],marks=new Map(),seen=new Set();
  for(const [i,raw] of splitLines(source).entries()){
    const m=raw.match(linePattern);
    if(!m){body.push(raw);continue}
    const line=i+1;
    try{
      const {statement:o,comment}=readStatement(m[2]);
      const image=items.find(q=>q.id===o.labels)?.type==='image';
      // A frame may name an image that is declared further down.
      const msg=checkStatement(o,image||o.type==='frame');
      if(msg)throw new Error(msg);
      const key=o.type?'id '+o.id:'target '+canonicalTarget(o.target);
      if(seen.has(key))throw Object.assign(new Error('Duplicate '+key+'.'),{code:'duplicate'});
      seen.add(key);(o.type?items:parts).push(o);marks.set(o,{line,indent:m[1],comment});
    }catch(e){problems.push(problem(e.code??'syntax',e.message,{line}))}
  }
  for(const n of items)if(n.type==='frame'&&items.find(q=>q.id===n.labels)?.type!=='image'){
    const msg=annotationError(n,colorOK,false);
    if(msg)problems.push(problem('syntax',msg,{line:marks.get(n).line,id:n.id}));
  }
  return {parts,items,problems,body:body.join('\n'),marks};
}
// a->b and a->b#1 name the same connector.
const canonicalTarget=t=>t.replace(/#1$/,'');
// The names at both ends of a connector, and its number. Other targets have
// one end. An arrow inside quotes belongs to the text.
function targetEnds(t) {
  const out=[''];
  for(const q of t.match(/"(?:\\.|[^"\\])*"|->|[^"-]+|-|"/g)??[])q==='->'?out.push(''):out[out.length-1]+=q;
  if(out.length<2)return {ends:out,number:''};
  const number=out.at(-1).match(/#\d+$/)?.[0]??'';
  out.push(out.pop().slice(0,-number.length||undefined));
  return {ends:out,number};
}
const strip=source=>parse(source).body;
// The meaning of the annotations in the form that Orbfin.describe returns.
const describe=source=>parse(source).items.map(n=>{
  const {verb}=annotationSpec[n.type];
  return {id:n.id,type:n.type,...(n.text?{text:n.text}:{}),kind:verb,to:n[verb],...(n.at?{at:n.at}:{}),...(n.offset?{offset:n.offset}:{})};
});

// ---- Edits. Each returns a new source and touches only its own line. ----
function rewrite(source,o,next) {
  const rows=source.split(/(\r\n?|\n)/),{line,indent,comment}=o,at=2*(line-1);
  if(next)rows[at]=indent+'%% orbfin '+next+(comment?' '+comment:'');
  else if(at)rows.splice(at-1,2);
  else rows.splice(0,2);
  return rows.join('');
}
function append(source,text) {
  const eol=lineEnd(source),tail=source.match(/\s*$/)[0];
  return source.slice(0,source.length-tail.length)+eol+mark(source)+text+(/[\r\n]/.test(tail)?eol:'');
}
function merge(o,props,keys) {
  const next={...o};
  for(const [k,v] of Object.entries(props)){
    if(!keys.includes(k))throw new Error('Cannot set '+k+'.');
    if(v===null||v===undefined)delete next[k];else next[k]=v;
  }
  return next;
}
// Adjust a Mermaid part. null removes a property, and the last one the line.
function setPart(source,target,props) {
  const doc=parse(source),old=doc.parts.find(q=>canonicalTarget(q.target)===canonicalTarget(target));
  const next=merge(old??{target},props,partKeys);
  if(!partKeys.some(k=>next[k]!==undefined))return old?rewrite(source,doc.marks.get(old),null):source;
  verify(next);
  return old?rewrite(source,doc.marks.get(old),writeStatement(next)):append(source,writeStatement(next));
}
function verify(o,onImage=true) {
  const msg=checkStatement(o,onImage);
  if(msg)throw new Error(msg);
  const back=readStatement(writeStatement(o)).statement;
  if((back.target??back.id)!==(o.target??o.id))throw new Error('Check the name of the target.');
}
function add(source,item) {
  const doc=parse(source);
  if(!isAnnotationType(item?.type))throw new Error('Use note, badge, frame or image.');
  const stem={note:'note',badge:'num',frame:'mark',image:'img'}[item.type];
  let id=item.id,i=1;
  // Skip ids that occur anywhere, including Mermaid ids.
  if(!id){while(new RegExp('\\b'+stem+i+'\\b').test(source))i++;id=stem+i}
  if(doc.items.some(q=>q.id===id))throw new Error('Duplicate id '+id+'.');
  const spec=annotationSpec[item.type],n=merge({id,type:item.type},Object.fromEntries(Object.entries(item).filter(([k])=>k!=='id'&&k!=='type')),['text',spec.verb,...spec.keys]);
  verify(n,doc.items.some(q=>q.id===n.labels&&q.type==='image'));
  return {source:append(source,writeStatement(n)),id};
}
function setItem(source,id,props) {
  const doc=parse(source),old=doc.items.find(q=>q.id===id);
  if(!old)throw new Error('No annotation has the id '+id+'.');
  const spec=annotationSpec[old.type],next=merge(old,props,['text',spec.verb,...spec.keys]);
  verify(next,doc.items.some(q=>q.id===next.labels&&q.type==='image'));
  return rewrite(source,doc.marks.get(old),writeStatement(next));
}
const pointsTo=(t,name)=>{
  if(canonicalTarget(t)===canonicalTarget(name))return true;
  const {ends}=targetEnds(t);
  return ends.length>1&&ends.some(e=>canonicalTarget(e)===canonicalTarget(name));
};
// Remove an annotation, or everything attached to a deleted Mermaid part.
function remove(source,name) {
  const doc=parse(source),gone=new Set(doc.items.filter(q=>q.id===name)),names=[name];
  const lines=doc.parts.filter(q=>pointsTo(q.target,name));
  while(names.length){
    const t=names.pop();
    for(const q of doc.items)if(!gone.has(q)&&pointsTo(q[annotationSpec[q.type].verb],t)){gone.add(q);names.push(q.id)}
  }
  let out=source;
  for(const o of [...lines,...gone].map(q=>doc.marks.get(q)).sort((a,b)=>b.line-a.line))out=rewrite(out,o,null);
  return out;
}
// Follow a renamed Mermaid part. Connectors that end at it are included.
function rename(source,from,to) {
  const doc=parse(source);let out=source;
  const swap=t=>{
    if(canonicalTarget(t)===canonicalTarget(from))return to;
    if(!pointsTo(t,from))return t;
    const {ends,number}=targetEnds(t);
    return ends.map(s=>canonicalTarget(s)===canonicalTarget(from)?to:s).join('->')+number;
  };
  for(const q of [...doc.parts,...doc.items]){
    const key=q.type?annotationSpec[q.type].verb:'target',t=swap(q[key]);
    if(t!==q[key])out=rewrite(out,doc.marks.get(q),writeStatement({...q,[key]:t}));
  }
  return out;
}

// Find the parts of a rendered Mermaid diagram. This file and
// mermaid-kinds.inc.js are the only ones that know how Mermaid writes its SVG.
// Two generations are supported:
//   13  data-ast="n:judge", "e:a>b#2", "slice:Scratch" name parts directly
//   12  ids such as <svg id>-flowchart-judge-1 and L_judge_ok_0, classes, and
//       data-from / data-to on messages
// Read both without looking at a version number. When neither matches, the
// caller reports it instead of dropping annotations silently.
//
// A part is named after its id in the source. A part without one is named
// after its text. Names must come out the same in every version, so an id that
// only one version reveals is not used.
const contourTags='rect,circle,ellipse,polygon,path';
const plain=s=>s.replace(/\s+/g,'');
const tidy=s=>s.replace(/\s+/g,' ').trim();
const ast=(el,kind)=>{const v=el.getAttribute('data-ast');return v?.startsWith(kind+':')?v.slice(kind.length+1):null};
const quoted=s=>JSON.stringify(tidy(s));
// An id that cannot stand alone in a line is written in quotes.
const nameOf=id=>id==null?null:/^[^\s"]+$/.test(id)&&!/->|\/\/|^->|:$/.test(id)?id:quoted(id);

function scan(svg,source='') {
  const role=svg.getAttribute('aria-roledescription')||'';
  let kind=Object.keys(diagramKinds).find(k=>diagramKinds[k].role.test(role))??null;
  // Version 13 calls swimlanes a flowchart.
  if(kind==='flowchart'&&svg.querySelector('g.cluster.swimlane'))kind='swimlane';
  const out={kind,role,nodes:[],clusters:[],edges:[],texts:[],loose:[]};
  if(kind)diagramKinds[kind].scan(svg,out,kind,source);
  return out;
}
const part=(type,target,el,labels,more={})=>{
  labels=labels.filter(l=>l?.textContent.trim());
  const name=more.name??labels.map(l=>l.textContent).join('');
  return {type,target,el,labels,...more,label:plain(name),name:tidy(name)};
};
// Version 13 draws arrowheads as shapes of their own, inside the group of the
// connector or right after its line.
function markersOf(el,path) {
  if(el!==path)return [...el.querySelectorAll('.marker,path')].filter(m=>m!==path&&!m.parentNode.closest('.marker'));
  const out=[];
  for(let m=el.nextElementSibling;m?.matches('.marker');m=m.nextElementSibling)out.push(m);
  return out;
}
const contourOf=el=>el.matches(contourTags)?el:el.querySelector(contourTags);

// Give every part its name. Runs after the ends of the connectors are known.
function nameParts(svg,out) {
  const boxes=[...out.nodes,...out.clusters];
  const end=(p,own)=>own??(p?p.alias??p.target:null);
  const number=()=>{
    // Connectors between the same pair count in source order: a->b, a->b#2.
    const count=new Map();
    for(const e of out.edges){
      if(e.from==null||e.to==null)continue;
      const pair=e.from+'->'+e.to,k=(count.get(pair)||0)+1;
      count.set(pair,k);e.target=pair+(k>1?'#'+k:'');
    }
  };
  // Text on screen is a target too. Named parts come first, then anything else.
  const named=[...boxes,...out.edges].filter(p=>p.label);
  const known=new Set(named.flatMap(p=>p.labels)),loose=out.texts;
  out.texts=named.map(p=>({text:p.label,part:p}));
  const seen=new Map();
  for(const t of out.texts){
    const k=(seen.get(t.text)||0)+1;seen.set(t.text,k);
    if(t.part.target===null&&t.part.type!=='edge')t.part.target=quoted(t.part.name)+(k>1?'#'+k:'');
  }
  // Several parts may share one word, such as the start [*] of every state.
  const words=new Map();
  for(const p of boxes)if(p.alias){
    const k=(words.get(p.alias)||0)+1;words.set(p.alias,k);p.target=p.alias+(k>1?'#'+k:'');
  }
  for(const e of out.edges){e.from=end(e.a,e.from);e.to=end(e.b,e.to)}
  number();
  const taken=new Set(known);
  const inside=el=>{for(let e=el;e&&e!==svg;e=e.parentNode)if(taken.has(e))return true;return false};
  const add=el=>{const text=plain(el.textContent);if(text){out.texts.push({text,el});taken.add(el)}};
  loose.forEach(add);
  for(const el of svg.querySelectorAll('text,foreignObject')){
    if(el.closest('defs')||el.closest('.actor-bottom,.zenuml-participant-bottom')||inside(el))continue;
    if(named.some(p=>p.labels.some(l=>el.contains(l))))continue;
    if(el.tagName==='foreignObject'?el.closest('text'):el.closest('switch')?.querySelector('foreignObject'))continue;
    add(el);
  }
}

// Which two parts does a connector join, according to its id?
//   sep  what stands between the two ids. An id may contain it as well, so
//        several readings can fit. The drawn ends decide between them.
function pairsIn(s,sep,byRaw) {
  const fits=[];
  for(let i=s.indexOf(sep);i>=0;i=s.indexOf(sep,i+1)){
    const a=byRaw.get(s.slice(0,i)),b=byRaw.get(s.slice(i+sep.length));
    if(a&&b)fits.push([a,b]);
  }
  return fits;
}
const relationOf=el=>el.getAttribute('data-ast')?.match(/^(?:e|edge|rel|relation|link):(.*?)(?:[#@]\d+)?$/)?.[1];
const pairOfAst=(s,byRaw)=>{const f=pairsIn(s,'->',byRaw);return f.length?f:pairsIn(s,'>',byRaw)};
const rawMap=out=>new Map([...out.clusters,...out.nodes].filter(p=>p.raw!=null).map(p=>[p.raw,p]));
const bareId=(svg,s)=>svg.id&&s.startsWith(svg.id+'-')?s.slice(svg.id.length+1):s;

// Diagrams that share the graph renderer: g.node, g.cluster and .edgePaths.
// Options: id reads the raw id in version 12, title finds the name of a node.
// link finds "a<sep>b" in the id of a connector, or null when it says nothing,
// and ends finds the raw id in each of the two.
function scanGraph(svg,out,kind,o={}) {
  const rawOf=(el,re)=>{
    const direct=el.getAttribute('data-usecase-id')??el.getAttribute('data-id');
    if(direct!==null)return direct;
    const id=bareId(svg,el.id);
    return re?id.match(re)?.[1]:id;
  };
  for(const el of svg.querySelectorAll(o.nodes??'g.node')){
    const raw=rawOf(el,o.id);
    if(!raw)continue;
    const composite=el.querySelector(':scope > .composite');
    const labels=o.title?[o.title(el)].flat():[...el.querySelectorAll('.label,:scope > text')].slice(0,1);
    if(composite)out.clusters.push(part('group',nameOf(raw),el,labels,{shape:composite,raw}));
    else out.nodes.push(part('node',nameOf(raw),el,labels,{shape:contourOf(el),raw,...o.more?.(el,raw)}));
  }
  for(const el of svg.querySelectorAll('g.cluster,g.statediagram-cluster')){
    const raw=el.getAttribute('data-usecase-id')??el.getAttribute('data-id')??bareId(svg,el.id),frame=el.querySelector('rect');
    const label=el.querySelector('.cluster-label');
    // Version 12 names an unnamed boundary "element" and version 13 "_____".
    const unnamed=kind==='usecase'&&/^(?:_+|element(?:[-_]?\d+)?)$/.test(raw);
    if(raw&&frame)out.clusters.push(part('group',unnamed?null:nameOf(raw),el,[label],
      {shape:frame,raw,rects:[...el.querySelectorAll('rect')].filter(r=>!label?.contains(r))}));
  }
  const byRaw=rawMap(out);
  const labels=[...svg.querySelectorAll('.edgeLabel')].filter(l=>l.tagName==='g'&&!l.parentNode.closest('.edgeLabel'));
  const terminals=[...svg.querySelectorAll('.edgeTerminals')].filter(t=>t.tagName==='g'&&t.textContent.trim());
  const rows=[...svg.querySelectorAll(o.edges??'.edgePaths [data-id]')].filter(e=>e.tagName==='path'||e.tagName==='g');
  rows.forEach((el,order)=>{
    const paths=el.tagName==='path'?[el]:[...el.querySelectorAll('path')];
    const path=paths.find(p=>!p.matches('.marker'));
    if(!path)return;
    const id=bareId(svg,el.getAttribute('data-id')??bareId(svg,el.id)),given=relationOf(el);
    const [,stem,serial]=(o.link===undefined?/^(?:L|id)_(.+)_(\d+)$/:o.link)?.exec(id)??[];
    const fits=given!=null?pairOfAst(o.state?given.replace(/(?:([^>]*)\/)?\[\*\](start|end)/g,(m,at,s)=>(at??'root')+'_'+s):given,byRaw):
      stem==null?[]:pairsIn(stem,o.sep??'_',o.ends?{get:q=>byRaw.get(q.match(o.ends)?.[1])}:byRaw);
    const label=labels.find(l=>bareId(svg,l.getAttribute('data-id')??l.querySelector('[data-id]')?.getAttribute('data-id')??'')===id);
    out.edges.push(part('edge',null,el,[label],{path,markers:markersOf(el,path),fits,serial:Number(serial??id.match(/^edge-?(\d+)$/)?.[1]??order),id,
      ends:terminals.filter(t=>bareId(svg,t.getAttribute('data-id')??'')===id).flatMap(t=>[...t.querySelectorAll('text')])}));
  });
  // Version 12 does not say which connector a multiplicity belongs to.
  out.loose=terminals.filter(t=>!t.getAttribute('data-id'));
  out.edges.sort((a,b)=>a.serial-b.serial);
}

function scanSequence(svg,out) {
  const heads=[...svg.querySelectorAll('.participant[data-id],[data-et="participant"][data-id],.zenuml-participant[data-id]')];
  for(const el of heads){
    const raw=ast(el,'p')??el.getAttribute('data-id'),head=el.querySelector('.actor-top')?.closest('g')??el.querySelector('.zenuml-participant-top')??el;
    if(out.nodes.some(n=>n.raw===raw))continue;
    out.nodes.push(part('node',nameOf(raw),head,[...head.querySelectorAll('text')],{shape:contourOf(head),raw}));
  }
  // Version 12 lists the text before its line. Version 13 groups the two.
  let texts=[];
  for(const el of svg.querySelectorAll('.messageText,[data-et="message"],g.message,g.zenuml-message')){
    if(el.matches('.messageText')){if(!el.closest('g.message'))texts.push(el);continue}
    const group=el.matches('g'),m=ast(el,'m')?.replace(/#\d+$/,'').split('>');
    const path=group?el.querySelector('line,path'):el;
    if(path)out.edges.push(part('edge',null,el,group?[...el.querySelectorAll('.messageText,.zenuml-message-label')]:texts,
      {path,markers:[],from:nameOf(m?.[0]??el.getAttribute('data-from')),to:nameOf(m?.[1]??el.getAttribute('data-to'))}));
    texts=[];
  }
  for(const el of svg.querySelectorAll('[data-et="note"],.notes > g'))out.texts.push(el);
}

// One entry for each diagram type of Mermaid.
//   role   the start of aria-roledescription
//   move   positions are free, so a part may be moved. Elsewhere a position
//          stands for an order, a date or a value and stays where it is.
//   scan   collect nodes, clusters and connectors
//   stretch  connectors keep their curve and only follow their ends
//   direct   connectors are straight from one part to the other
// A shape that is not a box, such as a slice of a pie, sets pin. A leader then
// ends on the shape itself instead of the edge of its bounding box.
const all=(root,css)=>[...root.querySelectorAll(css)];
const node=(out,target,el,labels,more={})=>{if(el)out.nodes.push(part('node',target,el,labels,{shape:contourOf(el),...more}))};
const group=(out,target,el,labels,more={})=>{if(el)out.clusters.push(part('group',target,el,labels,{shape:el,...more}))};
const wire=(out,path,labels=[],more={})=>out.edges.push(part('edge',null,path,labels,{path,markers:[],ends:[],fits:[],...more}));
const nextOf=(el,css)=>{for(let e=el.nextElementSibling;e;e=e.nextElementSibling)if(e.matches(css))return e;return null};
const graph=o=>({move:true,scan:(svg,out,kind)=>scanGraph(svg,out,kind,o)});
const direct='.label,:scope > text';

const diagramKinds={
  swimlane:{role:/^swimlane/,scan:(svg,out,kind)=>scanGraph(svg,out,kind,{id:/^flowchart-(.+)-\d+$/})},
  flowchart:{role:/^flowchart/,...graph({id:/^flowchart-(.+)-\d+$/})},
  agentflow:{role:/^agentflow/,...graph({id:/^agentflow-(.+)-\d+$/})},
  sequence:{role:/^sequence/,scan:scanSequence},
  zenuml:{role:/^zenuml/,scan:scanSequence},
  class:{role:/^class/,move:true,scan(svg,out,kind){
    scanGraph(svg,out,kind,{id:/^classId-(.+)-\d+$/,title:el=>{const t=all(el,'.label-group,.title');return t.length?t:all(el,direct).slice(0,1)}});
    for(const n of out.nodes)out.texts.push(...all(n.el,'.member,.members-group > .label,.methods-group > .label'));
  }},
  state:{role:/^state/,move:true,scan(svg,out,kind){
    scanGraph(svg,out,kind,{id:/^state-(.+)-\d+$/,state:true,link:null,more:(el,raw)=>
      // The source writes [*] for both ends. Notes have no id at all.
      /_(?:start|end)$/.test(raw)&&el.querySelector('.state-start,.state-end,circle,.outer-path')&&!el.textContent.trim()?{alias:'[*]'}:
      el.matches('.statediagram-note')?{target:null}:{}});
    const rank=n=>n.raw==='root_start'?0:n.raw==='root_end'?1:2;
    out.nodes=out.nodes.map((n,i)=>[rank(n),i,n]).sort((a,b)=>a[0]-b[0]||a[1]-b[1]).map(q=>q[2]);
  }},
  er:{role:/^er$/,...graph({id:/^entity-(.+)-\d+$/,title:el=>el.querySelector('.name')??el.querySelector(direct),link:/^id_(entity-.+-\d+_entity-.+-\d+)_(\d+)$/,ends:/^entity-(.+)-\d+$/})},
  usecase:{role:/^usecase/,...graph({id:/^usecase-(.+)$/,link:null,more:el=>el.matches('.usecase-actor')?{flat:true}:{}})},
  requirement:{role:/^requirement/,...graph({link:/^(.+)-(\d+)$/,sep:'-',title:el=>all(el,'.label').find(l=>!/^<</.test(l.textContent.trim()))})},
  block:{role:/^block/,...graph({link:/^\d+-(.+)$/,sep:'-',edges:'.block > path.flowchart-link'})},
  c4:{role:/^c4/i,move:true,direct:true,scan(svg,out,kind){
    scanGraph(svg,out,kind,{title:el=>el.querySelector('.c4-name'),more:el=>el.matches('.c4-person,.c4-external_person')?{flat:true}:{}});
    // Version 12 lists each line and then its captions, without a group.
    const boundaries=all(svg,'.c4-boundary');
    for(const g of boundaries)group(out,null,g,[g.querySelector('.c4-boundary-label')],{shape:g.querySelector('rect'),titles:[...g.children].slice(1),raw:g.getAttribute('data-id')});
    if(!boundaries.length)for(const r of all(svg,'g > rect'))if(!r.closest('.node,.edgeLabel')&&r.parentNode.querySelector(':scope > text')&&!r.parentNode.querySelector(':scope > line,:scope > path'))
      group(out,null,r.parentNode,[r.parentNode.querySelector(':scope > text')],{shape:r,titles:[...r.parentNode.children].filter(e=>e!==r)});
    const byRaw=rawMap(out);
    for(const el of all(svg,'.c4-rel'))wire(out,el,[el.parentNode.querySelector('.edgeLabel')],{markers:markersOf(el,el),fits:pairOfAst(relationOf(el)??'',byRaw)});
    if(!out.edges.length)for(const el of all(svg,'g > line,g > path'))if(!el.closest('.node,defs,marker,symbol')&&!el.closest('.c4-boundary')){
      const labels=[];
      for(let t=el.nextElementSibling;t?.tagName==='text';t=t.nextElementSibling)labels.push(t);
      wire(out,el,labels);
    }
  }},
  architecture:{role:/^architecture/,move:true,scan(svg,out){
    const raw=(el,k)=>el?.getAttribute('data-id')?.replace(k+':','')??bareId(svg,el?.id??'').replace(new RegExp('^(?:'+k+'|node)-'),'');
    for(const el of all(svg,'.architecture-service')){
      const id=raw(el,'service'),label=all(el,'text').find(t=>t.closest('svg')===svg);
      // The icon carries the connectors. The name stands below it.
      const icon=el.querySelector('svg rect')??all(el,'rect').find(r=>r.getAttribute('width')>=40)??el.querySelector('path');
      node(out,nameOf(id),el,[label],{shape:icon,raw:id,within:true});
    }
    for(const el of all(svg,'.architecture-junction')){
      const id=raw(el.hasAttribute('data-id')?el:el.querySelector('[id]'),'junction');
      if(id)node(out,nameOf(id),el,[],{raw:id,dot:true});
    }
    for(const r of all(svg,'.architecture-groups rect.node-bkg')){
      const g=r.closest('.architecture-group'),id=raw(g??r,'group'),after=g?null:r.nextElementSibling;
      const titles=g?[...g.children].filter(e=>e!==r):after?.tagName==='g'?[after]:[];
      group(out,nameOf(id),g??r,[titles.flatMap(t=>t.tagName==='text'?[t]:all(t,'text')).find(t=>t.closest('svg')===svg)],{shape:r,rects:[r],titles,raw:id});
    }
    const byRaw=rawMap(out);
    for(const el of all(svg,'.architecture-edges path.edge')){
      const id=bareId(svg,el.id).match(/^L_(.+)_\d+$/)?.[1],given=relationOf(el);
      const label=[...el.parentNode.children].find(e=>e.tagName==='g'&&e.textContent.trim());
      wire(out,el,[label],{markers:all(el.parentNode,':scope > .arrow'),fits:given!=null?pairOfAst(given,byRaw):id?pairsIn(id,'_',byRaw):[]});
    }
  }},
  mindmap:{role:/^mindmap/,move:true,stretch:true,scan(svg,out){
    for(const el of all(svg,'g.mindmap-node'))node(out,null,el,[el.querySelector('.mindmap-node-label')??el.querySelector('.label')],{raw:bareId(svg,el.id).match(/^node_(\d+)$/)?.[1]});
    const byRaw=rawMap(out);
    for(const el of all(svg,'.edgePaths path[data-id],.mindmap-edges path.edge')){
      const id=el.getAttribute('data-id').match(/^edge_(\d+_\d+)$/)?.[1];
      wire(out,el,[],{fits:id?pairsIn(id,'_',byRaw):[]});
    }
  }},
  kanban:{role:/^kanban/,scan(svg,out){
    const raw=el=>el.getAttribute('data-id')?.replace(/^n:/,'')??bareId(svg,el.id);
    for(const el of all(svg,'.items g.node'))node(out,nameOf(raw(el)),el,[el.querySelector('.label')]);
    for(const el of all(svg,'.sections g.cluster'))group(out,nameOf(raw(el)),el,[el.querySelector('.cluster-label')],{shape:el.querySelector('rect')});
  }},
  eventmodeling:{role:/^eventmodeling/,scan(svg,out){
    for(const el of all(svg,'g.em-box')){
      node(out,null,el,[el.querySelector('b')??el.querySelector('text')]);
      out.texts.push(...all(el,'code'));
    }
    for(const el of all(svg,'g.em-swimlane'))group(out,null,el,[el.querySelector('text')],{shape:el.querySelector('rect')});
    for(const el of all(svg,'path.em-relation'))wire(out,el);
  }},
  packet:{role:/^packet/,scan(svg,out){
    for(const el of all(svg,'.packetBlock'))node(out,null,el,[nextOf(el,'.packetLabel')]);
  }},
  railroad:{role:/^railroad/,scan(svg,out){
    for(const el of all(svg,'.railroad-terminal,.railroad-nonterminal,.railroad-special'))node(out,null,el,[el.querySelector('text')]);
    for(const el of all(svg,'g.railroad-rule')){
      const label=el.querySelector('.railroad-rule-name');
      group(out,null,el,[label],{name:(label?.textContent??'').replace(/\s*(?:::=|=|<-)?\s*$/,'')});
    }
  }},
  treeview:{role:/^treeview/i,scan(svg,out){
    for(const el of all(svg,'.treeView-node-label'))node(out,null,el,[el],{shape:null});
  }},
  json:{role:/^(?:json|yaml)/,scan(svg,out){
    // A row is named by its path. A box repeats the key it belongs to.
    for(const el of all(svg,'g.json-row'))node(out,nameOf(el.getAttribute('data-id')),el,[el.querySelector('.json-key')]);
    for(const el of all(svg,'g.json-box')){
      const id=el.getAttribute('data-id');
      group(out,id==='$'?'$':null,el,[el.querySelector('.json-header')],{shape:el.querySelector('.json-box-outline')});
    }
  }},
  gantt:{role:/^gantt/,scan(svg,out){
    for(const el of all(svg,'rect.task')){
      const id=el.getAttribute('data-id')??bareId(svg,el.id);
      const label=svg.ownerDocument.getElementById(el.id&&el.id+'-text')??all(svg,'text.taskText,text.taskTextOutsideRight,text.taskTextOutsideLeft').find(t=>t.getAttribute('data-id')===id);
      // Mermaid numbers a task without an id by itself.
      node(out,/^task\d+$/.test(id)&&label?null:nameOf(id),el,[label],{turned:el.matches('.milestone')});
    }
  }},
  timeline:{role:/^timeline/,scan(svg,out){
    const wrapped=el=>el.closest('.taskWrapper,.eventWrapper');
    for(const el of all(svg,'.timeline-node').sort((a,b)=>!!wrapped(a)-!!wrapped(b)))node(out,null,el,[el.querySelector('text')]);
  }},
  journey:{role:/^journey/,scan(svg,out){
    const label=el=>el.parentNode.querySelector(':scope > .task-label,:scope > .section-label')??nextOf(el,'switch')?.querySelector('foreignObject,text')??nextOf(el,'text');
    for(const el of all(svg,'rect.task,g.task > rect'))node(out,null,el,[label(el)]);
    for(const el of all(svg,'rect.journey-section,g.journey-section > rect'))group(out,null,el,[label(el)]);
  }},
  gitgraph:{role:/^gitgraph/i,scan(svg,out){
    const labels=all(svg,'.commit-labels .commit-label');
    let last=null,order=0;
    for(const el of all(svg,'.commit-bullets .commit')){
      const g=el.closest('.commit-bullet'),id=g?.getAttribute('data-id')??el.getAttribute('class').match(/^commit (?:commit-\S+ )*(.+?) commit(?:\d|-)/)?.[1];
      if(!id||id===last)continue;
      last=id;order++;
      // An omitted id is random, so count: commit#3 is the third commit.
      const auto=/^\d+-[0-9a-f]{7}$/.test(id),label=labels.find(t=>t.textContent.trim()===id);
      node(out,auto?'commit'+(order>1?'#'+order:''):nameOf(id),g??el,[label]);
    }
    for(const el of all(svg,'.branchLabelBkg')){
      const label=nextOf(el,'.branchLabel');
      node(out,nameOf(tidy(label?.textContent??'')||'branch'),el,[label]);
    }
    for(const el of all(svg,'.commit-arrows path.arrow'))wire(out,el);
  }},
  quadrant:{role:/^quadrant/,scan(svg,out){
    for(const el of all(svg,'g.data-point'))node(out,null,el,[el.querySelector('text')]);
    all(svg,'g.quadrant').forEach((el,i)=>group(out,'quadrant-'+(i+1),el,[el.querySelector('text')],{shape:el.querySelector('rect')}));
  }},
  ishikawa:{role:/^ishikawa/,scan(svg,out){
    for(const el of all(svg,'.ishikawa-head-group,.ishikawa-label-group,.ishikawa-sub-group > .ishikawa-label'))
      node(out,null,el,[el.matches('text')?el:el.querySelector('text')]);
  }},
  venn:{role:/^venn/,scan(svg,out){
    const areas=all(svg,'.venn-area'),sets=areas.filter(a=>a.matches('.venn-circle')).map(a=>a.getAttribute('data-venn-sets'));
    // The names of the sets are joined with _, which a name may contain too.
    const split=(s,from=0)=>{
      if(!s)return [];
      for(let i=0;i<sets.length;i++)if(s===sets[i]||s.startsWith(sets[i]+'_')){
        const rest=split(s.slice(sets[i].length+1));
        if(rest)return [i,...rest];
      }
      return null;
    };
    for(const el of areas){
      const own=el.getAttribute('data-venn-sets'),ids=split(own);
      node(out,el.matches('.venn-circle')||!ids?nameOf(own):nameOf(ids.sort((a,b)=>a-b).map(i=>sets[i]).join(',')),el,[el.querySelector('text')],{shape:el.querySelector('path'),pin:'area'});
    }
  }},
  wardley:{role:/^wardley/,scan(svg,out){
    for(const el of all(svg,'.wardley-node')){
      const dot=all(el,'circle,rect').at(-1);
      node(out,null,el,[el.querySelector('.wardley-node-label')],{shape:dot??null,port:dot,raw:ast(el,'node')});
    }
    const byRaw=rawMap(out);
    for(const el of all(svg,'.wardley-link'))wire(out,el,[],{fits:pairOfAst(relationOf(el)??'',byRaw)});
  }},
  cynefin:{role:/^cynefin/,scan(svg,out){
    for(const el of all(svg,'.cynefin-items > g'))node(out,null,el,[el.querySelector('text')]);
    const labels=all(svg,'.cynefinDomainLabel');
    const names=['complex','complicated','chaotic','clear'];
    all(svg,'rect.cynefinDomain').forEach((el,i)=>group(out,el.getAttribute('data-id')??names[i],el,[labels[i]]));
    const middle=svg.querySelector('.cynefinConfusion');
    if(middle)group(out,'confusion',middle,[labels[4]]);
  }},
  pie:{role:/^pie/,scan(svg,out){
    const slices=all(svg,'.pieCircle'),fill=el=>el&&el.ownerDocument.defaultView.getComputedStyle(el).fill;
    for(const g of all(svg,'g.legend')){
      const text=g.querySelector('text'),id=g.getAttribute('data-id'),box=g.querySelector('rect');
      // Slices follow their size, not the source. Without an id, match colors.
      const i=slices.findIndex(s=>id!==null?s.getAttribute('data-id')===id:fill(s)===fill(box));
      const slice=i<0?null:slices.splice(i,1)[0];
      // A share below 1% is not drawn. Its entry in the legend stands for it.
      node(out,null,slice??g,[text],{name:text.textContent.replace(/\s*\[[^[\]]*\]\s*$/,''),...(slice?{pin:'area'}:{})});
    }
  }},
  xychart:{role:/^xychart/,scan(svg,out){
    // The categories are on whichever axis has one label for every bar.
    const axes=['.bottom-axis','.left-axis','.top-axis','.right-axis'].map(css=>all(svg,css+' .label text'));
    const count={bar:0,line:0};
    const series=all(svg,'.plot > g').filter(g=>/^(?:bar|line)-plot/.test(g.getAttribute('class')));
    const pointsOf=el=>[...(el.getAttribute('d')??'').matchAll(/[ML]\s*(-?[\d.]+(?:e-?\d+)?)[\s,]+(-?[\d.]+(?:e-?\d+)?)/gi)].map(m=>[+m[1],+m[2]]);
    for(const g of series){
      const line=g.getAttribute('class').startsWith('line'),path=line&&g.querySelector('path');
      const items=line?path?pointsOf(path).map(point=>({el:path,point})):[]:all(g,'rect').map(el=>({el}));
      const wide=new Set(items.map(q=>q.point?.[0]??Math.round(+q.el.getAttribute('x')))).size>1;
      const labels=axes.filter((a,i)=>a.length===items.length&&(items.length<2||wide===(i===0||i===2)))[0];
      items.forEach(({el,point},i)=>{
        const word=line?'line':'bar',k=++count[word];
        node(out,labels?null:word+(k>1?'#'+k:''),el,labels?[labels[i]]:[],point?{point,shape:null}:{});
      });
    }
  }},
  radar:{role:/^radar/,scan(svg,out){
    all(svg,'.radarLegendText').forEach((t,i)=>node(out,null,svg.querySelector('.radarCurve-'+i),[t],{pin:'line'}));
  }},
  sankey:{role:/^sankey/,scan(svg,out){
    const labels=all(svg,'.node-labels text');
    all(svg,'.nodes .node').forEach((el,i)=>{
      const raw=ast(el,'node'),text=labels[i]?.textContent??'';
      // The amount stands on a line of its own below the name.
      node(out,null,el,[labels[i]],{name:raw??text.split('\n')[0],raw});
    });
    const byRaw=rawMap(out);
    for(const el of all(svg,'.links .link'))wire(out,el.querySelector('path'),[],{fits:pairOfAst(relationOf(el)??'',byRaw)});
  }},
  treemap:{role:/^treemap/,scan(svg,out,kind,source){
    // A narrow box shows only the start of its name. Look for the one name in
    // the source that is not on the drawing.
    const shown=new Set(all(svg,'.treemapLabel,.treemapSectionLabel').map(t=>t.textContent.trim()));
    const hidden=[...source.matchAll(/^\s*"((?:\\.|[^"\\])*)"/gm)].map(m=>m[1]).filter(s=>!shown.has(s));
    const full=(el,label)=>{
      const text=label?.textContent.trim()??'',cut=text.match(/^(.*?)\s*(?:\.\.\.|…)$/),fits=cut?hidden.filter(s=>s.startsWith(cut[1])):[];
      return ast(el,'node')?.split('/').at(-1)??(fits.length===1?fits[0]:text);
    };
    for(const el of all(svg,'.treemapLeafGroup')){
      const label=el.querySelector('.treemapLabel');
      node(out,null,el,[label],{shape:el.querySelector('rect'),name:full(el,label)});
    }
    for(const el of all(svg,'g.treemapSection')){
      const label=el.querySelector('.treemapSectionLabel');
      if(label?.textContent.trim())group(out,null,el,[label],{shape:el.querySelector('rect.treemapSection'),name:full(el,label)});
    }
  }}
};

// Redraw connectors after a part has moved. Boxes are {x,y,w,h} with a center.
const sides={e:[1,0],w:[-1,0],s:[0,1],n:[0,-1]};
const fmt=n=>Math.round(n*100)/100;
const segmentBox=(a,b)=>({x:(a[0]+b[0])/2,y:(a[1]+b[1])/2,w:Math.abs(a[0]-b[0]),h:Math.abs(a[1]-b[1])});

// One right-angled path from side sa of a to side sb of b. oa and ob shift the
// ports along their sides. Returns the points and a cost.
function tracePath(e,sa,sb,oa,ob,scene) {
  // Parts that face each other closely leave less room for the first bend.
  const [fx,fy]=sides[sa],facing=sides[sb][0]===-fx&&sides[sb][1]===-fy;
  const room=(fx?fx*(e.b.now.x-e.a.now.x)-(e.a.now.w+e.b.now.w)/2:fy*(e.b.now.y-e.a.now.y)-(e.a.now.h+e.b.now.h)/2)-e.gap[0]-e.gap[1];
  const stub=facing&&room>8?Math.min(18,room/2):18;
  const port=(n,s,o,gap)=>{
    const [u,v]=sides[s];
    let x=n.now.x+u*n.now.w/2+(u?0:o),y=n.now.y+v*n.now.h/2+(u?o:0);
    const near=scene.contour(n,x,y,-u,-v);
    return {end:[near[0]+u*gap,near[1]+v*gap],out:[x+u*(gap+stub),y+v*(gap+stub)]};
  };
  const a=port(e.a,sa,oa,e.gap[0]),b=port(e.b,sb,ob,e.gap[1]),A=a.out,B=b.out;
  const mx=(A[0]+B[0])/2,my=(A[1]+B[1])/2;
  const detours=[];
  if(sa===sb){
    // Leave on the same side and pass clear of whatever stands in between.
    const across=sides[sa][0]?'y':'x',along=across==='x'?'y':'x',size={x:'w',y:'h'},sign=sides[sa][0]||sides[sa][1];
    const lo=Math.min(e.a.now[across],e.b.now[across]),hi=Math.max(e.a.now[across],e.b.now[across]);
    const between=scene.nodes.filter(n=>n.now[across]+n.now[size[across]]/2>lo&&n.now[across]-n.now[size[across]]/2<hi);
    const level=sign*Math.max(...between.map(n=>sign*n.now[along]+n.now[size[along]]/2))+sign*26+oa/2;
    detours.push(across==='x'?[[A[0],level],[B[0],level]]:[[level,A[1]],[level,B[1]]]);
  }
  let best=null;
  for(const via of [...detours,[],[[B[0],A[1]]],[[A[0],B[1]]],[[mx,A[1]],[mx,B[1]]],[[A[0],my],[B[0],my]]]){
    const p=[];let bad=0,cost=0;
    for(const q of [a.end,A,...via,B,b.end]){
      const last=p.at(-1),prev=p.at(-2);
      if(last&&Math.abs(last[0]-q[0])<.5&&Math.abs(last[1]-q[1])<.5)continue;
      if(prev){
        const u=[last[0]-prev[0],last[1]-prev[1]],v=[q[0]-last[0],q[1]-last[1]];
        if(Math.abs(u[0]*v[1]-u[1]*v[0])<.5){if(u[0]*v[0]+u[1]*v[1]<0)bad++;else p.pop()}
      }
      p.push(q);
    }
    for(let i=1;i<p.length;i++){
      const s=segmentBox(p[i-1],p[i]);
      if(s.w>.6&&s.h>.6)bad++;
      cost+=s.w+s.h;
      for(const n of scene.nodes){
        const own=n===e.a||n===e.b,air=own?-4:12;
        if(overlaps({...n.now,w:n.now.w+air,h:n.now.h+air},s))cost+=own?1500:700;
      }
      // Running on top of another connector would hide where each one leads.
      for(const line of scene.lines)for(let k=1;k<line.length;k++){
        const t=segmentBox(line[k-1],line[k]);
        if(s.w>s.h!==t.w>t.h)continue;
        const [near,size]=s.w>s.h?[Math.abs(s.y-t.y),(s.w+t.w)/2-Math.abs(s.x-t.x)]:[Math.abs(s.x-t.x),(s.h+t.h)/2-Math.abs(s.y-t.y)];
        if(near<6&&size>12)cost+=240;
      }
      for(const c of scene.clusters){
        if(c.titleNow&&overlaps(c.titleNow,s,4))cost+=260;
        if(c!==e.a&&c!==e.b&&!c.inner.includes(e.a)&&!c.inner.includes(e.b)&&overlaps(c.now,s))cost+=160;
      }
    }
    cost+=(p.length-2)*34+bad*4000;
    if(!best||cost<best.cost)best={points:p,cost};
  }
  return best;
}

// Choose sides, spread the ports of connectors that share a side, then trace.
function routeEdges(edges,scene) {
  const plans=new Map(),use=new Map();
  for(const e of edges){
    let best=null;
    for(const sa in sides)for(const sb in sides){
      const {cost}=tracePath(e,sa,sb,0,0,scene);
      if(!best||cost<best.cost)best={cost,sa,sb,oa:0,ob:0,na:1,nb:1};
    }
    plans.set(e,best);
    for(const [n,s,other,o,k] of [[e.a,best.sa,e.b,'oa','na'],[e.b,best.sb,e.a,'ob','nb']]){
      if(!use.has(n))use.set(n,{});
      (use.get(n)[s]??=[]).push({plan:best,n,o,k,at:sides[s][0]?other.now.y:other.now.x});
    }
  }
  for(const bySide of use.values())for(const [s,list] of Object.entries(bySide)){
    list.sort((p,q)=>p.at-q.at);
    const n=list[0].n,length=sides[s][0]?n.now.h:n.now.w;
    const step=Math.min(scene.pointed(n)?14:26,length/(list.length+1));
    list.forEach((q,i)=>{q.plan[q.o]=(i-(list.length-1)/2)*step;q.plan[q.k]=list.length});
  }
  const out=new Map();
  for(const [e,p] of plans){
    const [u,v]=sides[p.sa],[x,y]=sides[p.sb];
    if(u===-x&&v===-y){
      // Facing sides with a common span get one straight line.
      const axis=u?'y':'x',size=u?'h':'w',a=e.a.now,b=e.b.now;
      const lo=Math.max(a[axis]-a[size]/2,b[axis]-b[size]/2)+9,hi=Math.min(a[axis]+a[size]/2,b[axis]+b[size]/2)-9;
      const pa=scene.pointed(e.a),pb=scene.pointed(e.b);
      const at=p.na>1&&(!pb||p.nb>1)?a[axis]+p.oa:p.nb>1&&!pa?b[axis]+p.ob:pa&&p.na<2?a[axis]:pb&&p.nb<2?b[axis]:(lo+hi)/2;
      if(at>=lo&&at<=hi&&!(p.na>1&&p.nb>1&&p.oa!==p.ob)){p.oa=at-a[axis];p.ob=at-b[axis]}
    }
    out.set(e,tracePath(e,p.sa,p.sb,p.oa,p.ob,scene).points);
  }
  return out;
}
// The corners of a line that runs straight or at right angles, or null for a
// curve. trace holds points at small steps along the line.
function cornersOf(trace) {
  const [p,q]=[trace[0],trace.at(-1)],l=Math.hypot(q[0]-p[0],q[1]-p[1])||1;
  if(trace.every(t=>Math.abs((q[0]-p[0])*(t[1]-p[1])-(q[1]-p[1])*(t[0]-p[0]))/l<.6))return [p,q];
  const runs=[];
  for(let i=1;i<trace.length;i++){
    const [a,b]=[trace[i-1],trace[i]],dx=Math.abs(b[0]-a[0]),dy=Math.abs(b[1]-a[1]);
    const flat=dy<dx*.02?0:dx<dy*.02?1:-1;
    if(flat<0)continue;
    const at=flat?b[0]:b[1],last=runs.at(-1);
    if(last?.flat===flat&&Math.abs(last.at-at)<.6){last.steps+=1;last.end=i}
    else runs.push({flat,at,steps:1,start:i-1,end:i});
  }
  const kept=runs.filter(r=>r.steps>1);
  // Rounded corners are short. Anything longer in between is a curve.
  if(kept.length<2||kept[0].start>1||kept.at(-1).end<trace.length-2)return null;
  const out=[p];
  for(let i=1;i<kept.length;i++){
    const [a,b]=[kept[i-1],kept[i]],from=trace[a.end],to=trace[b.start];
    if(a.flat===b.flat||Math.hypot(to[0]-from[0],to[1]-from[1])>18)return null;
    out.push(a.flat?[a.at,b.at]:[b.at,a.at]);
  }
  return [...out,q];
}
// Let the corners follow two ends that moved. Every bend stays as it was, or
// the answer is null and the connector needs a new route.
function followCorners(corners,p,q,least) {
  const c=corners.map(v=>[...v]),n=c.length-1,run=(v,i)=>[v[i][0]-v[i-1][0],v[i][1]-v[i-1][1]];
  const upright=i=>{const [x,y]=run(corners,i);return Math.abs(x)<Math.abs(y)};
  c[0]=[...p];c[n]=[...q];
  if(n===1){
    const k=upright(1)?0:1;
    if(Math.abs(p[k]-q[k])>.6){
      // A step in the middle joins two ends that no longer line up.
      const m=(p[1-k]+q[1-k])/2,at=v=>k?[m,v[1]]:[v[0],m];
      c.splice(1,0,at(p),at(q));
      if(Math.abs(p[k]-q[k])<4||Math.abs(m-p[1-k])<least)return null;
    }
    return Math.sign(q[1-k]-p[1-k])===Math.sign(run(corners,1)[1-k])&&Math.abs(q[1-k]-p[1-k])>=least?c:null;
  }
  c[1][upright(1)?0:1]=p[upright(1)?0:1];
  c[n-1][upright(n)?0:1]=q[upright(n)?0:1];
  for(let i=1;i<=n;i++){
    const k=upright(i)?1:0,was=run(corners,i)[k],now=run(c,i)[k];
    if(Math.abs(now)<Math.min(Math.abs(was),i===1||i===n?least:0)-.6||was*now<0&&(i===1||i===n))return null;
  }
  return c;
}
// Round the corners of a polyline.
function pathData(points,radius=8) {
  let d='M'+points[0].map(fmt);
  for(let i=1;i<points.length-1;i++){
    const [a,b,c]=points.slice(i-1,i+2),l=Math.hypot(b[0]-a[0],b[1]-a[1]),m=Math.hypot(c[0]-b[0],c[1]-b[1]),r=Math.min(radius,l/2,m/2);
    d+='L'+[b[0]-(b[0]-a[0])/l*r,b[1]-(b[1]-a[1])/l*r].map(fmt)+'Q'+b.map(fmt)+' '+[b[0]+(c[0]-b[0])/m*r,b[1]+(c[1]-b[1])/m*r].map(fmt);
  }
  return d+'L'+points.at(-1).map(fmt);
}

// Apply the lines to a diagram that Mermaid has already drawn. The view keeps
// Mermaid's own geometry, so update() can run on every pointer move.
const svgNS='http://www.w3.org/2000/svg';
const views=new WeakMap();
const assetOK=a=>!!a&&typeof a.url==='string'&&/^(?:data:image\/(?:png|jpeg|webp);base64,[a-zA-Z0-9+/]+=*|blob:\S+)$/.test(a.url)&&a.w>0&&a.h>0;
const paint=c=>palette[c]??[c,c,c];

class View {
  constructor(svg,options,source) {
    this.svg=svg;this.options=options;this.source=null;this.problems=[];
    if(!svg.isConnected||!svg.getScreenCTM())throw new Error('Put the Mermaid SVG in a visible document before applying annotations.');
    this.scene=scan(svg,source);this.kind=this.scene.kind;
    const {nodes,clusters,edges}=this.scene,traits=diagramKinds[this.kind]??{};
    this.movable=!!traits.move;this.stretch=!!traits.stretch;this.direct=!!traits.direct;
    const v=svg.viewBox.baseVal;
    this.view={x:v.x+v.width/2,y:v.y+v.height/2,w:v.width,h:v.height};
    this.maxWidth=svg.style.maxWidth;
    for(const p of [...nodes,...clusters]){
      p.base=this.baseOf(p);p.now={...p.base};
      p.transform=p.el.getAttribute('transform');
    }
    for(const e of edges)this.settle(e);
    nameParts(svg,this.scene);
    if(this.movable)this.prepare(nodes,clusters,edges);
    this.scene.contour=(n,x,y,u,v)=>this.contour(n,x,y,u,v);
    this.scene.pointed=n=>n.type!=='group'&&!!n.shape&&!this.square(n);
    this.layer=this.make('g',{class:'orbfin-annotations'});
    svg.append(this.layer);
  }
  make(tag,attrs={},style='') {
    const el=this.svg.ownerDocument.createElementNS(svgNS,tag);
    for(const [k,v] of Object.entries(attrs))el.setAttribute(k,v);
    // Inline style wins over the diagram's own CSS rules.
    if(style)el.setAttribute('style',style);
    return el;
  }
  matrix(el){return this.svg.getScreenCTM().inverse().multiply(el.getScreenCTM())}
  measure(el,screen=!el.getBBox) {
    // Text inside a foreignObject is HTML and only knows its place on screen.
    // So does a shape that CSS turns around its own center.
    const b=screen?el.getBoundingClientRect():el.getBBox(),m=screen?this.svg.getScreenCTM().inverse():this.matrix(el);
    const p=[[b.x,b.y],[b.x+b.width,b.y],[b.x,b.y+b.height],[b.x+b.width,b.y+b.height]].map(([x,y])=>new DOMPoint(x,y).matrixTransform(m));
    const x=p.map(q=>q.x),y=p.map(q=>q.y),l=Math.min(...x),t=Math.min(...y),r=Math.max(...x),d=Math.max(...y);
    return {x:(l+r)/2,y:(t+d)/2,w:r-l,h:d-t};
  }
  along(path,length){const p=path.getPointAtLength(length).matrixTransform(this.matrix(path));return [p.x,p.y]}
  square(n){return !n.within&&n.shape.tagName==='rect'&&!(+n.shape.getAttribute('rx')>8)||n.flat===true}

  // The box of a part before anything moves.
  baseOf(p) {
    if(p.type==='group')return this.measure(p.shape);
    if(p.point){const q=new DOMPoint(...p.point).matrixTransform(this.matrix(p.el));return {x:q.x,y:q.y,w:14,h:14}}
    const outer=this.movable&&p.shape?.tagName!=='rect'&&p.shape?.closest('.outer-path');
    const b=this.measure(outer&&outer!==p.shape?outer:p.el,p.turned);
    // Connectors meet in the middle of a junction, which shows nothing itself.
    if(p.dot)return {x:b.x,y:b.y,w:1,h:1};
    return p.el.tagName==='text'?{...b,caption:true}:b;
  }
  // Find the two parts that a connector joins. Its id may name them. When it
  // does not, or can be read in several ways, the drawn ends decide.
  settle(e) {
    if(e.from!==undefined)return;
    if(e.path.tagName==='line'){
      // A line cannot bend, so a part that moves needs a path in its place.
      const v=k=>+e.path.getAttribute(k)||0,path=this.make('path',{d:'M'+v('x1')+','+v('y1')+'L'+v('x2')+','+v('y2')});
      for(const {name,value} of e.path.attributes)if(!/^[xy][12]$/.test(name))path.setAttribute(name,value);
      path.style.fill='none';
      e.path.replaceWith(path);
      if(e.el===e.path)e.el=path;
      e.path=path;
    }
    const length=e.path.getTotalLength();
    if(!length){[e.a,e.b]=e.fits[0]??[];return}
    const {nodes,clusters}=this.scene,ends=[this.along(e.path,0),this.along(e.path,length)];
    const boxOf=n=>n.port?n.portBox??=this.measure(n.port):n.base;
    const away=(p,n)=>{const b=boxOf(n);return Math.hypot(Math.max(0,Math.abs(p[0]-b.x)-b.w/2),Math.max(0,Math.abs(p[1]-b.y)-b.h/2))};
    // An end inside a group does not touch it. Measure to its outline.
    const rim=(p,c)=>{const b=c.base,u=Math.abs(p[0]-b.x)-b.w/2,v=Math.abs(p[1]-b.y)-b.h/2;return u>0||v>0?Math.hypot(Math.max(0,u),Math.max(0,v)):Math.min(-u,-v)};
    if(e.fits.length){
      const score=f=>f.reduce((v,n,i)=>v+(n.type==='group'?rim:away)(ends[i],n),0);
      [e.a,e.b]=e.fits.length>1?[...e.fits].sort((p,q)=>score(p)-score(q))[0]:e.fits[0];
      return;
    }
    const near=p=>[...nodes.map(n=>[away(p,n),n]),...(this.movable?clusters.map(c=>[rim(p,c)+3,c]):[])].filter(([d])=>d<30).sort((a,b)=>a[0]-b[0])[0]?.[1];
    e.a=near(ends[0]);e.b=near(ends[1]);
  }

  prepare(nodes,clusters,edges) {
    // Version 12 draws plain boxes as sketch paths. Test the corners once.
    for(const n of nodes)if(n.shape&&n.shape.tagName!=='rect'&&n.flat===undefined){
      const b=n.base;
      n.flat=[[-1,-1],[1,-1],[1,1],[-1,1]].every(([u,v])=>this.inside(n,b.x+u*(b.w/2-3),b.y+v*(b.h/2-3)));
    }
    const holds=(c,n)=>n!==c&&Math.abs(n.base.x-c.base.x)+n.base.w/2<=c.base.w/2+1&&Math.abs(n.base.y-c.base.y)+n.base.h/2<=c.base.h/2+1;
    for(const c of clusters){
      c.inner=[...nodes,...clusters].filter(n=>holds(c,n));
      c.rects=(c.rects??[...c.el.querySelectorAll(':scope > rect')]).map(el=>({el,...Object.fromEntries(['x','y','width','height'].map(k=>[k,+el.getAttribute(k)||0]))}));
      c.titles=(c.titles??c.labels.slice(0,1)).map(el=>({el,transform:el.getAttribute('transform')}));
      c.titleBase=c.titles.length?this.measure(c.labels[0]??c.titles[0].el):null;
      // A title in the corner keeps its distance to the left side.
      c.left=!!c.titleBase&&Math.abs(c.titleBase.x-c.base.x)>12;
    }
    clusters.sort((a,b)=>a.base.w*a.base.h-b.base.w*b.base.h);
    for(const c of clusters)if(c.inner.length){
      const u=this.union(c.inner.map(n=>n.base)),b=c.base;
      c.pad=[u.x-u.w/2-b.x+b.w/2,u.y-u.h/2-b.y+b.h/2,b.x+b.w/2-u.x-u.w/2,b.y+b.h/2-u.y-u.h/2];
    }
    for(const e of edges){
      e.length=e.path.getTotalLength();
      if(!e.length)continue;
      e.d=e.path.getAttribute('d');e.style=e.path.getAttribute('style');
      e.end=[this.along(e.path,0),this.along(e.path,e.length)];
      const step=Math.min(4,e.length/4),q=[this.along(e.path,step),this.along(e.path,e.length-step)];
      e.dir=e.end.map((p,i)=>{const l=Math.hypot(p[0]-q[i][0],p[1]-q[i][1])||1;return [(p[0]-q[i][0])/l,(p[1]-q[i][1])/l]});
      e.middle=this.along(e.path,e.length/2);
      e.gap=e.end.map((p,i)=>this.gap([e.a,e.b][i],p,e.dir[i]));
      e.fixed=[...e.markers.map(el=>({el,end:this.nearest(el,e.end)})),...e.labels.map(el=>({el,label:true})),...e.ends.map(el=>({el,end:this.nearest(el,e.end)}))]
        .map(q=>({...q,base:this.measure(q.el),transform:q.el.getAttribute('transform')}));
      // The dash pattern of version 12 hides the line under the arrowhead.
      e.dash=e.style?.match(/stroke-dasharray:\s*0\s+([\d.]+)\s+[\d.]+\s+([\d.]+)\s*(?:;|$)/)?.slice(1).map(Number);
    }
    for(const el of this.scene.loose){
      const b=this.measure(el);let best=null;
      for(const e of edges)if(e.end)e.end.forEach((p,end)=>{const d=Math.hypot(p[0]-b.x,p[1]-b.y);if(!best||d<best.d)best={d,e,end}});
      best?.e.fixed.push({el,end:best.end,base:b,transform:el.getAttribute('transform'),terminal:true});
    }
    for(const e of edges)for(const q of e.fixed??[])if(e.ends.includes(q.el))q.terminal=true;
  }
  nearest(el,ends){const b=this.measure(el);const d=ends.map(p=>Math.hypot(p[0]-b.x,p[1]-b.y));return d[0]<d[1]?0:1}
  inside(n,x,y) {
    if(typeof n.shape?.isPointInFill!=='function')return true;
    return n.shape.isPointInFill(new DOMPoint(x,y).matrixTransform(this.matrix(n.shape).inverse()));
  }
  // Walk from the bounding box towards the center until the shape begins.
  contour(n,x,y,u,v) {
    if(n.type==='group'||!n.shape||this.square(n))return [x,y];
    const far=Math.max(n.now.w,n.now.h)/2;
    for(let i=0;i<=far;i++)if(this.inside(n,x+u*i,y+v*i))return [x+u*i,y+v*i];
    return [x,y];
  }
  // How far a connector stopped short of the shape, for its arrowhead.
  gap(n,p,dir) {
    if(!n)return 0;
    const within=(x,y)=>n.type==='group'||!n.shape||this.square(n)?Math.abs(x-n.base.x)<=n.base.w/2&&Math.abs(y-n.base.y)<=n.base.h/2:this.inside(n,x,y);
    for(let i=0;i<=30;i++)if(within(p[0]+dir[0]*i,p[1]+dir[1]*i))return i;
    return 0;
  }
  union(list) {
    const l=Math.min(...list.map(b=>b.x-b.w/2)),r=Math.max(...list.map(b=>b.x+b.w/2)),t=Math.min(...list.map(b=>b.y-b.h/2)),d=Math.max(...list.map(b=>b.y+b.h/2));
    return {x:(l+r)/2,y:(t+d)/2,w:r-l,h:d-t};
  }

  // ---- Targets ----
  find(name) {
    const {nodes,clusters,edges}=this.scene,named=t=>[nodes,clusters,edges].map(l=>l.find(p=>p.target===t)).find(Boolean);
    const exact=named(canonicalTarget(name));
    if(exact)return exact;
    const {ends,number}=targetEnds(name);
    if(ends.length===2){
      // The ends may be written differently, such as "Buy" and Buy.
      const [a,b]=ends.map(t=>this.find(t));
      return a?.target&&b?.target?edges.find(e=>e.target===canonicalTarget((a.alias??a.target)+'->'+(b.alias??b.target)+number)):undefined;
    }
    // Quotes are for the text on screen. A diagram without ids in its source
    // does not need them.
    const [,raw,word,k]=name.match(/^(?:("(?:\\.|[^"\\])*")|(.+?))(?:#(\d+))?$/)??[];
    if(!raw&&!nodes.some(n=>n.target?.[0]==='"'))return undefined;
    const text=plain(raw?JSON.parse(raw):word),hit=this.scene.texts.filter(t=>t.text===text)[(k??1)-1];
    return hit?.part??(hit&&{type:'text',target:name,el:hit.el});
  }
  boxOf(p) {
    if(p.type==='node'||p.type==='group')return p.now;
    if(p.type==='edge'){
      if(p.labels.length)return {...this.union(p.labels.map(l=>this.measure(l))),caption:true};
      const length=p.path.getTotalLength(),[x,y]=this.along(p.path,length/2);
      return {x,y,w:0,h:0};
    }
    return {...this.measure(p.el),caption:true};
  }
  // Everything an annotation can name, for menus and completion.
  targets() {
    const {nodes,clusters,edges}=this.scene;
    return [...nodes,...clusters,...edges].filter(p=>p.target!=null).map(p=>({target:p.target,type:p.type,label:p.labels.length>1?p.labels.map(l=>l.textContent.trim()).join('\n'):p.name,
      movable:this.movable&&p.type!=='edge',box:(({x,y,w,h})=>({x,y,w,h}))(this.boxOf(p))}));
  }
  local(clientX,clientY){const p=new DOMPoint(clientX,clientY).matrixTransform(this.svg.getScreenCTM().inverse());return [p.x,p.y]}
  // The part or annotation under the pointer, or null.
  targetAt(clientX,clientY) {
    const {nodes,clusters,edges}=this.scene;
    for(const el of this.svg.ownerDocument.elementsFromPoint(clientX,clientY)){
      if(!this.svg.contains(el)||el===this.svg)continue;
      const mark=el.closest('[data-orbfin-id]');
      if(mark)return {target:mark.getAttribute('data-orbfin-id'),type:'annotation'};
      // Points on one line share its element. Those are found by distance.
      const p=[...nodes,...edges].find(q=>!q.point&&(q.el.contains(el)||q.labels.some(l=>l.contains(el))));
      if(p?.target!=null)return {target:p.target,type:p.type};
    }
    const at=this.local(clientX,clientY),reach=9/(this.svg.getScreenCTM().a||1);let best=null;
    const dot=nodes.filter(n=>n.point).map(n=>[Math.hypot(n.now.x-at[0],n.now.y-at[1]),n]).sort((a,b)=>a[0]-b[0])[0];
    if(dot&&dot[0]<reach+5)return {target:dot[1].target,type:'node'};
    for(const e of edges)if(e.target!=null){
      const length=e.path.getTotalLength();
      for(let l=0;l<=length;l+=6){const [x,y]=this.along(e.path,l),d=Math.hypot(x-at[0],y-at[1]);if(d<reach&&(!best||d<best.d))best={d,e}}
    }
    if(best)return {target:best.e.target,type:'edge'};
    const inside=[...clusters].sort((a,b)=>a.now.w*a.now.h-b.now.w*b.now.h).find(c=>Math.abs(at[0]-c.now.x)<=c.now.w/2&&Math.abs(at[1]-c.now.y)<=c.now.h/2);
    return inside?{target:inside.target,type:'group'}:null;
  }
  // The point as at=[x%,y%] inside an annotation or a part.
  percentAt(name,clientX,clientY) {
    const b=this.boxes?.get(name)??(this.find(name)&&this.boxOf(this.find(name)));
    if(!b?.w||!b.h)return null;
    const p=this.local(clientX,clientY),cut=v=>Math.round(Math.max(0,Math.min(100,v*100+50))*10)/10+'%';
    return [cut((p[0]-b.x)/b.w),cut((p[1]-b.y)/b.h)];
  }
  // A new source in which a part or an annotation is dx, dy further on.
  move(name,dx,dy,source=this.source) {
    const doc=parse(source),n=doc.items.find(q=>q.id===name);
    if(n){
      const from=n.offset??this.offsets.get(name);
      if(n.type==='frame'||!from)throw new Error('This annotation follows its target.');
      return setItem(source,name,{offset:[Math.round(from[0]+dx),Math.round(from[1]+dy)]});
    }
    const p=this.find(name);
    if(!p||!this.movable||!['node','group'].includes(p.type))throw new Error('This part cannot be moved.');
    const old=doc.parts.find(q=>canonicalTarget(q.target)===canonicalTarget(name))?.move??[0,0],next=[Math.round(old[0]+dx),Math.round(old[1]+dy)];
    return setPart(source,name,{move:next[0]||next[1]?next:null});
  }

  // ---- Drawing ----
  update(source) {
    const doc=parse(source);
    if(this.source!==null&&doc.body.trim()!==parse(this.source).body.trim())
      throw new Error('The diagram itself has changed. Render it with Mermaid again, then apply.');
    this.source=source;this.problems=[...doc.problems];
    const report=(code,message,o,more)=>this.problems.push(problem(code,message,{line:doc.marks.get(o)?.line,...(o?.id?{id:o.id}:{}),...more}));
    this.layer.replaceChildren();this.boxes=new Map();this.offsets=new Map();
    const lines=[...doc.parts,...doc.items];
    // A type that is not known yet still offers every text on it.
    const {nodes,clusters,texts}=this.scene;
    if(lines.length&&!(this.kind?nodes.length||clusters.length:texts.length))
      this.problems.push(problem('unreadable-diagram','No parts were recognized in the output of this Mermaid version. Nothing was applied.'));
    else this.draw(doc,report);
    this.frame();
    return this;
  }
  draw(doc,report) {
    const missing=t=>/^[^"]*--|==|-\.|~/.test(t)?' Write a connector as from->to, whatever its line looks like.':' Check the name, or use the displayed "text".';
    const moves=new Map(),looks=[];
    for(const o of doc.parts){
      const p=this.find(o.target);
      if(!p){report('missing-target','No part '+o.target+' in this diagram.'+missing(o.target),o,{target:o.target});continue}
      if(o.move){
        if(this.movable&&['node','group'].includes(p.type))moves.set(p,o.move);
        else report('immovable',this.movable?'Only nodes and groups can move.':'Positions carry meaning in this diagram. move is ignored.',o,{target:o.target});
      }
      if(o.icon||o.image)looks.push([p,o]);
    }
    if(this.movable)this.arrange(moves);
    for(const [p,o] of looks)this.decorate(p,o,report);

    const {nodes,clusters,edges}=this.scene,ids=new Map(doc.items.map(n=>[n.id,n]));
    const solid=nodes.map(n=>n.now);
    const wires=edges.flatMap(e=>{
      const b=this.boxOf(e),length=e.path.getTotalLength(),n=Math.max(1,Math.min(24,Math.ceil(length/40))),list=[];
      for(let i=0;i<n;i++)list.push({...segmentBox(this.along(e.path,length*i/n),this.along(e.path,length*(i+1)/n)),weight:60});
      return b.w?[...list,{...b,weight:500}]:list;
    }).concat(clusters.filter(c=>c.titleNow).map(c=>({...c.titleNow,weight:500})),
      this.movable?[]:[...this.scene.texts.filter(t=>t.el).map(t=>t.el),...nodes.flatMap(n=>n.labels.filter(l=>!n.el.contains(l)))].map(el=>({...this.measure(el),weight:900})));
    for(const n of ids.values())if(this.find(n.id))report('ambiguous-id','The diagram also has a part named '+n.id+'. Choose another id.',n);
    const cycles=new Set();
    for(const n of annotationOrder(doc.items,q=>cycles.add(q))){
      const to=n[annotationSpec[n.type].verb],parent=ids.get(to);
      if(cycles.has(n)){report('circular','Annotations refer to each other in a circle.',n,{target:to});continue}
      const p=parent?null:this.find(to);
      if(parent&&!this.boxes.has(to)){report('missing-target','The target '+to+' is not shown.',n,{target:to});continue}
      if(!parent&&!p){report('missing-target','No part '+to+' in this diagram.'+missing(to),n,{target:to});continue}
      const target=parent?this.boxes.get(to):this.boxOf(p);
      const others=[...solid,...this.boxes.values()].filter(b=>b!==target).concat(wires.filter(b=>b.x!==target.x||b.y!==target.y));
      const asset=n.type==='image'?this.asset(n.src,report,n):null;
      const holder=p?.type==='text'&&nodes.find(q=>q.el.contains(p.el));
      const around=holder?{...target,x:holder.now.x,w:holder.now.w,beside:true}:target;
      const box=annotationBox(n,target,others,this.view,asset,around),point=annotationPoint(n,target);
      const pin=p&&n.at===undefined?this.pinOf(p):null;
      if(pin&&n.type==='badge'&&!n.offset){box.x=pin.x;box.y=pin.y}
      box.image=n.type==='image';
      this.boxes.set(n.id,box);
      if(n.type!=='frame')this.offsets.set(n.id,[box.x-point.x,box.y-point.y]);
      const reach=p?.shape&&this.movable&&!(p.type==='group')&&!this.square(p)?(u,v)=>{
        const far=Math.min(p.now.w/2/(Math.abs(u)||1e-9),p.now.h/2/(Math.abs(v)||1e-9)),q=this.contour(p,p.now.x+u*far,p.now.y+v*far,-u,-v);
        return Math.hypot(q[0]-p.now.x,q[1]-p.now.y);
      }:null;
      this.paint(n,box,pin??annotationTip(n,target,box,reach),asset,!!target.image,to,pin&&p.shape);
    }
  }
  // The point that stands for a shape which is not a box: the widest clear spot
  // of an area, or the most separate point of an outline.
  pinOf(p) {
    if(!p.pin||!p.shape)return null;
    if(p.pinned)return p.pinned;
    this.words??=this.scene.texts.flatMap(t=>t.el?[t.el]:t.part.labels).map(el=>this.measure(el));
    const b=p.base,rivals=this.scene.nodes.filter(q=>q!==p&&q.pin&&q.shape);
    const off=(x,y)=>Math.min(1e9,...this.words.map(w=>Math.hypot(Math.max(0,Math.abs(x-w.x)-w.w/2),Math.max(0,Math.abs(y-w.y)-w.h/2))));
    let points=[],bad=[];
    if(p.pin==='line'){
      const trace=q=>q.trace??=Array.from({length:72},(_,i)=>this.along(q.shape,q.shape.getTotalLength()*i/72));
      points=trace(p);bad=rivals.flatMap(trace);
    }else{
      // Smaller areas on top, such as the overlap of two sets, are not its own.
      const over=rivals.filter(q=>q.base.w*q.base.h<b.w*b.h||q.el.matches('.venn-circle')&&p.el.matches('.venn-circle')),n=26;
      const own=[];
      for(let i=0;i<=n;i++)for(let j=0;j<=n;j++){
        const x=b.x+(i/n-.5)*b.w,y=b.y+(j/n-.5)*b.h;
        if(!this.inside(p,x,y)){bad.push([x,y]);continue}
        own.push([x,y]);
        (over.some(q=>this.inside(q,x,y))?bad:points).push([x,y]);
      }
      if(!points.length)points=own;
    }
    let best=null;
    for(const [x,y] of points){
      const room=Math.min(off(x,y),...bad.map(q=>Math.hypot(q[0]-x,q[1]-y)));
      if(!best||room>best.room)best={x,y,room};
    }
    return p.pinned=best?{x:best.x,y:best.y}:{x:b.x,y:b.y};
  }
  asset(name,report,o) {
    const a=has(this.options.assets??{},name)?this.options.assets[name]:null;
    if(assetOK(a))return a;
    report('missing-asset','No image named '+name+'.',o);return null;
  }

  arrange(moves) {
    const {nodes,clusters,edges}=this.scene,parts=[...nodes,...clusters],set=(el,t)=>t?el.setAttribute('transform',t):el.removeAttribute('transform');
    const prefix=(q,x,y)=>set(q.el,[x||y?'translate('+fmt(x)+','+fmt(y)+')':'',q.transform??''].filter(Boolean).join(' '));
    for(const p of parts)p.shift=[...(moves.get(p)??[0,0])];
    // Moving a group carries everything inside it.
    for(const p of parts)for(const c of clusters)if(c.inner.includes(p)&&moves.has(c)){p.shift[0]+=moves.get(c)[0];p.shift[1]+=moves.get(c)[1]}
    for(const n of nodes){
      n.now={...n.base,x:n.base.x+n.shift[0],y:n.base.y+n.shift[1]};
      prefix(n,...n.shift);
    }
    for(const c of clusters){
      const b=c.base,rigid=!c.pad||c.inner.every(n=>n.shift[0]===c.shift[0]&&n.shift[1]===c.shift[1]);
      if(rigid)c.now={...b,x:b.x+c.shift[0],y:b.y+c.shift[1]};
      else{
        // Keep the original margins around parts that moved individually.
        const u=this.union(c.inner.map(n=>n.now)),[l,t,r,d]=c.pad;
        const x=[u.x-u.w/2-l,u.x+u.w/2+r],y=[u.y-u.h/2-t,u.y+u.h/2+d];
        c.now={x:(x[0]+x[1])/2,y:(y[0]+y[1])/2,w:x[1]-x[0],h:y[1]-y[0]};
      }
      const left=c.now.x-c.now.w/2-b.x+b.w/2,top=c.now.y-c.now.h/2-b.y+b.h/2;
      for(const r of c.rects){
        const v={x:r.x+left,y:r.y+top,width:Math.max(1,r.width+c.now.w-b.w),height:Math.max(1,r.height+c.now.h-b.h)};
        for(const k in v)r.el.setAttribute(k,fmt(v[k]));
      }
      if(c.titleBase){
        const dx=c.left?left:c.now.x-b.x;
        for(const q of c.titles)prefix(q,dx,top);
        c.titleNow={...c.titleBase,x:c.titleBase.x+dx,y:c.titleBase.y+top};
      }
    }
    const delta=n=>n?['x','y','w','h'].map(k=>n.now[k]-n.base[k]):[0,0,0,0];
    const open=[];
    for(const e of edges){
      if(!e.end)continue;
      const a=delta(e.a),b=delta(e.b),still=a.every((v,i)=>Math.abs(v-b[i])<.01)&&Math.abs(a[2])<.01&&Math.abs(a[3])<.01;
      if(!still&&e.a&&e.b&&e.a!==e.b){
        if(this.stretch)this.follow(e,a,b);
        else open.push(e);
        continue;
      }
      const [x,y]=still||e.a===e.b?a:[0,0];
      e.moved=!!(x||y);
      e.path.setAttribute('d',e.d);
      e.style===null?e.path.removeAttribute('style'):e.path.setAttribute('style',e.style);
      set(e.path,x||y?'translate('+fmt(x)+','+fmt(y)+')':'');
      for(const q of e.fixed)prefix(q,x,y);
    }
    const taken=edges.filter(e=>e.end&&!open.includes(e)).flatMap(e=>e.labels.map(l=>this.measure(l)));
    // Keep the course that Mermaid chose while it still works.
    const rest=[];
    this.scene.lines=edges.filter(e=>e.end&&!open.includes(e)&&!this.stretch).map(e=>{
      const [x,y]=e.a?.shift??[0,0];
      return this.cornersOf(e)?.map(p=>[p[0]+(e.moved?x:0),p[1]+(e.moved?y:0)]);
    }).filter(Boolean);
    for(const e of open){
      const points=this.direct?this.straight(e):this.keep(e);
      if(points){this.scene.lines.push(points);this.redraw(e,points,prefix,taken,!this.direct)}
      else rest.push(e);
    }
    for(const [e,points] of routeEdges(rest,this.scene))this.redraw(e,points,prefix,taken);
  }
  cornersOf(e) {
    if(e.corners!==undefined)return e.corners;
    // Read the original line, wherever it is now.
    const now=e.path.getAttribute('d'),place=e.path.getAttribute('transform');
    e.path.setAttribute('d',e.d);e.path.removeAttribute('transform');
    const n=Math.min(1500,Math.ceil(e.length*2));
    e.corners=cornersOf(Array.from({length:n+1},(_,i)=>this.along(e.path,e.length*i/n)));
    e.path.setAttribute('d',now);
    if(place!==null)e.path.setAttribute('transform',place);
    return e.corners;
  }
  keep(e) {
    const corners=this.cornersOf(e);
    if(!corners||corners.length===2&&Math.min(...[0,1].map(k=>Math.abs(corners[0][k]-corners[1][k])))>.6)return null;
    // A group may also have changed its size.
    const [p,q]=[e.a,e.b].map((n,i)=>['x','y'].map((k,j)=>n.now[k]+(e.end[i][j]-n.base[k])*(n.now['wh'[j]]/(n.base['wh'[j]]||1))));
    const points=followCorners(corners,p,q,12);
    if(!points)return null;
    // The new course must not cross parts that the old one avoided.
    const hits=(list,box,air)=>list.some((v,i)=>i&&overlaps({...box,w:box.w+air,h:box.h+air},segmentBox(list[i-1],v)));
    for(const n of this.scene.nodes)if(!n.dot){
      const air=n===e.a||n===e.b?-4:4;
      if(hits(points,n.now,air)&&!hits(corners,n.base,air))return null;
    }
    return points;
  }
  // The line between two centers, from outline to outline.
  straight(e) {
    const {x,y}=e.a.now,l=Math.hypot(e.b.now.x-x,e.b.now.y-y)||1,dir=[(e.b.now.x-x)/l,(e.b.now.y-y)/l];
    const end=(n,s,gap)=>{
      const [u,v]=[dir[0]*s,dir[1]*s],far=Math.min(n.now.w/2/(Math.abs(u)||1e-9),n.now.h/2/(Math.abs(v)||1e-9));
      const q=this.contour(n,n.now.x+u*far,n.now.y+v*far,-u,-v);
      return [q[0]+u*gap,q[1]+v*gap];
    };
    return [end(e.a,1,e.gap[0]),end(e.b,-1,e.gap[1])];
  }
  // Shift every point of a line by its share of what its two ends moved.
  follow(e,a,b) {
    const {e:x,f:y}=this.matrix(e.path),[p,q]=e.end;
    e.path.setAttribute('d',e.d.replace(/(-?[\d.]+(?:e-?\d+)?)[\s,]+(-?[\d.]+(?:e-?\d+)?)/gi,(m,u,v)=>{
      const near=Math.hypot(+u+x-p[0],+v+y-p[1]),far=Math.hypot(+u+x-q[0],+v+y-q[1]),t=near/(near+far||1);
      return fmt(+u+a[0]+(b[0]-a[0])*t)+','+fmt(+v+a[1]+(b[1]-a[1])*t);
    }));
  }
  redraw(e,points,prefix,taken,kept=false) {
    e.path.removeAttribute('transform');
    const back=this.matrix(e.path).inverse(),local=p=>{const q=new DOMPoint(p[0],p[1]).matrixTransform(back);return [q.x,q.y]};
    e.path.setAttribute('d',pathData(points.map(local)));
    if(e.style!==null)e.path.setAttribute('style',e.style.replace(/stroke-dash(?:array|offset):[^;]*;?/g,''));
    if(e.dash){
      const [head,tail]=e.dash;
      e.path.style.strokeDasharray=[0,head,fmt(Math.max(1,e.path.getTotalLength()-head-tail)),tail].join(' ');
    }
    const ends=[[points[0],points[1]],[points.at(-1),points.at(-2)]].map(([p,q])=>{const l=Math.hypot(p[0]-q[0],p[1]-q[1])||1;return {p,dir:[(p[0]-q[0])/l,(p[1]-q[1])/l]}});
    // Put captions on the longest straight run, clear of the other captions.
    const runs=[];
    for(let i=1;i<points.length;i++){
      const [p,q]=[points[i-1],points[i]],s=segmentBox(p,q),l=(s.w+s.h)*(s.h<1?1.2:1);
      for(const t of [.5,.25,.75])runs.push({x:p[0]+(q[0]-p[0])*t,y:p[1]+(q[1]-p[1])*t,l:t===.5?l:l*.6});
    }
    const label=e.fixed.find(q=>q.label)?.base;
    const covered=s=>label?taken.reduce((v,b)=>v+Math.max(0,(label.w+b.w)/2+4-Math.abs(s.x-b.x))*Math.max(0,(label.h+b.h)/2+4-Math.abs(s.y-b.y)),0):0;
    const run=runs.map(s=>({...s,covered:covered(s)})).sort((a,b)=>a.covered-b.covered||b.l-a.l)[0];
    if(kept&&label&&e.corners.length===points.length){
      // A caption stays on the same stretch of the line.
      let best=null;
      for(let i=1;i<points.length;i++){
        const [p,q]=[e.corners[i-1],e.corners[i]],u=[q[0]-p[0],q[1]-p[1]],t=Math.max(0,Math.min(1,((label.x-p[0])*u[0]+(label.y-p[1])*u[1])/(u[0]**2+u[1]**2||1)));
        const off=[label.x-p[0]-u[0]*t,label.y-p[1]-u[1]*t],d=Math.hypot(...off);
        if(!best||d<best.d)best={d,x:points[i-1][0]+(points[i][0]-points[i-1][0])*t+off[0],y:points[i-1][1]+(points[i][1]-points[i-1][1])*t+off[1]};
      }
      if(!covered(best))Object.assign(run,best);
    }
    if(label)taken.push({...label,x:run.x,y:run.y});
    for(const q of e.fixed){
      if(q.label){prefix(q,run.x-q.base.x,run.y-q.base.y);continue}
      const {p,dir}=ends[q.end];
      if(q.terminal){
        prefix(q,p[0]-dir[0]*14+Math.abs(dir[1])*14-q.base.x,p[1]-dir[1]*14-Math.abs(dir[0])*14-q.base.y);
        continue;
      }
      // Carry an arrowhead from the old end of the line to the new one.
      const o=e.end[q.end],d=e.dir[q.end],turn=(Math.atan2(dir[1],dir[0])-Math.atan2(d[1],d[0]))*180/Math.PI;
      const from=local(o),to=local(p);
      q.el.setAttribute('transform',['translate('+to.map(fmt)+')','rotate('+fmt(turn)+')','translate('+from.map(v=>fmt(-v))+')',q.transform??''].filter(Boolean).join(' '));
    }
  }

  // An icon or a small picture on the corner of a part.
  decorate(p,o,report) {
    const b=this.boxOf(p),size=o.image?40:28,pin=this.pinOf(p);
    // On a low part the corner would cover the text. Stand in front of it.
    const low=!this.movable&&b.h<34;
    const x=pin?pin.x-size/2:low?b.x-b.w/2-size-3:b.x-b.w/2-(o.image?14:9),y=pin||low?(pin??b).y-size/2:b.y-b.h/2-(o.image?18:11);
    const g=this.make('g',{'data-orbfin-look':o.target,transform:'translate('+fmt(x)+','+fmt(y)+')'},'pointer-events:none');
    const color=palette.navy[1];
    if(o.image){
      const a=this.asset(o.image,report,o);
      if(!a)return;
      g.append(this.make('image',{href:a.url,width:size,height:size,preserveAspectRatio:'xMidYMid slice'},'clip-path:inset(0 round 8px)'),
        this.make('rect',{width:size,height:size,rx:8},'fill:none;stroke:'+color+';stroke-width:2px'));
    }else{
      const art=has(this.options.icons??{},o.icon)?this.options.icons[o.icon]:null;
      if(!art){report('missing-icon','No icon named '+o.icon+'.',o);return}
      const inner=this.make('svg',{x:5,y:5,width:18,height:18,viewBox:'0 0 24 24'},'width:18px;height:18px;fill:none;stroke:#fff;stroke-width:2.1px;stroke-linecap:round;stroke-linejoin:round');
      inner.innerHTML=art;
      g.append(this.make('rect',{width:size,height:size,rx:7},'fill:'+color+';stroke:var(--orbfin-paper,#fff);stroke-width:2px'),inner);
    }
    this.layer.append(g);
  }
  paint(n,b,tip,asset,onImage,to,outline) {
    const [,strong,ink]=paint(n.color??(n.type==='image'?'gray':'red')),paper='var(--orbfin-paper,#fff)';
    const g=this.make('g',{'data-orbfin-id':n.id,'data-orbfin-target':to});
    const rect=(style,more={})=>this.make('rect',{x:fmt(b.x-b.w/2),y:fmt(b.y-b.h/2),width:fmt(b.w),height:fmt(b.h),...more},style);
    const write=(text,font,fill)=>{
      const rows=text.split('\n'),line=font*1.35;
      return rows.map((s,i)=>{
        const t=this.make('text',{x:fmt(b.x),y:fmt(b.y+(i-(rows.length-1)/2)*line+font*.36)},
          'font:700 '+font+'px system-ui,Yu Gothic,Hiragino Sans,Noto Sans CJK JP,sans-serif;fill:'+fill+';stroke:none;text-anchor:middle;dominant-baseline:auto;pointer-events:none');
        t.textContent=s;return t;
      });
    };
    if(n.type!=='frame'&&n.type!=='badge'){
      const leader=annotationLeader(b,tip),thin=n.type==='image';
      if(leader){
        const d=Math.hypot(b.x-tip.x,b.y-tip.y),u=(tip.x-b.x)/d,v=(tip.y-b.y)/d,k=1/Math.max(2*Math.abs(u)/b.w,2*Math.abs(v)/b.h);
        g.append(this.make('path',{d:'M'+[b.x+u*k,b.y+v*k].map(fmt)+'L'+[tip.x,tip.y].map(fmt)},'fill:none;stroke:'+strong+';stroke-width:'+(thin?1.5:2)+'px;pointer-events:none'+(thin?';stroke-dasharray:6 4':'')));
      }
      if(leader||n.at!==undefined)g.append(this.make('circle',{cx:fmt(tip.x),cy:fmt(tip.y),r:thin?3:4.5},'fill:'+strong+';stroke:'+paper+';stroke-width:1.5px;pointer-events:none'));
    }
    if(n.type==='note')g.append(rect('fill:'+paper+';stroke:'+strong+';stroke-width:2px',{rx:6}),...write(b.display,annotationStyle.note.font,'var(--orbfin-ink-'+(n.color??'red').replace('#','')+','+ink+')'));
    else if(n.type==='badge')g.append(rect('fill:'+strong+';stroke:'+paper+';stroke-width:2px',{rx:fmt(b.h/2)}),...write(n.text,annotationStyle.badge.font,light(strong)?'#152a43':'#fff'));
    else if(n.type==='frame'){
      const style='fill:none;stroke:'+strong+';stroke-width:3px;pointer-events:stroke'+(n.dashed?';stroke-dasharray:8 6':'');
      if(outline){
        // Follow the shape. A box around a slice would cut through the others.
        const m=this.matrix(outline);
        g.append(this.make('path',{d:outline.getAttribute('d'),transform:'matrix('+[m.a,m.b,m.c,m.d,m.e,m.f]+')'},style+';vector-effect:non-scaling-stroke'));
      }else g.append(rect(style,{rx:onImage?2:10}));
    }
    else{
      if(asset){
        const pic=this.make('image',{x:fmt(b.x-b.w/2),y:fmt(b.y-b.h/2),width:fmt(b.w),height:fmt(b.h),href:asset.url,preserveAspectRatio:'xMidYMid meet'});
        if(n.alt){const t=this.make('title');t.textContent=n.alt;pic.append(t)}
        g.append(pic);
      }else g.append(rect('fill:#f1f4f8;stroke:none'));
      g.append(rect('fill:transparent;stroke:'+strong+';stroke-width:1.5px'));
    }
    this.layer.append(g);
  }
  // Extend the page only as far as the content needs.
  frame() {
    const {nodes,clusters,edges}=this.scene,list=[this.view],pad=(b,k)=>({...b,w:b.w+k,h:b.h+k});
    if(this.movable){
      for(const p of [...nodes,...clusters])if(p.shift&&(p.now.x!==p.base.x||p.now.y!==p.base.y||p.now.w!==p.base.w||p.now.h!==p.base.h))list.push(pad(p.now,20));
      for(const e of edges)if(e.end&&(e.path.getAttribute('d')!==e.d||e.path.hasAttribute('transform')))list.push(pad(this.measure(e.path),20),...e.labels.map(l=>this.measure(l)));
    }
    for(const b of this.boxes.values())list.push(pad(b,12));
    for(const g of this.layer.querySelectorAll('[data-orbfin-look]'))list.push(pad(this.measure(g),6));
    const u=this.union(list);
    this.svg.setAttribute('viewBox',[u.x-u.w/2,u.y-u.h/2,u.w,u.h].map(fmt).join(' '));
    // Mermaid caps the width in pixels. Grow the cap to keep the text size.
    if(this.maxWidth.endsWith('px'))this.svg.style.maxWidth=fmt(parseFloat(this.maxWidth)*u.w/this.view.w)+'px';
  }
}
const light=hex=>{const [r,g,b]=hex.slice(1).match(/../g).map(v=>parseInt(v,16));return r*.299+g*.587+b*.114>161};

// Apply the lines in source to an SVG that Mermaid drew from the same source.
function apply(svg,source,options={}) {
  let view=views.get(svg);
  if(!view)views.set(svg,view=new View(svg,options,source));
  else view.options={...view.options,...options};
  return view.update(source);
}
let serial=0;
// Render with the host's own Mermaid and apply. Returns the view.
async function render(mermaid,container,source,options={}) {
  const {svg,bindFunctions}=await mermaid.render(options.id??'orbfin-mermaid-'+(++serial),source);
  container.innerHTML=svg;
  const el=container.querySelector('svg');
  bindFunctions?.(container);
  return apply(el,source,options);
}
return Object.freeze({version:'0.10.1',kinds:Object.freeze(Object.keys(diagramKinds)),parse,describe,strip,add,setPart,setItem,remove,rename,apply,render});

})();
// Line icons on a 24 x 24 grid. Hosts can add their own or replace these.
const basicIcons=Object.freeze({
  camera:'<path d="M3 8h4l2-3h6l2 3h4v11H3z"/><circle cx="12" cy="13" r="3.5"/>',
  database:'<ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v14c0 4 16 4 16 0V5M4 12c0 4 16 4 16 0"/>',
  user:'<circle cx="12" cy="8" r="4"/><path d="M4 21c0-9 16-9 16 0"/>',
  server:'<rect x="4" y="3" width="16" height="7" rx="1.5"/><rect x="4" y="14" width="16" height="7" rx="1.5"/><path d="M8 6.5h.01M8 17.5h.01"/>',
  computer:'<rect x="3" y="4" width="18" height="12" rx="1.5"/><path d="M12 16v4M8 20h8"/>',
  phone:'<rect x="7" y="2.5" width="10" height="19" rx="2"/><path d="M11 18.5h2"/>',
  cloud:'<path d="M7 19a5 5 0 0 1 0-10 6 6 0 0 1 11.5 2A4 4 0 0 1 18 19z"/>',
  file:'<path d="M6 3h8l4 4v14H6zM14 3v4h4M9 12h6M9 16h6"/>',
  mail:'<rect x="3" y="5" width="18" height="14" rx="1.5"/><path d="m3.5 6.5 8.5 7 8.5-7"/>',
  lock:'<rect x="5" y="11" width="14" height="10" rx="1.5"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/>',
  search:'<circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.5 15.5 5 5"/>',
  check:'<path d="m4 12.5 5.5 5.5L20 7"/>',
  alert:'<path d="M12 3 2.5 20h19zM12 9.5v5M12 17.5h.01"/>',
  star:'<path d="m12 3 3 6 6 1-5 4 2 7-6-4-6 4 2-7-5-4 6-1z"/>',
  factory:'<path d="M3 21V10l6 4v-4l6 4V4h6v17zM7 17.5h.01M12 17.5h.01M17 17.5h.01"/>'
});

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

// Light fill, contour / solid fill, text.
const palette = {
  blue:   ['#e2edff','#386fd9','#1c4a9a'],
  navy:   ['#dfe6f1','#203855','#1b324e'],
  mint:   ['#d8f5ef','#118476','#096559'],
  amber:  ['#fff1cf','#d88b16','#915006'],
  red:    ['#ffebe6','#e45142','#b72e22'],
  purple: ['#ede8ff','#7853d3','#5837a8'],
  gray:   ['#f1f4f8','#8b9aae','#465872'],
  yellow: ['#fff7bb','#ffdf50','#654600'],
  pink:   ['#fee2f4','#ed70b5','#9e2266'],
  black:  ['#222222','#111111','#111111'],
  white:  ['#ffffff','#ffffff','#162943']
};
// The words of the interface. English is the key, so another language only
// needs one more table.
const words={ja:{
  blue:'青',navy:'紺',mint:'緑',amber:'橙',red:'赤',purple:'紫',pink:'ピンク',gray:'灰',
  'A group cannot connect to a part inside it.':'囲みと、その中の部品はつなげません。','A picture is missing.':'画像が見つかりません。','A word':'ひとこと',
  Align:'揃え','Align left':'左揃え','Align center':'中央揃え','Align right':'右揃え','Add below':'下に追加','Add beside':'隣に追加','Add inside':'中に追加','Add next':'つなげて追加','Added a participant first.':'先に参加者を足しました。',
  'Also removed {n} attached annotations.':'付いていた注釈{n}件も消しました。','Also removed {n} connectors.':'つながる線{n}本も消しました。','Also removed {n} messages and notes.':'やり取りとメモ{n}件も消しました。','Also removed {n} relations.':'関係{n}本も消しました。',
  'An annotation cannot point at itself.':'注釈の相手を、その注釈自身にはできません。','Annotate here':'ここに注釈',Annotate:'注釈','Annotated picture…':'自分の画像に注釈を付ける…','Annotated picture':'画像の注釈',Annotation:'注釈','Automatic layout':'自動配置に戻す',
  Back:'戻る',Box:'箱','Change target':'相手を変える','Changed the target.':'注釈の相手を変えました。',Class:'クラス',Cloud:'雲',Color:'色',Column:'列を追加','Connected.':'つなぎました。','Choose a kind of figure':'図の種類を選んでください','Copied.':'コピーしました。','Copy source':'記法をコピー','Could not copy.':'コピーできませんでした。',
  'Save as a picture':'画像として保存','SVG (stays sharp)':'SVG(拡大しても鮮明)','PNG (opens anywhere)':'PNG(どこでも開ける)','The picture file could not be made.':'画像のファイルを作れませんでした。',
  Dashed:'点線','Delete figure':'図を削除',Delete:'削除',Detail:'拡大する所',Down:'下へ',Duplicate:'複製',Extend:'枝を伸ばす',Figure:'図形','Fit to content':'中身に合わせる',Group:'囲み',Icon:'アイコン','Insert between':'間に追加','Insert figure':'図を挿入','Insert another figure below':'下に別の図を挿入','It goes into this block, ready to edit with the mouse. You can also right-click here.':'選んだ図がここに入り、そのままマウスで編集できます。右クリックでも選べます。',Item:'項目',
  'Kind of shape':'形',Kind:'種別',Left:'左へ','Line {n}: ':'{n}行目: ',Line:'線',Look:'姿',Margin:'余白',Memo:'メモ','Mermaid diagram':'Mermaid の図',
  'Mermaid may not allow this name in this kind of diagram. Try letters and digits.':'この種類の図では、Mermaid の決まりで日本語の名前を使えないことがあります。英数字でお試しください。','Mermaid or Orbfin could not draw that, so nothing was changed.':'図として描けなくなるので、変えませんでした。',
  Message:'やり取り','New branch':'新しい枝','New card':'新しいカード','New cause':'新しい要因','New class':'新しいクラス','New commit':'新しい記録','New event':'新しい出来事','New figure':'新しい図','New field':'新しい欄','New file':'新しいファイル','New group':'新しい囲み','New item':'新しい項目','New message':'新しいやり取り','New month':'新しい月','New part':'新しい部品','New participant':'新しい参加者','New series':'新しい案','New set':'新しい集まり','New state':'新しい状態','New step':'新しい手順','New system':'新しいシステム','New table':'新しい表','New task':'新しい作業','New use case':'新しい用途',
  'No part {n} in this figure.':'相手「{n}」が、この図の中に見つかりません。',None:'なし',Order:'重なり',Ordinary:'ふつう','Original color':'元の色',Outline:'枠の形',Part:'部品',Participant:'参加者',Period:'時期',Person:'人',Picture:'画像','Picture…':'画像…',
  'Positions carry meaning in this kind of diagram, so parts stay in place. Annotations and pictures can move.':'この種類の図は、位置が順番や値を表すため動かせません。注釈と画像は動かせます。','Press a part. Esc cancels.':'部品の上を押してください。Esc でやめます。','Press the part or line to annotate. Esc cancels.':'注釈を付けたい部品か線を押してください。Esc でやめます。',
  'Press to add. Pull to a part to connect.':'押すと追加、別の部品まで引くと接続','Press what this annotation is about. Esc cancels.':'注釈を付ける相手を押してください。Esc でやめます。','Pull this end to another part.':'引くと、つなぐ相手を変えられます','Pull to a part to connect.':'別の部品まで引くとつながります。','Pull to a participant to add a message.':'相手まで引くと、やり取りを追加','Pull to move this end. Shift turns in steps of 15°.':'引いて端を動かす。Shift で15度ずつ','Pull to change the size.':'引いて大きさを変える','Pull to rotate. Shift turns in steps of 15°.':'引いて回す。Shift で15度ずつ。押すと角度を選べます',
  'Put a picture beside it…':'画像を添える…',Relation:'関係','Release over the part to connect.':'つなぐ相手の上で離してください。','Remove frame':'囲みを外す','Remove the small picture':'角の画像を外す','Removed, and joined the parts on both sides.':'削除して、前後をつなぎ直しました。','Replace picture…':'画像を替える…','Replaced the picture. Check where the annotations point.':'画像を替えました。注釈の位置を確かめてください。','Reset position':'位置を戻す','Returned to the automatic layout.':'自動配置に戻しました。',
  Reverse:'逆向き',Right:'右へ','Right-click the picture to annotate a point in it.':'画像の上で右クリックすると、画像の中にも注釈を付けられます。',Rotate:'回す',Selected:'選択中',Shape:'図形','Small picture on the corner…':'角に小さく載せる…',Source:'記法',Storage:'保存',Taller:'下を広げる','Taller at the top':'上を広げる',Text:'文字','That cannot be done here.':'この場所では、その操作はできません。','The figure is selected. Press again to delete it.':'図を選びました。もう一度押すと削除します。',
  'The source cannot be read. Showing the figure before the change.':'記法を読めないので、前の図を表示しています。','The source cannot be read.':'記法を読めません。','This figure is empty.':'この図はまだ空です。','The picture cannot go into this figure now.':'今はこの図に画像を入れられません。','Select a part of the diagram first, then paste the picture.':'先に図の部品を選んでから、画像を貼り付けてください。','This picture could not be read. Use PNG, JPEG or WebP.':'この画像は読めませんでした。PNG、JPEG、WebP を選んでください。',Up:'上へ',Wider:'右を広げる','Wider on the left':'左を広げる',Words:'文字','Write a note':'説明を書く',has:'持つ',newField:'新しい属性',newMethod:'新しい操作',uses:'使う',
  Attribute:'属性',Method:'操作',Association:'関連',Inheritance:'継承',Realization:'実現',Composition:'持つ(強い)',Aggregation:'持つ(弱い)',Dependency:'依存','Line only':'線だけ','Count at start':'元の数','Count at end':'先の数',
  Rectangle:'四角',Circle:'丸',Ellipse:'楕円',Diamond:'ひし形',Triangle:'三角','Straight line':'直線',Polygon:'多角形',Corners:'角の数',Cylinder:'円柱','Speech bubble':'吹き出し','Block arrow':'太い矢印',Star:'星',Rounded:'角丸',Database:'データベース',Hexagon:'六角形','Input and output':'入出力',Decision:'ひし形',
  Arrow:'矢印','Arrows at both ends':'両矢印','Dashed arrow':'点線の矢印','Thick arrow':'太い矢印','No arrowhead':'矢印なし',Solid:'実線','Dashed (reply)':'点線(返事)','Does not wait':'待たない',Lost:'届かない',Fill:'塗る','Bring forward':'前へ','Send backward':'後ろへ',
  'Note with a leader':'引き出し線と説明',Number:'番号',Frame:'囲み枠','Magnified detail':'拡大図',Connections:'つながり',Design:'設計',Planning:'計画',Thinking:'考える',Numbers:'数字','Shapes and sketches':'図形とポンチ絵'
}};
let currentLanguage='en';
function setLanguage(tag) {
  tag??=globalThis.document?.documentElement.lang||globalThis.navigator?.language||'en';
  currentLanguage=has(words,tag.split('-')[0].toLowerCase())?tag.split('-')[0].toLowerCase():'en';
}
const T=(key,n)=>(words[currentLanguage]?.[key]??key).replace('{n}',()=>n);
// Labels that a new part may carry, to find it in the redrawn diagram.
const newTexts=()=>Object.keys(words.ja).filter(k=>/^(New |Period$)/.test(k)).map(k=>T(k)).concat('New item','NewEvent');

// Small tools for editing source text line by line.
const escapeText=s=>String(s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const escapeRegExp=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
const indentOf=line=>line.match(/^\s*/)[0];
const letter='[\\p{L}\\p{N}_]';
// A pattern that matches s only as a whole word, in any script.
const wholeWord=(s,flags='')=>new RegExp('(?<!'+letter+')'+escapeRegExp(s)+'(?!'+letter+')','u'+flags);
function freshId(source,stem) {
  let i=1;
  while(wholeWord(stem+i).test(source))i++;
  return stem+i;
}
function splice(source,at,remove,...lines) {
  const rows=source.split('\n');
  rows.splice(at,remove,...lines);
  return rows.join('\n');
}
// YAML has its own comments, so there the lines of Orbfin start with # %%.
const isComment=line=>/^\s*(#\s*)?%%/.test(line);
// The line after the last statement. Comments and matches of skip stay below.
function tailOf(source,skip=/^\s*(#\s*)?%%/) {
  const rows=source.split('\n');
  let i=rows.length;
  while(i>1&&(!rows[i-1].trim()||skip.test(rows[i-1])))i--;
  return i;
}
// Text of a Mermaid label. Quotes and line breaks need its own escapes.
const plainLabel=s=>/^[\p{L}\p{N} 　、。？?！!・ー_-]+$/u.test(s)&&!/^(end|graph|subgraph|default|class|style|click)$/i.test(s.trim());
function writeLabel(s) {
  s=s.replace(/"/g,'#quot;').replace(/\n/g,'<br/>');
  return plainLabel(s)?s:'"'+s+'"';
}
const readLabel=s=>s.trim().replace(/^"([\s\S]*)"$/,'$1').replace(/#quot;/g,'"').replace(/<br\s*\/?>/g,'\n');
const pairs=list=>{
  // Connectors between the same pair count in source order: a->b, a->b#2.
  const count=new Map();
  return list.map(e=>{
    const pair=e.from+'->'+e.to,k=(count.get(pair)||0)+1;
    count.set(pair,k);return pair+(k>1?'#'+k:'');
  });
};
const sameKey=(a,b)=>!!a&&!!b&&['k','id','i','n','line','text'].every(p=>a[p]===b[p]);

const colorNames=['blue','navy','mint','amber','red','purple','pink','gray'];
const swatches=(now,run)=>colorNames.map(c=>({label:T(c),swatch:palette[c][1],on:now===c,run:run(c)}));
// Mermaid's style line for one part.
const partStyle={
  line:id=>new RegExp('^\\s*style\\s+'+escapeRegExp(id)+'\\s'),
  color(source,id) {
    const stroke=source.split('\n').find(l=>this.line(id).test(l))?.match(/stroke:(#[0-9a-f]{6})/i)?.[1].toLowerCase();
    return colorNames.find(c=>palette[c][1]===stroke);
  },
  set(source,id,color) {
    const rows=source.split('\n'),i=rows.findIndex(l=>this.line(id).test(l));
    const [fill,stroke,ink]=palette[color]??[],text='  style '+id+' fill:'+fill+',stroke:'+stroke+',color:'+ink;
    if(i>=0)color?rows[i]=text:rows.splice(i,1);
    else if(color)rows.splice(tailOf(source),0,text);
    return rows.join('\n');
  },
  drop:(source,id)=>source.split('\n').filter(l=>!new RegExp('^\\s*(style|class|click)\\s+'+escapeRegExp(id)+'\\s').test(l)).join('\n'),
  tool(source,key) {
    const put=c=>s=>({source:partStyle.set(s,key.id,c),select:key});
    return {label:T('Color'),icon:'color',items:[...swatches(this.color(source,key.id),put),{label:T('Original color'),run:put(null)}]};
  }
};

// Icons of the menus and buttons. Line art on a 24 x 24 grid.
const glyphs={
  zenuml:'<path d="M5 3v18M19 3v18M5 8h13m-3-3 3 3-3 3"/><rect x="17" y="8" width="4" height="9" fill="var(--orbfin-paper)"/>',
  json:'<path d="M9 4c-3 0-3 1-3 4s0 3-3 4c3 1 3 1 3 4s0 4 3 4M15 4c3 0 3 1 3 4s0 3 3 4c-3 1-3 1-3 4s0 4-3 4"/>',
  yaml:'<path d="M4 5h7M8 10h9M12 15h8M8 20h6M4 5v15h4M4 10h4M8 10v5h4"/>',
  flowchart:'<rect x="2" y="4" width="7" height="6" rx="1"/><rect x="15" y="4" width="7" height="6" rx="1"/><path d="M9 7h6M18.5 10v5"/><path d="m18.5 14 4 3.5-4 3.5-4-3.500z"/>',
  swimlane:'<path d="M2 4h20v16H2zM2 12h20M6 4v16"/><path d="M9 8h4v8h5"/>',
  agentflow:'<rect x="4" y="8" width="12" height="10" rx="3"/><path d="M10 8V4M8 13v1M12 13v1M16 13h6m-3-3 3 3-3 3"/>',
  sequence:'<path d="M5 3v18M19 3v18M5 8h13m-3-3 3 3-3 3M19 16H6m3-3-3 3 3 3"/>',
  class:'<path d="M4 3h16v18H4zM4 9h16M4 15h16"/>',
  state:'<circle cx="5" cy="12" r="3"/><rect x="14" y="8" width="8" height="8" rx="3"/><path d="M8 12h6"/>',
  er:'<path d="M2 5h8v14H2zM2 10h8M14 5h8v14h-8zM14 10h8M10 15h4"/>',
  usecase:'<circle cx="5" cy="6" r="2"/><path d="M5 8v6M2 10h6M5 14l-3 5M5 14l3 5"/><ellipse cx="17" cy="12" rx="5" ry="4"/>',
  requirement:'<path d="M4 3h16v18H4zM8 9l2 2 4-4M8 16h8"/>',
  c4:'<circle cx="12" cy="5" r="3"/><rect x="3" y="12" width="18" height="9" rx="2"/>',
  architecture:'<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/><path d="M10 6.500h4M17.5 10v4"/>',
  block:'<path d="M3 4h8v7H3zM13 4h8v7h-8zM3 13h18v7H3z"/>',
  eventmodeling:'<path d="M2 12h20"/><path d="M4 5h5v4H4zM10 15h5v4h-5zM16 5h5v4h-5z"/>',
  packet:'<path d="M2 8h20v8H2zM7 8v8M12 8v8M17 8v8"/>',
  railroad:'<path d="M2 8h5M17 8h5M4.5 8c0 9 2 9 4 9h7c2 0 4 0 4-9"/><rect x="7" y="4" width="10" height="8" rx="4"/>',
  treeview:'<path d="M4 3v16h6M4 11h6"/><path d="M13 9h8M13 17h8M8 4h9"/>',
  gantt:'<path d="M3 5h8M7 10h9M12 15h9M3 3v18h18"/>',
  timeline:'<path d="M2 12h20"/><circle cx="6" cy="12" r="2"/><circle cx="13" cy="12" r="2"/><circle cx="19" cy="12" r="2"/><path d="M6 10V5M13 14v5M19 10V5"/>',
  kanban:'<path d="M3 4h5v16H3zM10 4h5v10h-5zM17 4h5v13h-5z"/>',
  journey:'<circle cx="12" cy="12" r="9"/><path d="M8 14c1 2 2.5 3 4 3s3-1 4-3M9 9v1M15 9v1"/>',
  gitgraph:'<circle cx="6" cy="5" r="2"/><circle cx="6" cy="19" r="2"/><circle cx="18" cy="9" r="2"/><path d="M6 7v10M18 11c0 4-12 2-12 6"/>',
  mindmap:'<circle cx="12" cy="12" r="3"/><path d="M9 11 4 6M9 13l-5 5M15 11l5-5M15 13l5 5"/>',
  quadrant:'<path d="M3 3h18v18H3zM12 3v18M3 12h18"/><circle cx="16.5" cy="7" r="1"/>',
  ishikawa:'<path d="M2 12h16M18 9l4 3-4 3zM6 5l4 7M12 5l4 7M6 19l4-7M12 19l4-7"/>',
  venn:'<circle cx="9" cy="12" r="6"/><circle cx="15" cy="12" r="6"/>',
  wardley:'<path d="M3 3v18h18"/><circle cx="8" cy="7" r="1.5"/><circle cx="14" cy="12" r="1.5"/><path d="m9 8 4 3M15 13l4 3"/>',
  cynefin:'<path d="M3 3c8 4 10 10 18 18M21 3C13 7 11 13 3 21"/>',
  pie:'<path d="M12 3a9 9 0 1 0 9 9h-9z"/><path d="M15 3a7 7 0 0 1 6 6h-6z"/>',
  xychart:'<path d="M3 3v18h18M7 17v-5M12 17V8M17 17v-8"/><path d="m6 8 5-4 7 2"/>',
  radar:'<path d="m12 3 9 7-3.5 10h-11L3 10z"/><path d="m12 8 4 3-2 5h-4l-2-4z"/>',
  sankey:'<path d="M3 5c9 0 9 3 18 3M3 10c9 0 9 0 18 0M3 14c9 0 9 5 18 5"/><path d="M3 3v14M21 6v15"/>',
  treemap:'<path d="M3 3h18v18H3zM13 3v18M13 11h8M3 14h10"/>',
  shapes:'<rect x="3" y="4" width="8" height="6"/><circle cx="17" cy="16" r="4"/><path d="m8 10 5 4M3 20h7"/>',
  blank:'<path d="M3 5h18v14H3z" stroke-dasharray="3 3"/><path d="M12 9v6M9 12h6"/>',
  force:'<path d="M3 19h18L3 8zM12 12V4m-3 3 3-3 3 3"/>',
  layout:'<path d="M3 3h18v18H3zM7 7h4v4H7zM14 7h3v3h-3zM7 15h10"/>',
  badge:'<circle cx="12" cy="12" r="9"/><path d="M10 9.5 12.5 8v8"/>',
  explain:'<rect x="10" y="3" width="12" height="8" rx="1"/><circle cx="4" cy="19" r="1.5"/><path d="m5 18 6-7"/>',
  zoom:'<circle cx="10" cy="10" r="7"/><path d="m15 15 6 6M10 7v6M7 10h6"/>',
  photo:'<rect x="3" y="5" width="18" height="14" rx="1"/><circle cx="8" cy="10" r="1.5"/><path d="m5 18 5-5 3 3 3-4 5 6"/>',
  save:'<path d="M12 4v12m-4-4 4 4 4-4M4 15v5h16v-5"/>',
  open:'<path d="M12 16V4m-4 4 4-4 4 4M4 15v5h16v-5"/>',
  frame:'<path d="M4 6h16v12H4z" stroke-dasharray="3 2.5"/>',
  alignleft:'<path d="M3 4v16M7 7h13v4H7zM7 15h8v3H7z"/>',
  aligncenter:'<path d="M12 3v4M12 11v4M12 18v3M5 7h14v4H5zM8 15h8v3H8z"/>',
  alignright:'<path d="M21 4v16M4 7h13v4H4zM9 15h8v3H9z"/>',
  line:'<path d="M4 20 20 4"/>',
  polygon:'<path d="m12 3 8 4.5v9L12 21l-8-4.500v-9z"/>',
  box:'<rect x="3" y="6" width="18" height="12" rx="1"/>',
  circle:'<circle cx="12" cy="12" r="8"/>',
  diamond:'<path d="m12 3 9 9-9 9-9-9z"/>',
  triangle:'<path d="m12 4 9 16H3z"/>',
  cylinder:'<ellipse cx="12" cy="6" rx="8" ry="3"/><path d="M4 6v12c0 1.7 3.6 3 8 3s8-1.3 8-3V6"/>',
  cloud:'<path d="M7 18a5 5 0 1 1 1-9.800A6 6 0 0 1 19.5 11 3.6 3.6 0 0 1 18 18z"/>',
  callout:'<path d="M3 4h18v12h-9l-5 5v-5H3z"/>',
  text:'<path d="M5 6V4h14v2M12 4v16M9 20h6"/>',
  arrow:'<path d="M3 9h10V4l8 8-8 8v-5H3z"/>',
  star:'<path d="m12 3 2.7 6 6.3.6-4.8 4.2 1.5 6.2-5.7-3.400L6.3 20l1.5-6.200L3 9.6 9.3 9z"/>',
  round:'<rect x="3" y="6" width="18" height="12" rx="6"/>',
  hexagon:'<path d="M7 5h10l4 7-4 7H7l-4-7z"/>',
  parallelogram:'<path d="M7 6h14l-4 12H3z"/>',
  connections:'<circle cx="5" cy="12" r="2.5"/><circle cx="19" cy="6" r="2.5"/><circle cx="19" cy="18" r="2.5"/><path d="m7 11 9-4M7 13l9 4"/>',
  design:'<path d="M4 20 16 4l4 3L8 23zM3 3h7v7"/>',
  plan:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 2v5M16 2v5"/>',
  think:'<path d="M9 18h6M10 21h4M8 15a6.5 6.5 0 1 1 8 0z"/>',
  data:'<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
  code:'<path d="m8 7-5 5 5 5M16 7l5 5-5 5"/>',
  plus:'<path d="M12 5v14M5 12h14"/>',
  delete:'<path d="M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14"/>',
  color:'<path d="M12 3s7 7 7 11a7 7 0 0 1-14 0c0-4 7-11 7-11z"/>',
  flip:'<path d="M4 8h15m-4-4 4 4-4 4M20 17H5m4-4-4 4 4 4"/>',
  up:'<path d="M12 20V5m-6 6 6-6 6 6"/>',
  down:'<path d="M12 4v15m-6-6 6 6 6-6"/>',
  left:'<path d="M20 12H5m6-6-6 6 6 6"/>',
  right:'<path d="M4 12h15m-6-6 6 6-6 6"/>',
  icon:'<circle cx="12" cy="12" r="9"/><path d="M12 7v10M7 12h10"/>',
  copy:'<rect x="8" y="8" width="13" height="13" rx="1"/><path d="M16 8V3H3v13h5"/>',
  undo:'<path d="M8 4 3 9l5 5M3 9h11a6 6 0 0 1 0 12h-3"/>',
  dash:'<path d="M3 12h4M10 12h4M17 12h4"/>',
  fill:'<rect x="4" y="4" width="16" height="16" fill="currentColor"/>',
  rotate:'<path d="M20 12a8 8 0 1 1-3-6l3 2M20 3v5h-5"/>',
  note:'<path d="M4 4h16v11l-5 5H4zM15 20v-5h5"/>',
  list:'<path d="M4 6h16M4 12h10M4 18h13"/>',
  ellipse:'<ellipse cx="12" cy="12" rx="9" ry="6"/>',
  person:'<circle cx="12" cy="7" r="4"/><path d="M4 21c0-9 16-9 16 0"/>',
  layers:'<path d="m12 3 9 5-9 5-9-5zM3 13l9 5 9-5"/>'
};
const glyph=name=>'<svg class="orbfin-glyph" viewBox="0 0 24 24" aria-hidden="true">'+(glyphs[name]??'')+'</svg>';

// Flowcharts and swimlanes. Read the source line by line and rewrite only the
// lines that an edit touches.
const flowShapes=[['(((',')))'],['((','))','Circle','circle'],['([','])','Rounded','round'],['[[',']]'],['[(',')]','Database','cylinder'],['{{','}}','Hexagon','hexagon'],
  ['[/','/]','Input and output','parallelogram'],['[\\','\\]'],['[',']','Rectangle','box'],['(',')'],['{','}','Decision','diamond'],['>',']']];
const flow={
  token(s) {
    const id=s.match(/^[\p{L}\p{N}_]+(?:[-.](?=[\p{L}\p{N}_])[\p{L}\p{N}_]+)*/u)?.[0];
    if(!id)return null;
    const t={id,shape:null};let n=id.length;
    for(const shape of flowShapes)if(s.startsWith(shape[0],n)){
      const a=n+shape[0].length;let z;
      if(s[a]==='"'){const q=s.indexOf('"',a+1);z=q<0?-1:s.indexOf(shape[1],q)}
      else z=s.indexOf(shape[1],a);
      if(z<0)return null;
      t.shape=shape;t.label=readLabel(s.slice(a,z));n=z+shape[1].length;break;
    }
    const at=s.slice(n).match(/^@\{[^}]*\}/);
    if(at){
      t.at=at[0];n+=at[0].length;
      const label=at[0].match(/label:\s*"([^"]*)"/);
      if(label)t.label=readLabel(label[1]);
    }
    n+=s.slice(n).match(/^:::[\w-]+/)?.[0].length??0;
    t.raw=s.slice(0,n);return t;
  },
  link(s) {
    // An edge may carry its own id: e1@-->
    const own=s.match(/^[\w-]+@(?=[<xo]?[-=.])/)?.[0]??'';
    s=s.slice(own.length);
    let m=s.match(/^([<xo]?(?:--+[->xo]|==+[=>xo]|-\.+-[>xo]?))(?:\s*\|\s*("[^"]*"|[^|]*?)\s*\|)?/);
    if(m)return {length:own.length+m[0].length,arrow:own+m[1],label:m[2]===undefined?'':readLabel(m[2])};
    m=s.match(/^[<xo]?(?:--|==|-\.)\s+(.+?)\s+(--+[->xo]|==+[=>xo]|\.+-[>xo]?)/);
    return m&&{length:own.length+m[0].length,arrow:own+(m[2][0]==='.'?'-':'')+m[2],label:readLabel(m[1])};
  },
  parse(source) {
    const M={nodes:{},edges:[],groups:[],lines:[],direction:'TB',lanes:/^\s*swimlane/m.test(source)},stack=[];
    source.split('\n').forEach((raw,line)=>{
      const L={raw,line,kind:'other',ids:[]},s=raw.trim();M.lines.push(L);
      let m=s.match(/^(?:flowchart|graph|swimlane)(?:-\w+)?\b\s*(\w*)/);
      if(m){if(m[1])M.direction=m[1];return}
      if(m=s.match(/^subgraph\s+(.*)$/)){
        const t=this.token(m[1]),g=t&&t.raw===m[1].trim()?{id:t.id,title:t.label??t.id}:{id:null,title:readLabel(m[1])};
        Object.assign(g,{line,end:null,i:M.groups.length});M.groups.push(g);stack.push(g);return;
      }
      if(s==='end'){const g=stack.pop();if(g)g.end=line;return}
      if(!s||/^(%%|style\s|classDef\s|class\s|linkStyle\s|click\s|direction\s|---|title)/.test(s))return;
      let rest=s.replace(/;$/,'');const groups=[],links=[];
      for(;;){
        const group=[];
        for(;;){
          const t=this.token(rest);
          if(!t)return;
          group.push(t);rest=rest.slice(t.raw.length).trimStart();
          if(rest[0]!=='&')break;
          rest=rest.slice(1).trimStart();
        }
        groups.push(group);
        if(!rest)break;
        const k=this.link(rest);
        if(!k)return;
        links.push(k);rest=rest.slice(k.length).trimStart();
      }
      L.kind=links.length?'edge':'node';L.edges=[];L.tokens=groups.flat();
      for(const t of L.tokens){
        L.ids.push(t.id);
        const n=M.nodes[t.id]??={id:t.id,line,group:stack.at(-1)??null};
        n.last=line;
        if((t.shape||t.label!==undefined)&&!n.token){n.token=t;n.at=line}
      }
      links.forEach((k,i)=>{
        for(const a of groups[i])for(const b of groups[i+1]){
          const e={a,b,from:a.id,to:b.id,arrow:k.arrow,label:k.label,line,i:M.edges.length};
          M.edges.push(e);L.edges.push(e);
        }
      });
    });
    return M;
  },
  // Put each connector of a touched line on a line of its own, then let change
  // return its replacement: a list of connectors, null to remove, undefined to keep.
  edit(source,touch,change,gone=[]) {
    const M=this.parse(source),out=[];let at=null;
    for(const L of M.lines){
      if(L.kind==='edge'&&L.edges.some(touch)){
        const seen=new Set(),say=t=>seen.has(t.id)||!t.raw?t.id:(seen.add(t.id),t.raw);
        for(const e of L.edges){
          let next=change(e);
          if(next===undefined)next=[e];
          at=out.length;
          for(const x of next??[])out.push(indentOf(L.raw)+say(x.a)+' '+x.arrow+(x.label?'|'+writeLabel(x.label)+'|':'')+' '+say(x.b));
          if(next)at=out.length;
        }
      }else if(L.kind==='node'&&L.ids.some(i=>gone.includes(i))){
        const rest=L.tokens.filter(t=>!gone.includes(t.id));at??=out.length;
        if(rest.length)out.push(indentOf(L.raw)+rest.map(t=>t.raw).join(' & '));
      }else out.push(L.raw);
    }
    // Keep parts whose only mention, or whose label, went with a connector.
    const text=out.join('\n'),N=this.parse(text);
    const lost=Object.values(M.nodes).filter(n=>!gone.includes(n.id)&&(!N.nodes[n.id]||n.token&&!N.nodes[n.id].token));
    return lost.length?splice(text,at??out.length,0,...lost.map(n=>'  '+(n.token?.raw??n.id))):text;
  },
  change(source,i,next){return this.edit(source,e=>e.i===i,e=>e.i===i?next(e):undefined)},
  items(M) {
    const targets=pairs(M.edges);
    return [...M.groups.map(g=>({key:{k:'group',i:g.i},target:g.id??JSON.stringify(g.title),line:g.line})),
      ...M.edges.map((e,i)=>({key:{k:'edge',i},target:targets[i],line:e.line})),
      ...Object.values(M.nodes).map(n=>({key:{k:'node',id:n.id},target:n.id,line:n.at??n.line}))];
  },
  name:(M,key)=>key.k==='node'?M.nodes[key.id]?.token?.label??key.id:key.k==='edge'?M.edges[key.i]?.label??'':M.groups[key.i]?.title,
  rename(source,key,name) {
    const M=this.parse(source);
    if(key.k==='edge')return {source:this.change(source,key.i,e=>[{...e,label:name}])};
    if(!name.trim())return {source};
    if(key.k==='group'){
      const g=M.groups[key.i],text=indentOf(M.lines[g.line].raw)+'subgraph '+(g.id?g.id+'['+writeLabel(name)+']':writeLabel(name));
      return {source:splice(source,g.line,1,text),renamed:g.id?{}:{[JSON.stringify(g.title)]:JSON.stringify(name)}};
    }
    const n=M.nodes[key.id],t=n.token;
    if(t?.at&&!t.shape){
      const text='label: "'+name.replace(/"/g,'#quot;').replace(/\n/g,'<br/>')+'"';
      return {source:this.replace(source,n,t.raw,/label:/.test(t.at)?t.raw.replace(/label:\s*"[^"]*"/,()=>text):t.raw.replace(/@\{\s*/,()=>'@{ '+text+', '))};
    }
    const shape=t?.shape??['[',']'],rest=t?t.raw.slice(t.raw.lastIndexOf(shape[1])+shape[1].length):'';
    return {source:this.replace(source,n,t?.raw??n.id,n.id+shape[0]+writeLabel(name)+shape[1]+rest)};
  },
  replace(source,n,from,to) {
    const line=n.at??n.line,text=source.split('\n')[line],m=text.match(new RegExp('(^|[^\\p{L}\\p{N}_])'+escapeRegExp(from),'u'));
    return m?splice(source,line,1,text.slice(0,m.index+m[1].length)+to+text.slice(m.index+m[0].length)):source;
  },
  tail:source=>tailOf(source,/^\s*(%%|(style|classDef|class|linkStyle|click)\s)/),
  // A new part joins the group of the part it extends.
  extend(source,id,back=false) {
    const M=this.parse(source),n=M.nodes[id],w=freshId(source,'n'),part=w+'['+T('New part')+']',end=n.group?w:part;
    let out=splice(source,back||n.group?this.tail(source):n.last+1,0,(back||n.group?'  ':indentOf(M.lines[n.last].raw))+(back?end+' --> '+id:id+' --> '+end));
    if(n.group)out=splice(out,n.line+1,0,indentOf(M.lines[n.line].raw)+part);
    return {source:out,select:{k:'node',id:w},edit:true};
  },
  // A connector can only name a group that has an id.
  groupId(source,i) {
    const g=this.parse(source).groups[i];
    if(g.id)return [source,g.id];
    const id=freshId(source,'g');
    return [splice(source,g.line,1,indentOf(source.split('\n')[g.line])+'subgraph '+id+'['+writeLabel(g.title)+']'),id,{[JSON.stringify(g.title)]:id}];
  },
  add(source) {
    const w=freshId(source,'n'),M=this.parse(source),lane=M.lanes&&M.groups.at(-1);
    return {source:splice(source,lane?lane.end:this.tail(source),0,(lane?'    ':'  ')+w+'['+T('New part')+']'),select:{k:'node',id:w},edit:true};
  },
  addGroup(source) {
    const w=freshId(source,'n'),g=freshId(source,'g'),i=this.parse(source).groups.length;
    return {source:splice(source,this.tail(source),0,'  subgraph '+g+'['+T('New group')+']','    '+w+'['+T('New part')+']','  end'),select:{k:'group',i},edit:true};
  },
  addInside(source,i) {
    const g=this.parse(source).groups[i],w=freshId(source,'n');
    return {source:splice(source,g.end,0,indentOf(source.split('\n')[g.line])+'  '+w+'['+T('New part')+']'),select:{k:'node',id:w},edit:true};
  },
  between(source,i) {
    const M=this.parse(source),e=M.edges[i],w=freshId(source,'n'),n=M.nodes[e.from],lane=M.lanes&&n.group,part=w+'['+T('New part')+']';
    let out=this.change(source,i,q=>[{...q,b:{id:w,raw:lane?w:part}},{a:{id:w},b:q.b,arrow:q.arrow.replace(/^.*@/,''),label:''}]);
    if(lane)out=splice(out,n.line+1,0,'    '+part);
    return {source:out,select:{k:'node',id:w},edit:true,renamed:{[pairs(M.edges)[i]]:e.from+'->'+w}};
  },
  joins:key=>key.k==='node'||key.k==='group',
  connect(source,a,b) {
    const renamed={},end=key=>{
      if(key.k==='node')return key.id;
      if(key.k!=='group')return null;
      const [next,id,names]=this.groupId(source,key.i);
      source=next;Object.assign(renamed,names);return id;
    };
    const x=end(a),y=end(b);
    if(!x||!y||x===y)return null;
    const M=this.parse(source),holds=(g,id)=>{
      const G=M.groups.find(q=>q.id===g),line=M.nodes[id]?.line??M.groups.find(q=>q.id===id)?.line;
      return G&&line>G.line&&line<G.end;
    };
    if(holds(x,y)||holds(y,x))return {source:null,say:T('A group cannot connect to a part inside it.')};
    const loose=a.k==='node'&&b.k==='node'&&!M.nodes[x].group&&!M.nodes[y].group;
    const at=loose?Math.max(M.nodes[x].last,M.nodes[y].last)+1:this.tail(source);
    const out=splice(source,at,0,'  '+x+' --> '+y);
    return {source:out,renamed,select:{k:'edge',i:this.parse(out).edges.findIndex(e=>e.line===at)}};
  },
  // Move one end of a connector to another part.
  reconnect(source,i,end,key) {
    let id=key.id,renamed={};
    if(key.k==='group')[source,id,renamed={}]=this.groupId(source,key.i);
    else if(key.k!=='node')return null;
    const before=pairs(this.parse(source).edges)[i],out=this.change(source,i,e=>[{...e,[end]:{id}}]);
    const after=this.parse(out),e=after.edges[i];
    return {source:out,select:{k:'edge',i},renamed:{...renamed,...(e?{[before]:pairs(after.edges)[i]}:{})}};
  },
  remove(source,key) {
    const M=this.parse(source);
    if(key.k==='edge')return {source:this.change(source,key.i,()=>null)};
    if(key.k==='group'){
      // Take the frame away and keep what is inside.
      const g=M.groups[key.i],rows=source.split('\n').map((s,i)=>i>g.line&&i<g.end?s.replace(/^ {2}/,''):s);
      return {source:rows.filter((_,i)=>i!==g.line&&i!==g.end&&!(g.id&&M.lines[i].edges?.some(e=>e.from===g.id||e.to===g.id))).join('\n')};
    }
    const {id}=key,on=e=>e.from===id||e.to===id;
    const into=M.edges.filter(e=>e.to===id&&e.from!==id),from=M.edges.filter(e=>e.from===id&&e.to!==id);
    const join=into.length===1&&from.length===1&&into[0].from!==from[0].to;
    const out=this.edit(source,on,e=>!on(e)?undefined:join&&e.i===into[0].i?[{...e,b:from[0].b}]:null,[id]);
    return {source:partStyle.drop(out,id),say:join?T('Removed, and joined the parts on both sides.'):''};
  },
  tools(M,key,source) {
    const name={label:T('Text'),icon:'text',rename:true},remove={label:T('Delete'),icon:'delete',remove:true,run:s=>flow.remove(s,key)};
    if(key.k==='node')return [name,{label:T('Add next'),icon:'plus',run:s=>flow.extend(s,key.id)},
      {label:T('Shape'),icon:'diamond',items:flowShapes.filter(s=>s[2]).map(shape=>({label:T(shape[2]),icon:shape[3],on:M.nodes[key.id]?.token?.shape===shape,run:s=>{
        const n=flow.parse(s).nodes[key.id];
        return {source:flow.replace(s,n,n.token?.raw??n.id,n.id+shape[0]+writeLabel(n.token?.label??n.id)+shape[1]),select:key};
      }}))},partStyle.tool(source,key),remove];
    if(key.k==='group')return [name,{label:T('Add inside'),icon:'plus',run:s=>flow.addInside(s,key.i)},{...remove,label:T('Remove frame')}];
    const own=M.edges[key.i]?.arrow.match(/^.*@/)?.[0]??'',now=M.edges[key.i]?.arrow.slice(own.length);
    return [name,{label:T('Insert between'),icon:'plus',run:s=>flow.between(s,key.i)},
      {label:T('Reverse'),icon:'flip',run:s=>{
        const M=flow.parse(s),out=flow.change(s,key.i,e=>[{...e,a:e.b,b:e.a}]);
        return {source:out,select:key,renamed:{[pairs(M.edges)[key.i]]:pairs(flow.parse(out).edges)[key.i]}};
      }},
      {label:T('Line'),icon:'dash',items:[['-->','Arrow'],['-.->','Dashed arrow'],['==>','Thick arrow'],['---','No arrowhead']].map(([arrow,label])=>
        ({label:T(label),on:now===arrow,run:s=>({source:flow.change(s,key.i,e=>[{...e,arrow:own+arrow}]),select:key})}))},remove];
  },
  adds:M=>[{label:T('Part'),icon:'box',run:s=>flow.add(s)},...(M.lanes?[]:[{label:T('Group'),icon:'frame',run:s=>flow.addGroup(s)}])],
  // Buttons around the selection. Press to add, or pull to another part to connect.
  handles(M,key) {
    if(key.k==='edge')return [{at:'middle',label:T('Insert between'),run:s=>flow.between(s,key.i)}];
    const ahead={LR:'e',RL:'w',BT:'n'}[M.direction]??'s',behind={e:'w',w:'e',n:'s',s:'n'}[ahead];
    return ['n','e','s','w'].map(at=>({at,connect:true,label:T('Press to add. Pull to a part to connect.'),run:key.k==='node'?s=>flow.extend(s,key.id,at===behind):s=>{
      const [next,id,renamed]=flow.groupId(s,key.i),w=freshId(next,'n');
      return {source:splice(next,flow.tail(next),0,'  '+id+' --> '+w+'['+T('New part')+']'),select:{k:'node',id:w},edit:true,renamed};
    }}));
  }
};

// Sequence diagrams. Order carries meaning, so parts move by swapping lines.
const sequence={
  parse(source) {
    const M={actors:[],messages:[],notes:[],lines:source.split('\n')},seen=new Map();
    const see=id=>{
      if(!seen.has(id)){const a={id,label:id,line:null,type:'participant'};seen.set(id,a);M.actors.push(a)}
      return seen.get(id);
    };
    M.lines.forEach((raw,line)=>{
      const s=raw.trim();let m;
      if(/^(%%|sequenceDiagram|autonumber|(loop|alt|else|opt|par|and|end|rect|activate|deactivate|box|title|critical|break|option)\b)/.test(s))return;
      if(m=s.match(/^(?:create\s+)?(participant|actor)\s+(.+?)(?:\s+as\s+(.+))?$/)){Object.assign(see(m[2]),{type:m[1],label:readLabel(m[3]??m[2]),line});return}
      if(m=s.match(/^note\s+(over|left of|right of)\s+([^:]+?)\s*:\s*(.*)$/i)){
        const who=m[2].split(',').map(x=>x.trim());who.forEach(see);
        M.notes.push({line,i:M.notes.length,head:raw.slice(0,raw.indexOf(':')+1),who,text:readLabel(m[3])});return;
      }
      if(m=s.match(/^([^:]+?)\s*(<<-->>|<<->>|-->>|->>|-->|->|--x|-x|--\)|-\))\s*([+-]?)\s*([^:]+?)\s*:\s*(.*)$/)){
        see(m[1]);see(m[4]);
        M.messages.push({line,i:M.messages.length,from:m[1],to:m[4],arrow:m[2],active:m[3],text:readLabel(m[5])});
      }
    });
    return M;
  },
  items(M) {
    const targets=pairs(M.messages),nth=new Map();
    return [...M.messages.map((m,i)=>({key:{k:'message',i},target:targets[i],line:m.line})),
      ...M.actors.map(a=>({key:{k:'actor',id:a.id},target:a.id,line:a.line})),
      ...M.notes.map((n,i)=>{const c=(nth.get(n.text)??0)+1;nth.set(n.text,c);return {key:{k:'note',i},text:n.text,nth:c,line:n.line}})];
  },
  at:(M,key)=>key.k==='actor'?M.actors.find(a=>a.id===key.id):M[key.k==='message'?'messages':'notes'][key.i],
  name(M,key){const x=this.at(M,key);return x?.label??x?.text},
  text:s=>s.replace(/;/g,'#59;').replace(/\n/g,'<br/>').trim()||' ',
  put(source,i,change) {
    const M=this.parse(source),m=change(M.messages[i]);
    return splice(source,m.line,1,indentOf(M.lines[m.line])+m.from+m.arrow+m.active+m.to+': '+this.text(m.text));
  },
  rename(source,key,name) {
    const x=this.at(this.parse(source),key);
    if(key.k==='message')return {source:this.put(source,key.i,m=>({...m,text:name}))};
    if(key.k==='note')return {source:splice(source,x.line,1,x.head+' '+this.text(name)),renamed:{[JSON.stringify(x.text)]:JSON.stringify(name)}};
    if(!name.trim())return {source};
    const out=this.declare(source),a=this.at(this.parse(out),key);
    return {source:splice(out,a.line,1,indentOf(out.split('\n')[a.line])+a.type+' '+key.id+' as '+this.text(name))};
  },
  // Write out every participant, so that their order can be edited.
  declare(source) {
    const M=this.parse(source);
    if(M.actors.every(a=>a.line!==null))return source;
    const rows=M.lines.filter((_,i)=>!M.actors.some(a=>a.line===i));
    rows.splice(rows.findIndex(l=>/^\s*sequenceDiagram/.test(l))+1,0,...M.actors.map(a=>a.line===null?'  participant '+a.id:M.lines[a.line]));
    return rows.join('\n');
  },
  addActor(source,id) {
    const s=this.declare(source),M=this.parse(s),a=M.actors.find(x=>x.id===id)??M.actors.at(-1),w=freshId(s,'p');
    const at=(a?.line??M.lines.findIndex(l=>/^\s*sequenceDiagram/.test(l)))+1;
    return {source:splice(s,at,0,'  participant '+w+' as '+T('New participant')),select:{k:'actor',id:w},edit:true};
  },
  addMessage(source,i,from,to) {
    const M=this.parse(source),p=i===null?null:M.messages[i],at=p?p.line+1:tailOf(source);
    from??=p?.from??M.actors[0]?.id;to??=p?.to??(M.actors[1]??M.actors[0])?.id;
    if(!from)return {...this.addActor(source),say:T('Added a participant first.')};
    const out=splice(source,at,0,(p?indentOf(M.lines[p.line]):'  ')+from+'->>'+to+': '+T('New message'));
    return {source:out,select:{k:'message',i:this.parse(out).messages.findIndex(m=>m.line===at)},edit:true};
  },
  addNote(source,key) {
    const M=this.parse(source),x=this.at(M,key),message=key.k==='message',at=message?x.line+1:tailOf(source);
    const who=message?x.from===x.to?x.from:x.from+','+x.to:key.id;
    const out=splice(source,at,0,(message?indentOf(M.lines[x.line]):'  ')+'Note over '+who+': '+T('Memo'));
    return {source:out,select:{k:'note',i:this.parse(out).notes.findIndex(n=>n.line===at)},edit:true};
  },
  joins:key=>key.k==='actor',
  connect(source,a,b){return a.k==='actor'&&b.k==='actor'?this.addMessage(source,null,a.id,b.id):null},
  reconnect(source,i,end,key) {
    if(key.k!=='actor')return null;
    const before=pairs(this.parse(source).messages)[i],out=this.put(source,i,m=>({...m,[end==='a'?'from':'to']:key.id}));
    return {source:out,select:{k:'message',i},renamed:{[before]:pairs(this.parse(out).messages)[i]}};
  },
  remove(source,key) {
    const M=this.parse(source),x=this.at(M,key);
    if(key.k!=='actor')return {source:splice(source,x.line,1)};
    const gone=[...M.messages.filter(m=>m.from===key.id||m.to===key.id),...M.notes.filter(n=>n.who.includes(key.id))].map(q=>q.line);
    const activation=new RegExp('^\\s*(activate|deactivate|destroy)\\s+'+escapeRegExp(key.id)+'\\s*$');
    const rows=this.declare(source).split('\n'),D=this.parse(rows.join('\n')),cut=new Set([D.actors.find(a=>a.id===key.id).line,
      ...D.messages.filter(m=>m.from===key.id||m.to===key.id).map(m=>m.line),...D.notes.filter(n=>n.who.includes(key.id)).map(n=>n.line)]);
    return {source:rows.filter((l,i)=>!cut.has(i)&&!activation.test(l)).join('\n'),say:gone.length?T('Also removed {n} messages and notes.',gone.length):''};
  },
  swap(source,key,step) {
    const s=key.k==='actor'?this.declare(source):source,M=this.parse(s),list=key.k==='actor'?M.actors:M.messages;
    const i=key.k==='actor'?list.findIndex(a=>a.id===key.id):key.i,other=list[i+step];
    if(!other)return null;
    const rows=s.split('\n'),a=list[i].line,b=other.line;[rows[a],rows[b]]=[rows[b],rows[a]];
    return {source:rows.join('\n'),select:key.k==='actor'?key:{k:'message',i:i+step}};
  },
  tools(M,key) {
    const name={label:T('Text'),icon:'text',rename:true},remove={label:T('Delete'),icon:'delete',remove:true,run:s=>sequence.remove(s,key)};
    const note={label:T('Memo'),icon:'note',run:s=>sequence.addNote(s,key)};
    if(key.k==='note')return [name,remove];
    if(key.k==='actor'){
      const i=M.actors.findIndex(a=>a.id===key.id);
      return [name,{label:T('Add beside'),icon:'plus',run:s=>sequence.addActor(s,key.id)},
        {label:T('Left'),icon:'left',disabled:i===0,run:s=>sequence.swap(s,key,-1)},{label:T('Right'),icon:'right',disabled:i===M.actors.length-1,run:s=>sequence.swap(s,key,1)},
        {label:T('Look'),icon:'person',items:[['participant','Box','box'],['actor','Person','person']].map(([type,label,icon])=>({label:T(label),icon,on:M.actors[i]?.type===type,run:s=>{
          const out=sequence.declare(s),a=sequence.at(sequence.parse(out),key);
          return {source:splice(out,a.line,1,out.split('\n')[a.line].replace(/participant|actor/,type)),select:key};
        }}))},note,remove];
    }
    const put=change=>s=>({source:sequence.put(s,key.i,change),select:key}),now=M.messages[key.i]?.arrow;
    return [name,{label:T('Add below'),icon:'plus',run:s=>sequence.addMessage(s,key.i)},
      {label:T('Reverse'),icon:'flip',run:s=>{
        const out=put(m=>({...m,from:m.to,to:m.from}))(s);
        return {...out,renamed:{[pairs(sequence.parse(s).messages)[key.i]]:pairs(sequence.parse(out.source).messages)[key.i]}};
      }},
      {label:T('Line'),icon:'dash',items:[['->>','Solid'],['-->>','Dashed (reply)'],['-)','Does not wait'],['-x','Lost']].map(([arrow,label])=>({label:T(label),on:now===arrow,run:put(m=>({...m,arrow}))}))},
      {label:T('Up'),icon:'up',disabled:!key.i,run:s=>sequence.swap(s,key,-1)},{label:T('Down'),icon:'down',disabled:key.i===M.messages.length-1,run:s=>sequence.swap(s,key,1)},note,remove];
  },
  adds:()=>[{label:T('Participant'),icon:'box',run:s=>sequence.addActor(s)},{label:T('Message'),icon:'right',run:s=>sequence.addMessage(s,null)}],
  handles(M,key) {
    if(key.k==='message')return [{at:'below',label:T('Add below'),run:s=>sequence.addMessage(s,key.i)}];
    if(key.k!=='actor')return [];
    return [{at:'e',label:T('Add beside'),run:s=>sequence.addActor(s,key.id)},{at:'s',arrow:true,connect:true,label:T('Pull to a participant to add a message.'),run:s=>{
      const M=sequence.parse(s),i=M.actors.findIndex(a=>a.id===key.id);
      return sequence.addMessage(s,null,key.id,(M.actors[i+1]??M.actors[i-1]??M.actors[i]).id);
    }}];
  }
};

// Class diagrams.
const relationLine=/^([\p{L}\p{N}_]+)\s*("[^"]*")?\s*(<\|--|--\|>|<\|\.\.|\.\.\|>|\*--|--\*|o--|--o|<--|-->|<\.\.|\.\.>|--|\.\.)\s*("[^"]*")?\s*([\p{L}\p{N}_]+)\s*(?::\s*(.*))?$/u;
const classes={
  parse(source) {
    const M={classes:{},relations:[],lines:source.split('\n')};let open=null;
    const see=(id,line)=>M.classes[id]??={id,label:id,line:null,first:line,attributes:[],methods:[],end:null};
    const member=(c,line,text,head)=>{
      if(/^<<.*>>$/.test(text))c.kind={line,text:text.slice(2,-2)};
      else (/\(/.test(text)?c.methods:c.attributes).push({line,text,head});
    };
    M.lines.forEach((raw,line)=>{
      const s=raw.trim();let m;
      if(!s||/^(%%|classDiagram|(direction|style|note|namespace|classDef|cssClass)\s)/.test(s))return;
      if(open){if(s==='}'){open.end=line;open=null}else member(open,line,s,indentOf(raw));return}
      if(m=s.match(/^class\s+([\p{L}\p{N}_]+)(~[^~]*~)?\s*(?:\["([^"]*)"\])?\s*(:::[\w-]+)?\s*(\{)?\s*(\})?$/u)){
        const c=see(m[1],line);c.line=line;
        if(m[3])c.label=readLabel(m[3]);
        if(m[5]&&!m[6]){open=c;c.body=true}
        return;
      }
      if(m=s.match(/^<<(.+)>>\s+([\p{L}\p{N}_]+)$/u)){see(m[2],line).kind={line,text:m[1]};return}
      if(m=s.match(relationLine)){
        see(m[1],line);see(m[5],line);
        M.relations.push({line,i:M.relations.length,from:m[1],fromCount:m[2]??'',arrow:m[3],toCount:m[4]??'',to:m[5],text:readLabel(m[6]??'')});return;
      }
      if(m=s.match(/^([\p{L}\p{N}_]+)\s*:\s*(.+)$/u))member(see(m[1],line),line,m[2],indentOf(raw)+m[1]+' : ');
    });
    return M;
  },
  items(M) {
    const targets=pairs(M.relations);
    return [...M.relations.map((r,i)=>({key:{k:'relation',i},target:targets[i],line:r.line})),
      ...Object.values(M.classes).flatMap(c=>[...[...c.attributes.map((a,i)=>['attributes',a,i]),...c.methods.map((a,i)=>['methods',a,i])]
        .map(([n,a,i],row)=>({key:{k:'member',id:c.id,n,i},owner:c.id,row,line:a.line})),{key:{k:'class',id:c.id},target:c.id,line:c.line??c.first}])];
  },
  at:(M,key)=>key.k==='relation'?M.relations[key.i]:key.k==='member'?M.classes[key.id]?.[key.n][key.i]:M.classes[key.id],
  name(M,key){const x=this.at(M,key);return key.k==='class'?x?.label:x?.text},
  put(source,i,change) {
    const M=this.parse(source),r=change(M.relations[i]);
    return splice(source,r.line,1,indentOf(M.lines[r.line])+r.from+(r.fromCount&&' '+r.fromCount)+' '+r.arrow+(r.toCount&&' '+r.toCount)+' '+r.to+(r.text?' : '+r.text.replace(/\n/g,' '):''));
  },
  declare(source,id){const c=this.parse(source).classes[id];return c.line===null?splice(source,c.first,0,'  class '+id):source},
  rename(source,key,name) {
    name=name.trim();
    if(key.k==='relation')return {source:this.put(source,key.i,r=>({...r,text:name}))};
    if(!name)return {source};
    if(key.k==='member'){const m=this.at(this.parse(source),key);return {source:splice(source,m.line,1,m.head+name.replace(/[{}\n]/g,' '))}}
    const out=this.declare(source,key.id),{line}=this.parse(out).classes[key.id],row=out.split('\n')[line],label='["'+name.replace(/"/g,"'").replace(/\n/g,' ')+'"]';
    return {source:splice(out,line,1,/\["[^"]*"\]/.test(row)?row.replace(/\["[^"]*"\]/,()=>label):row.replace(new RegExp('class\\s+'+escapeRegExp(key.id)+'(?:~[^~]*~)?'),s=>s+label))};
  },
  addMember(source,id,n) {
    let out=this.declare(source,id);
    const c=this.parse(out).classes[id],row=out.split('\n')[c.line],pad=indentOf(row)+'  ',text=n==='attributes'?'+string '+T('newField'):'+'+T('newMethod')+'()';
    if(c.body)out=splice(out,n==='attributes'?(c.attributes.at(-1)?.line??c.kind?.line??c.line)+1:c.end,0,pad+text);
    else out=splice(out,c.line,1,row.replace(/\s*\{\s*\}\s*$/,'')+' {',pad+text,pad.slice(2)+'}');
    return {source:out,select:{k:'member',id,n,i:c[n].length},edit:true};
  },
  tail:source=>tailOf(source,/^\s*(%%|style\s)/),
  add(source,id,back) {
    const w=freshId(source,'C');
    return {source:splice(source,this.tail(source),0,'  class '+w+'["'+T('New class')+'"]',...(id?['  '+(back?w+' --> '+id:id+' --> '+w)]:[])),select:{k:'class',id:w},edit:true};
  },
  joins:key=>key.k==='class',
  connect(source,a,b) {
    if(![a,b].every(q=>q.k==='class'||q.k==='member'))return null;
    const out=splice(source,this.tail(source),0,'  '+a.id+' --> '+b.id);
    return {source:out,select:{k:'relation',i:this.parse(out).relations.length-1}};
  },
  reconnect(source,i,end,key) {
    if(!key.id)return null;
    const before=pairs(this.parse(source).relations)[i],out=this.put(source,i,r=>({...r,[end==='a'?'from':'to']:key.id}));
    return {source:out,select:{k:'relation',i},renamed:{[before]:pairs(this.parse(out).relations)[i]}};
  },
  remove(source,key) {
    const M=this.parse(source),x=this.at(M,key);
    if(key.k!=='class')return {source:splice(source,x.line,1)};
    const ends=M.relations.filter(r=>r.from===key.id||r.to===key.id),cut=new Set([...ends,...x.attributes,...x.methods,...(x.kind?[x.kind]:[])].map(q=>q.line));
    if(x.line!==null)for(let i=x.line;i<=(x.end??x.line);i++)cut.add(i);
    let out=M.lines.filter((_,i)=>!cut.has(i)).join('\n');
    const left=this.parse(out);
    // A class that only a relation mentioned stays in the diagram.
    for(const id of Object.keys(M.classes))if(id!==key.id&&!left.classes[id])out=splice(out,this.tail(out),0,'  class '+id);
    return {source:partStyle.drop(out,key.id),say:ends.length?T('Also removed {n} relations.',ends.length):''};
  },
  tools(M,key,source) {
    const name={label:T('Text'),icon:'text',rename:true},remove={label:T('Delete'),icon:'delete',remove:true,run:s=>classes.remove(s,key)};
    const member=(n,label)=>({label:T(label),icon:'plus',run:s=>classes.addMember(s,key.id,n)});
    if(key.k==='member')return [name,member(key.n,'Add below'),remove];
    if(key.k==='class'){
      const now=M.classes[key.id]?.kind?.text??'';
      return [name,member('attributes','Attribute'),member('methods','Method'),{label:T('Kind'),icon:'list',items:['','interface','abstract','enumeration'].map(kind=>({label:kind||T('Ordinary'),on:now===kind,run:s=>{
        const c=classes.parse(s).classes[key.id];
        let out=c.kind?splice(s,c.kind.line,1):s;
        if(kind){
          out=classes.declare(out,key.id);
          const d=classes.parse(out).classes[key.id];
          out=splice(out,d.line+1,0,d.body?'    <<'+kind+'>>':'  <<'+kind+'>> '+key.id);
        }
        return {source:out,select:key};
      }}))},partStyle.tool(source,key),remove];
    }
    const r=M.relations[key.i],put=change=>s=>({source:classes.put(s,key.i,change),select:key});
    const count=(f,label)=>({label:T(label),icon:'badge',items:['','1','0..1','*','1..*'].map(v=>({label:v||T('None'),on:r?.[f]===(v&&'"'+v+'"'),run:put(q=>({...q,[f]:v&&'"'+v+'"'}))}))});
    return [name,{label:T('Relation'),icon:'list',items:[['-->','Association'],['--|>','Inheritance'],['..|>','Realization'],['*--','Composition'],['o--','Aggregation'],['..>','Dependency'],['--','Line only']]
      .map(([arrow,label])=>({label:T(label),on:r?.arrow===arrow,run:put(q=>({...q,arrow}))}))},count('fromCount','Count at start'),count('toCount','Count at end'),
      {label:T('Reverse'),icon:'flip',run:s=>{
        const out=put(q=>({...q,from:q.to,to:q.from,fromCount:q.toCount,toCount:q.fromCount}))(s);
        return {...out,renamed:{[pairs(classes.parse(s).relations)[key.i]]:pairs(classes.parse(out.source).relations)[key.i]}};
      }},remove];
  },
  adds:()=>[{label:T('Class'),icon:'class',run:s=>classes.add(s)}],
  handles:(M,key)=>key.k==='class'?['n','e','s','w'].map(at=>({at,connect:true,label:T('Press to add. Pull to a part to connect.'),run:s=>classes.add(s,key.id,at==='n')})):[]
};

// Every other kind of diagram. Pair the text on screen with the line it came
// from, and edit whole lines.
const kindPatterns=[[/^(flowchart|graph)\b/,'flowchart'],[/^swimlane/,'swimlane'],[/^sequenceDiagram/,'sequence'],[/^classDiagram/,'class'],[/^agentflow/,'agentflow'],[/^stateDiagram/,'state'],
  [/^erDiagram/,'er'],[/^usecase/,'usecase'],[/^requirement/,'requirement'],[/^C4/,'c4'],[/^architecture/,'architecture'],[/^block/,'block'],[/^eventmodeling/,'eventmodeling'],
  [/^packet/,'packet'],[/^railroad/,'railroad'],[/^treeView/,'treeview'],[/^gantt/,'gantt'],[/^timeline/,'timeline'],[/^kanban/,'kanban'],[/^journey/,'journey'],[/^gitGraph/,'gitgraph'],
  [/^mindmap/,'mindmap'],[/^quadrant/,'quadrant'],[/^ishikawa/,'ishikawa'],[/^venn/,'venn'],[/^wardley/,'wardley'],[/^cynefin/,'cynefin'],[/^pie/,'pie'],[/^xychart/,'xychart'],
  [/^radar/,'radar'],[/^sankey/,'sankey'],[/^treemap/,'treemap'],[/^zenuml/,'zenuml'],[/^(json|yaml)\b/,'json']];
function mermaidKind(source) {
  // Skip front matter, directives and comments.
  const body=source.replace(/^\s*---\n[\s\S]*?\n---\s*(?=\n)/,'').split('\n').find(l=>l.trim()&&!isComment(l))?.trim()??'';
  return kindPatterns.find(([re])=>re.test(body))?.[1]??'other';
}
const nested=['mindmap','ishikawa','treeview','treemap','kanban'];
const hasIds=['state','er','usecase','c4','architecture','requirement','agentflow','venn'];
// Kinds in which one name appears on several lines.
const repeated=['sankey','wardley','eventmodeling','railroad','gitgraph','requirement'];
// The line that connects two parts, for kinds with free connections.
const connections={
  state:(a,b)=>'  '+a+' --> '+b, er:(a,b)=>'  '+a+' ||--o{ '+b+' : "'+T('has')+'"', usecase:(a,b)=>'  '+a+' --> '+b, agentflow:(a,b)=>'  '+a+' --> '+b,
  block:(a,b)=>'  '+a+' --> '+b, c4:(a,b)=>'  Rel('+a+', '+b+', "'+T('uses')+'")', architecture:(a,b)=>'  '+a+':R --> L:'+b, requirement:(a,b)=>'  '+a+' - satisfies -> '+b, zenuml:(a,b)=>'  '+a+'->'+b+': '+T('New message')
};
// New lines for each kind. s is the source, l the line above, id its part.
const additions={
  zenuml:(s,l)=>{const w=freshId(s,'P'),a=l.match(/^\s*([\p{L}\p{N}_]+)\s*->/u)?.[1];return a?['  '+a+'->'+w+': '+T('New message')]:null},
  state:(s,l,id)=>{const w=freshId(s,'s');return ['  '+w+': '+T('New state'),...(id?['  '+id+' --> '+w]:[])]},
  er:(s,l,id)=>{const w=freshId(s,'T');return [...(id?['  '+id+' ||--o{ '+w+' : "'+T('has')+'"']:[]),'  '+w+'["'+T('New table')+'"] {','    int id PK','  }']},
  gantt:(s,l)=>{const p=l.match(/:\s*(?:(?:milestone|active|done|crit),\s*)*(\w+),/)?.[1];return ['  '+T('New task')+' :'+freshId(s,'n')+', '+(p?'after '+p:new Date().toISOString().slice(0,10))+', 3d']},
  timeline:()=>['  '+T('Period')+' : '+T('New event')], kanban:s=>['    '+freshId(s,'k')+'['+T('New card')+']'], journey:s=>['    '+T('New step')+': 3: '+(s.match(/:\s*\d+\s*:\s*([^,\n]+)/)?.[1].trim()??T('Person'))],
  gitgraph:()=>['  commit id: "'+T('New commit')+'"'], mindmap:(s,l)=>[(indentOf(l).length>2?indentOf(l):'    ')+T('New branch')], ishikawa:(s,l)=>[(indentOf(l).length>2?indentOf(l):'    ')+T('New cause')],
  radar:(s,l)=>{const n=l.match(/\{(.*)\}/)?.[1].split(',').length;return n?['  curve '+freshId(s,'c')+'["'+T('New series')+'"]{'+Array(n).fill(50).join(', ')+'}']:null},
  quadrant:()=>['  '+T('New item')+': [0.5, 0.5]'], pie:()=>['  "'+T('New item')+'" : 10'], treemap:(s,l)=>[(indentOf(l)||'  ')+'"'+T('New item')+'": 20'],
  cynefin:(s,l)=>/"/.test(l)?[indentOf(l)+'"'+T('New item')+'"']:null, wardley:()=>['component "'+T('New part')+'" [0.5, 0.5]'], usecase:s=>['  '+freshId(s,'U')+'("'+T('New use case')+'")'],
  treeview:(s,l)=>[l.replace(/[^│├└─\s].*$/,T('New file')).replace('└','├')], packet:()=>['+16: "'+T('New field')+'"'], sankey:(s,l,id,text)=>text?[text+',New item,100']:null,
  c4:(s,l,id)=>{const w=freshId(s,'n');return ['  System('+w+', "'+T('New system')+'", "")',...(id?['  Rel('+id+', '+w+', "'+T('uses')+'")']:[])]},
  block:s=>['  '+freshId(s,'n')+'["'+T('New part')+'"]'], architecture:(s,l)=>['  service '+freshId(s,'n')+'(server)['+T('New part')+']'+(l.match(/\sin\s\w+/)?.[0]??'')],
  agentflow:(s,l,id)=>{const w=freshId(s,'n');return ['  '+w+'["'+T('New part')+'"]@{ shape: task }',...(id?['  '+id+' --> '+w]:[])]},
  requirement:s=>['  element '+freshId(s,'part')+' {','    type: "'+T('New part')+'"','  }'], venn:s=>['  set '+freshId(s,'S')+'["'+T('New set')+'"]'],
  eventmodeling:s=>['tf '+String(Math.max(0,...[...s.matchAll(/^\s*tf\s+(\d+)/gm)].map(m=>+m[1]))+1).padStart(2,'0')+' evt NewEvent']
};
// The first and last bit of a packet field, and a shift of all later fields.
const packetBits=l=>{const m=l.match(/^\s*(\d+)(?:\s*-\s*(\d+))?\s*:/);return m&&[+m[1],+(m[2]??m[1])]};
const movePackets=(rows,from,by)=>rows.map((l,i)=>i>=from&&by&&packetBits(l)?l.replace(/^(\s*)(\d+)(?:(\s*-\s*)(\d+))?/,(_,s,a,d,b)=>s+(+a+by)+(b?d+(+b+by):'')):l);
const depthOf=line=>line.match(/^[\s│├└─]*/)[0].length;
const partId=line=>line.match(/^\s*[A-Z]\w+\((\w+),/)?.[1]??line.match(/^\s*(?:(?:service|group|junction|actor|set|element|\w*[rR]equirement|flow|state)\s+)?([\p{L}_][\p{L}\p{N}_]*)\s*(?:[[({:@]|$)/u)?.[1];
const headline=(line,type)=>/^\s*(title|y-axis|quadrant-\d|axis|section)\b/.test(line)&&!(type==='gantt'||type==='journey'||type==='timeline')||/^\s*title\b/.test(line)||(type==='xychart'?/^\s*xychart/:/^\s*x-axis/).test(line);

const lines=kind=>({
  parse:source=>({lines:source.split('\n'),source}),
  items(M,view) {
    const {nodes,clusters,edges,texts}=view.scene,used=new Map(),out=[],covered=new Set();
    const skip=['treeview','mindmap'].includes(kind)?1:0,entries=[];
    for(const t of texts)for(const el of t.el?[t.el]:t.part.labels)if(!entries.some(e=>e.el===el))entries.push({el,part:t.part??nodes.find(n=>n.el.contains(el))});
    // Read top to bottom in document order, the order of the source.
    entries.sort((a,b)=>a.el.compareDocumentPosition(b.el)&4?-1:1);
    for(const {el,part} of entries){
      const text=this.shown(el);
      if(!text||/^[\d.,:%/+-]+$/.test(text)&&kind!=='timeline'||kind==='er'&&/^(PK|FK|UK)$/.test(text))continue;
      const at=[];
      M.lines.forEach((l,i)=>{if(i>=skip&&!isComment(l)&&!/^\s*(style\s|classDef|dateFormat|axisFormat)/.test(l)&&wholeWord(text).test(l))at.push(i)});
      if(!at.length)continue;
      const n=used.get(text)??0;used.set(text,n+1);
      const line=['sankey','xychart'].includes(kind)?at[0]:at[Math.min(n,at.length-1)];
      out.push({key:{k:'line',line,text},el,part,line});covered.add(part);
    }
    for(const e of edges)if(e.target!=null&&!covered.has(e))out.push({key:{k:'wire',id:e.target},target:e.target,line:this.wire(M,e)});
    for(const n of [...clusters,...nodes])if(n.target!=null&&!covered.has(n))out.push({key:{k:'part',id:n.target},target:n.target,line:null});
    return out;
  },
  // The words of the source inside a caption that Mermaid has decorated.
  shown(el) {
    let s=el.textContent.replace(/\s+/g,' ').trim();
    if(kind==='pie'&&el.closest('.legend'))s=s.replace(/\s*\[[\d.,]+\]$/,'');
    if(kind==='sankey')s=[...el.childNodes].map(n=>n.textContent).join('\n').split('\n')[0].trim().replace(/\s*[\d.,]+$/,'');
    if(kind==='railroad')s=s.replace(/\s*=$/,'');
    return kind==='gitgraph'&&s==='main'?'':s;
  },
  wire(M,e) {
    const bare=s=>s?.startsWith('"')?JSON.parse(s.replace(/#\d+$/,'')):s,a=bare(e.from),b=bare(e.to),k=Number(e.target.match(/#(\d+)$/)?.[1]??1);
    if(a==null||b==null)return null;
    const at=M.lines.flatMap((l,i)=>{
      if(isComment(l)||!/--|->|\.\.|,|==/.test(l))return [];
      const p=l.indexOf(a),q=l.lastIndexOf(b);return p>=0&&q>=0&&p<q&&[a,b].every(s=>/^\[\*\]/.test(s)||wholeWord(s).test(l))?[i]:[];
    });
    return at[k-1]??null;
  },
  name:(M,key)=>key.text??'',
  rename(source,key,name) {
    name=name.trim().replace(/["\n]/g,' ');
    if(!name)return {source};
    const rows=source.split('\n'),all=repeated.includes(kind)||kind==='journey'&&this.person(rows[key.line],key.text),re=wholeWord(key.text,all?'g':'');
    return {source:rows.map((l,i)=>!isComment(l)&&(all&&i||i===key.line)?l.replace(re,()=>name):l).join('\n'),
      select:{...key,text:name},renamed:{[JSON.stringify(key.text)]:JSON.stringify(name),[key.text]:name}};
  },
  ascii:['sankey','eventmodeling','railroad','requirement','gitgraph'].includes(kind),
  person:(line,text)=>line.split(':').length>2&&line.split(':')[0].trim()!==text,
  column:(rows,text)=>(rows.find(l=>/^\s*x-axis/.test(l))?.match(/\[(.*)\]/)?.[1].split(',')??[]).findIndex(s=>s.trim().replace(/"/g,'')===text),
  segment:(line,text)=>kind==='timeline'?line.split(/\s+:\s+/).findIndex(s=>s.trim()===text):0,
  // The line after a statement and everything that belongs to it.
  end(rows,line) {
    let i=line+1;
    const until=test=>{while(i<rows.length&&!test(rows[i]))i++;return Math.min(rows.length,i+1)};
    if(/^\s*(flow|systemBoundary)\s/.test(rows[line]))return until(l=>l.trim()==='end');
    if(/\{\s*$/.test(rows[line]))return until(l=>l.trim()==='}');
    if(!nested.includes(kind))return i;
    const depth=depthOf(rows[line]);
    while(i<rows.length&&rows[i].trim()&&!isComment(rows[i])&&depthOf(rows[i])>depth)i++;
    return i;
  },
  remove(source,key) {
    const rows=source.split('\n');
    if(key.k==='wire')return null;
    if(kind==='xychart'){
      const n=this.column(rows,key.text);
      return n<0?null:{source:rows.map(l=>/^\s*(x-axis|bar|line)/.test(l)?l.replace(/\[(.*)\]/,(_,a)=>'['+a.split(',').filter((_,j)=>j!==n).join(',').trim()+']'):l).join('\n')};
    }
    if(kind==='packet'){
      // The fields after a removed one move up.
      const m=packetBits(rows[key.line]);
      return {source:movePackets(rows,key.line+1,m?m[0]-m[1]-1:0).filter((_,i)=>i!==key.line).join('\n')};
    }
    const n=this.segment(rows[key.line],key.text);
    if(kind==='architecture'&&/^\s*group\s/.test(rows[key.line])){
      const id=partId(rows[key.line]),up=rows[key.line].match(/\sin\s+\w+\s*$/)?.[0]??'';
      return {source:rows.filter((_,i)=>i!==key.line).map(l=>l.replace(new RegExp('\\sin\\s+'+escapeRegExp(id)+'\\s*$'),up)).join('\n')};
    }
    if(kind==='gantt'){
      // Tasks that waited for this one take over its start.
      const parts=rows[key.line].slice(rows[key.line].indexOf(':')+1).split(',').map(s=>s.trim()).filter(s=>!/^(milestone|active|done|crit|vert)$/.test(s)),id=/^[\w-]+$/.test(parts[0])&&parts.length>1&&!/^\d/.test(parts[0])?parts.shift():null,start=parts.length>1?parts[0]:'';
      if(id)return {source:rows.filter((_,i)=>i!==key.line).map(l=>l.replace(/(:|,)(\s*)after\s+([^,]+)(,?)/,(all,a,gap,ids,b)=>{
        const list=ids.trim().split(/\s+/),rest=list.filter(s=>s!==id);
        return rest.length===list.length?all:rest.length?a+gap+'after '+rest.join(' ')+b:start?a+gap+start+b:a===':'?a:b;
      })).join('\n')};
    }
    if(n>0){const a=rows[key.line].split(/\s+:\s+/);a.splice(n,1);return {source:splice(source,key.line,1,a.join(' : '))}}
    if(kind==='sankey')return {source:rows.filter(l=>isComment(l)||!l.split(',').map(s=>s.trim()).includes(key.text)).join('\n')};
    const relation=kind==='c4'&&/^\s*(Bi)?Rel/.test(rows[key.line])||/-->|--/.test(rows[key.line]);
    const id=relation?null:hasIds.includes(kind)?partId(rows[key.line]):kind==='wardley'?key.text:null,end=this.end(rows,key.line);let n2=0;
    const out=rows.filter((l,i)=>{
      if(i>=key.line&&i<end)return false;
      if(!id||!i||isComment(l)||!wholeWord(id).test(l)||!/->|--|,|-\s|evolve/.test(l))return true;
      n2++;return false;
    });
    return {source:out.join('\n'),say:n2?T('Also removed {n} connectors.',n2):''};
  },
  add(source,key) {
    const rows=source.split('\n');
    if(kind==='xychart')return {find:T('New month'),source:rows.map(l=>/^\s*x-axis/.test(l)?l.replace(/\]\s*$/,', "'+T('New month')+'"]'):/^\s*(bar|line)/.test(l)?l.replace(/([\d.]+)\s*\]\s*$/,'$1, $1]'):l).join('\n')};
    if(key&&this.segment(rows[key.line],key.text)>0)return {source:splice(source,key.line,1,rows[key.line]+' : '+T('New event')),find:T('New event')};
    const bits=kind==='packet'&&key&&packetBits(rows[key.line]);
    if(bits)return {source:splice(movePackets(rows,key.line+1,16).join('\n'),key.line+1,0,(bits[1]+1)+'-'+(bits[1]+16)+': "'+T('New field')+'"'),find:T('New field')};
    const tail=tailOf(source),line=key?.line??tail-1,added=additions[kind]?.(source,rows[line],key?partId(rows[line]):null,key?.text);
    if(!added)return null;
    let at=['block','architecture','c4','er','state','agentflow','requirement','eventmodeling','usecase'].includes(kind)?tail:this.end(rows,line);
    if(kind==='c4'){const u=rows.findIndex(l=>/^\s*Update/.test(l));if(u>=0)at=u}
    if(kind==='treeview'&&/└/.test(rows[line]))at=line;
    if(kind==='architecture'){const w=rows.findIndex(l=>/--/.test(l)&&!isComment(l));if(w>=0)at=w}
    const label=Object.values(newTexts()).find(s=>added.some(l=>l.includes(s)));
    return {source:splice(source,at,0,...added),find:label??'',target:added.map(partId).find(Boolean)};
  },
  joins:(key,hit)=>!!connections[kind]&&!!hit?.node,
  connect(source,a,b,from,to) {
    if(!connections[kind]||!from||!to||from===to||[from,to].some(t=>t[0]==='"'||t.includes('->')))return null;
    return {source:splice(source,tailOf(source),0,connections[kind](from,to)),select:a,say:T('Connected.')};
  },
  tools(M,key) {
    if(key.k==='part')return [];
    if(key.k==='wire')return [];
    const line=M.lines[key.line],name={label:T('Text'),icon:'text',rename:true};
    if(headline(line,kind)||kind==='journey'&&this.person(line,key.text))return [name];
    const block=kind==='er'&&/\{\s*$/.test(line),fixed=kind==='er'&&!block||kind==='state'&&/-->/.test(line)||kind==='c4'&&!/^\s*(Person|System|Container|Component)/.test(line)||connections[kind]&&/--|->/.test(line);
    return [name,...(additions[kind]&&!fixed?[{label:connections[kind]?T('Add next'):T('Add below'),icon:'plus',run:s=>this.add(s,key)}]:[]),
      ...(['mindmap','ishikawa'].includes(kind)?[{label:T('Extend'),icon:'right',run:s=>{const rows=s.split('\n');return {source:splice(s,this.end(rows,key.line),0,indentOf(rows[key.line])+'  '+T('New branch')),find:T('New branch')}}}]:[]),
      ...(block?[{label:T('Column'),icon:'plus',run:s=>{const c=freshId(s,'column');return {source:splice(s,this.end(s.split('\n'),key.line)-1,0,'    string '+c),find:c}}}]:[]),
      ...(['mindmap','ishikawa'].includes(kind)&&key.line===M.lines.findIndex((l,i)=>i>M.lines.findIndex(l=>/^\s*(mindmap|ishikawa)/.test(l))&&l.trim()&&!isComment(l))?[]:[{label:T('Delete'),icon:'delete',remove:true,run:s=>this.remove(s,key)}])];
  },
  adds(){return additions[kind]&&!['sankey','treeview','cynefin','radar'].includes(kind)?[{label:T('Item'),icon:'plus',run:s=>this.add(s)}]:[]},
  handles(M,key,hit) {
    if(!this.joins(key,hit))return [];
    const next=this.tools(M,key).find(t=>t.icon==='plus');
    return ['n','e','s','w'].map(at=>({at,connect:true,label:T(next?'Press to add. Pull to a part to connect.':'Pull to a part to connect.'),run:next?.run??(s=>({source:s,select:key,say:T('Pull to a part to connect.')}))}));
  }
});

// JSON and YAML diagrams show a document, so read where each value stands and
// replace only that. Entries: {path, at, end, key, value, list}, with key and
// value as [from, to] in the source. at and end cover the whole entry.
const joinPath=(path,k)=>typeof k==='number'?path+'['+k+']':path?path+'.'+k:k;
const dataHead=source=>source.match(/^(?:\s*---\n[\s\S]*?\n---\s*\n)?(?:\s*%%.*\n|\s*\n)*\s*(json|yaml)\b[^\n{[]*\n?/);
function readJSON(source,i) {
  const out=[],space=()=>{while(/\s/.test(source[i]??''))i++},fail=()=>{throw new Error('Expected JSON')};
  const word=()=>{const m=/"(?:[^"\\]|\\.)*"|[^\s,\]}:{["]+/y;m.lastIndex=i;const r=m.exec(source);if(!r)fail();i+=r[0].length;return [i-r[0].length,i]};
  const value=path=>{
    space();
    const from=i,close={'{':'}','[':']'}[source[i]];
    if(!close)return {value:word(),list:null};
    const list=source[i]==='[',me={value:null,list,open:++i,items:[]};
    for(let n=0;;n++){
      space();
      if(source[i]===close){me.close=i++;me.value=[from,i];return me}
      if(n&&(source[i++]!==','||(space(),false)))fail();
      const at=i,e={at,key:null,i:n};out.push(e);me.items.push(e);
      let k=n;
      if(!list){e.key=word();k=JSON.parse(source.slice(...e.key));space();if(source[i++]!==':')fail()}
      e.name=k;e.path=joinPath(path,k);e.parent=me;const own=value(e.path);
      if(own.items){Object.assign(own,{at,i:n,key:e.key,name:k,path:e.path,parent:me});out[out.indexOf(e)]=me.items[n]=own;own.end=i}
      else{e.value=own.value;e.end=i}
    }
  };
  const root=value('');root.path='$';return {root,entries:out};
}
function readYAML(source,start) {
  const entries=[],root={path:'$',depth:-1,items:[],list:null},stack=[root];let offset=start;
  for(const line of source.slice(start).split('\n')){
    const from=offset;offset+=line.length+1;
    if(!line.trim()||/^\s*(#|---|\.\.\.)/.test(line))continue;
    let at=indentOf(line).length,rest=line.slice(at).replace(/\s+#.*$/,'').trimEnd();
    const open=(depth,list,key,value)=>{
      while(stack.at(-1).depth>=depth)stack.pop();
      const up=stack.at(-1),e={at:from,end:from+line.length,depth,parent:up,i:up.items.length,key,value,list:null,items:[]};
      up.list=list;e.name=list?e.i:source.slice(...key).replace(/^(["'])(.*)\1$/,'$2');e.path=joinPath(up===root?'':up.path,e.name);
      up.items.push(e);entries.push(e);stack.push(e);
      for(const s of stack)if(s!==root)s.end=from+line.length;
    };
    // A dash may share its line with the first key of the item. A list may
    // stand at the depth of its key.
    while(/^-(\s|$)/.test(rest)){
      const gap=rest.match(/^-\s*/)[0].length,text=rest.slice(gap),nestedKey=/^("[^"]*"|'[^']*'|[^\s"'[{][^:]*):(\s|$)/.test(text)||/^-\s/.test(text);
      open(at+.5,true,null,text&&!nestedKey?[from+at+gap,from+at+rest.length]:null);
      at+=gap;rest=text;
      if(!nestedKey){rest='';break}
    }
    const m=rest.match(/^("[^"]*"|'[^']*'|[^\s"'[{][^:]*):(\s+|$)/);
    if(m)open(at,false,[from+at,from+at+m[1].length],rest.length>m[0].length?[from+at+m[0].length,from+at+rest.length]:null);
  }
  return {root,entries};
}
const dataAdapter={
  parse(source) {
    const m=dataHead(source),yaml=m?.[1]==='yaml';let r={root:null,entries:[]};
    try{r=(yaml?readYAML:readJSON)(source,m[0].length)}catch{}
    const line=e=>source.slice(0,e.at).split('\n').length-1;
    return {source,yaml,...r,byPath:new Map(r.entries.map(e=>[e.path,Object.assign(e,{line:line(e)})]))};
  },
  items(M,view) {
    const {nodes,clusters}=view.scene,out=[];
    for(const n of nodes){
      const path=n.target?.replace(/^"(.*)"$/,'$1'),e=M.byPath.get(path);
      if(!e)continue;
      const own=n.labels[0],other=view.scene.texts.map(t=>t.el).find(el=>el&&el!==own&&n.el.contains(el));
      out.push({key:{k:'key',id:e.path},line:e.line,part:n,target:n.target});
      if(other&&e.value&&!e.items)out.push({key:{k:'value',id:e.path},line:e.line,part:n,el:other});
      else if(other&&M.yaml&&e.value&&!e.items.length)out.push({key:{k:'value',id:e.path},line:e.line,part:n,el:other});
    }
    for(const c of clusters)if(c.target)out.push({key:{k:'part',id:c.target},line:null,part:c,target:c.target});
    return out;
  },
  targets:M=>['$',...M.entries.flatMap(e=>[e.path,JSON.stringify(e.path)])],
  at:(M,key)=>M.byPath.get(key.id),
  bare:s=>{s=s.trim();if(s[0]==='"')try{return JSON.parse(s)}catch{}return s.replace(/^'(.*)'$/,'$1')},
  name(M,key){const e=this.at(M,key);return !e?'':key.k==='key'?String(e.name):this.bare(M.source.slice(...e.value))},
  // Numbers, true, false and null stay what they are.
  write(M,text,old) {
    const plain=/^(-?(0|[1-9]\d*)(\.\d+)?([eE][+-]?\d+)?|true|false|null)$/.test(text);
    if(plain&&!/^["']/.test(old??''))return text;
    return M.yaml&&!plain&&/^[\p{L}_/][^\n:#"'{}[\],&*!|>%@`]*$/u.test(text)&&!/^(yes|no|on|off)$/i.test(text)?text:JSON.stringify(text);
  },
  rename(source,key,name) {
    const M=this.parse(source),e=this.at(M,key),put=([a,b],t)=>source.slice(0,a)+t+source.slice(b);
    if(!e)return null;
    if(key.k==='value')return {source:put(e.value,this.write(M,name,source.slice(...e.value))),select:key};
    if(!name.trim()||typeof e.name==='number'||e.parent.items.some(o=>o!==e&&o.name===name))return {source};
    const path=e.path.slice(0,e.path.length-String(e.name).length)+name;
    return {source:put(e.key,M.yaml?this.write(M,name):JSON.stringify(name)),select:{...key,id:path},
      renamed:Object.fromEntries(M.entries.filter(o=>o.path===e.path||o.path.startsWith(e.path)&&/^[.[]/.test(o.path.slice(e.path.length))).map(o=>[o.path,path+o.path.slice(e.path.length)]))};
  },
  fresh(M,group){let i=1;while(group.items.some(o=>o.name==='item'+i))i++;return 'item'+i},
  // Put a new entry after another one, or into an empty group.
  add(source,key,inside=false) {
    const M=this.parse(source);if(!M.root)return null;
    let after=key&&this.at(M,key),group=inside&&after?.items?after:after?.parent??M.root;
    if(group!==after?.parent)after=group.items.at(-1);
    const name=group.list?group.items.length&&after?after.i+1:0:this.fresh(M,group),text=T('New item'),base=group===M.root?'':group.path,path=joinPath(base,name),put=(at,t)=>({source:source.slice(0,at)+t+source.slice(at),select:{k:'value',id:path},edit:true});
    if(M.yaml){
      const depth=after?indentOf(source.slice(after.at)).length:indentOf(source.slice(group.at)).length+2;
      if(!after)return null;
      return put(after.end,'\n'+' '.repeat(depth)+(group.list?'- ':name+': ')+text);
    }
    const entry=(group.list?'':JSON.stringify(name)+': ')+JSON.stringify(text);
    if(!after)return put(group.open,entry);
    const gap=source.slice(0,after.at).match(/\s*$/)[0];
    return put(after.end,','+(gap||' ')+entry);
  },
  remove(source,key) {
    const M=this.parse(source),e=this.at(M,key);
    if(!e)return null;
    if(!M.yaml){
      const {items}=e.parent,n=items[e.i+1],p=items[e.i-1];
      return {source:n?source.slice(0,e.at)+source.slice(n.at):source.slice(0,p?p.end:e.at)+source.slice(e.end)};
    }
    if(e.parent.items.length<2)return null;
    // The dash moves to the next key when its first key goes.
    const lead=source.slice(e.at).match(/^\s*(?:-\s+)+/)?.[0],next=e.parent.items[1];
    if(lead&&!e.parent.list&&e.i===0)return {source:source.slice(0,e.at)+lead+source.slice(next.at).trimStart()};
    return {source:source.slice(0,e.at-1)+source.slice(e.end)};
  },
  joins:()=>false,connect:()=>null,handles:()=>[],
  tools(M,key) {
    const e=key.k!=='part'&&this.at(M,key);
    if(!e)return [];
    return [...(key.k==='key'&&typeof e.name==='number'?[]:[{label:T('Text'),icon:'text',rename:true}]),{label:T('Add below'),icon:'plus',run:s=>this.add(s,key)},
      ...(e.items&&(e.items.length||!M.yaml)?[{label:T('Add inside'),icon:'plus',run:s=>this.add(s,key,true)}]:[]),{label:T('Delete'),icon:'delete',remove:true,run:s=>this.remove(s,key)}];
  },
  adds(M){return M.root?.items?[{label:T('Item'),icon:'plus',run:s=>this.add(s)}]:[]}
};

// What Orbfin adds to every Mermaid diagram: positions, pictures and notes.
// It wraps the adapter of a diagram kind, which only knows Mermaid's syntax.
const canonical=t=>t.replace(/#1$/,'');
// Which targets a source offers. Text on screen may be spaced or punctuated
// differently from the source, so compare the letters only.
function noteTargets(adapter,source,kind) {
  const body=source.split('\n').filter(l=>!isComment(l)).join('\n'),letters=s=>s.replace(/<br\s*\/?>|#quot;|[\s:"]/g,'');
  const text=letters(body),quoted=t=>{try{return text.includes(letters(JSON.parse(t.replace(/#\d+$/,''))))}catch{return true}};
  if(adapter.targets||adapter.items.length<2){
    const M=adapter.parse(source),named=new Set(adapter.targets?.(M)??adapter.items(M).map(q=>q.target).filter(Boolean));
    return t=>named.has(canonical(t))||t[0]==='"'&&quoted(t);
  }
  // Kinds without a full reader: is the name still written somewhere?
  const written=t=>t[0]==='"'?quoted(t):!/^[\p{L}\p{N}_-]+(#\d+)?$/u.test(t)||/^commit(#|$)/.test(t)||wholeWord(t.replace(/#\d+$/,'')).test(body);
  return t=>t.includes('->')&&t[0]!=='"'?t.split('->').every(written):t.split(/(?<=")->(?=")/).every(written);
}
// After an edit of the diagram, keep every line of Orbfin on its target.
function follow(adapter,kind,before,after,renamed={}) {
  const doc=OrbfinMermaid.parse(after);
  if(!doc.parts.length&&!doc.items.length)return {source:after,removed:0};
  const old=noteTargets(adapter,before,kind),now=noteTargets(adapter,after,kind),ids=new Set(doc.items.map(q=>q.id)),wanted=new Set([...doc.parts.map(q=>q.target),...doc.items.map(q=>q.labels??q.shows)]);
  let out=after;
  // Two steps, so that names can be exchanged.
  const moves=Object.entries(renamed).filter(([a,b])=>a!==b&&b&&wanted.has(a));
  moves.forEach(([a],i)=>{out=OrbfinMermaid.rename(out,a,'orbfin_tmp_'+i)});
  moves.forEach(([,b],i)=>{out=OrbfinMermaid.rename(out,'orbfin_tmp_'+i,b)});
  for(const t of wanted){
    if(ids.has(t)||has(renamed,t)||!old(t)||now(t))continue;
    out=OrbfinMermaid.remove(out,t);
  }
  return {source:out,removed:doc.items.length-OrbfinMermaid.parse(out).items.length};
}
const has=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
const round1=v=>Math.round(v*10)/10;
const percent=v=>round1(Math.max(0,Math.min(100,v)))+'%';

function overlay(base,kind) {
  const wrap=run=>(source,at)=>{
    const r=run(source,at);
    if(!r||r.source==null)return r;
    const f=follow(base,kind,source,r.source,r.renamed);
    return {...r,source:f.source,say:[r.say,f.removed&&T('Also removed {n} attached annotations.',f.removed)].filter(Boolean).join(' ')};
  };
  const deep=t=>t.divider?t:{...t,...(t.run?{run:wrap(t.run)}:{}),...(t.items?{items:t.items.map(deep)}:{})};
  const A=Object.create(base);
  return Object.assign(A,{
    language:'mermaid',
    parse:source=>Object.assign(base.parse(source),{notes_:OrbfinMermaid.parse(source)}),
    noteOf:(M,id)=>M.notes_.items.find(n=>n.id===id),
    lineOf:(M,o)=>M.notes_.marks.get(o).line-1,
    // Everything that can be selected, with its place in the drawing.
    hits(M,view) {
      const {nodes,clusters,edges,texts}=view.scene,out=[],plainText=s=>s.replace(/\s+/g,'');
      const named=t=>nodes.find(p=>p.target===t)??clusters.find(p=>p.target===t)??edges.find(p=>p.target===t)??(t[0]==='"'?view.find(t):null);
      const quoted=el=>{
        const text=plainText(el.textContent),same=texts.filter(t=>t.text===text),i=same.findIndex(t=>t.el===el||t.part?.labels.includes(el));
        return JSON.stringify(el.textContent.replace(/\s+/g,' ').trim())+(i>0?'#'+(i+1):'');
      };
      const taken=new Set();
      for(const q of base.items(M,view)){
        let part=q.part??null,el=q.el??null,target=q.target??null;
        if(q.owner){
          part=nodes.find(p=>p.target===q.owner);
          el=texts.filter(t=>t.el&&part?.el.contains(t.el))[q.row]?.el;
          if(!el)continue;
          target=quoted(el);
        }else if(q.text!==undefined){
          el=texts.filter(t=>t.el&&!taken.has(t.el)&&t.text===plainText(q.text))[0]?.el;
          if(!el)continue;
          taken.add(el);target=quoted(el);
        }else if(el)target=part?.target??quoted(el);
        else{part=named(target);if(!part)continue}
        out.push({key:q.key,line:q.line,target,el,part,node:part?.type==='node'?part:null});
      }
      for(const n of M.notes_.items)if(view.boxes.has(n.id))out.push({key:{k:'note_',id:n.id},line:this.lineOf(M,n),target:n.id,note:n});
      return out;
    },
    name(M,key){return key.k==='note_'?this.noteOf(M,key.id)?.text??'':base.name(M,key)},
    rename(source,key,name) {
      if(key.k==='note_')return {source:name.trim()?OrbfinMermaid.setItem(source,key.id,{text:name}):source,select:key};
      return wrap(s=>({select:key,...base.rename(s,key,name)}))(source);
    },
    joins:(key,hit)=>key.k!=='note_'&&base.joins(key,hit),
    movable:(hit,view)=>hit?.note?hit.note.type!=='frame':!!hit&&view.movable&&!!hit.part&&hit.part.type!=='edge'&&hit.part.target!=null,

    tools(M,key,source,figure) {
      if(key.k==='note_')return this.noteTools(M,key,figure);
      const hit=figure.hit(key),target=hit?.target,own=base.tools(M,key,source,figure).map(deep);
      if(!target)return own;
      const gone=own.at(-1)?.remove?[own.pop()]:[],line=M.notes_.parts.find(q=>q.target===hit.part?.target);
      const box=hit.node&&!hit.el||hit.node&&key.k==='line',put=props=>s=>({source:OrbfinMermaid.setPart(s,hit.part.target,props),select:key});
      const more=[{label:T('Annotate'),icon:'explain',items:this.noteKinds(target,null,figure)}];
      if(key.k!=='member')more.push({label:T('Picture'),icon:'photo',items:[
        {label:T('Put a picture beside it…'),icon:'open',pick:(name,a)=>s=>this.addImage(s,target,name,a)},
        ...(box?[{label:T('Small picture on the corner…'),icon:'badge',pick:name=>put({icon:null,image:name})}]:[]),
        ...(line?.image?[{label:T('Remove the small picture'),icon:'delete',run:put({image:null})}]:[])]});
      if(box)more.push({label:T('Icon'),icon:'icon',grid:true,items:[{label:T('None'),run:put({icon:null})},
        ...Object.entries(figure.icons).map(([name,art])=>({label:name,art,on:line?.icon===name,run:put({image:null,icon:name})}))]});
      if(line?.move)more.push({label:T('Reset position'),icon:'undo',run:put({move:null})});
      if(key.k==='wire'&&hit.line!==null)gone.push({label:T('Delete'),icon:'delete',remove:true,run:wrap(s=>({source:splice(s,hit.line,1)}))});
      return [...own,...more,...gone];
    },
    noteKinds(target,at,figure) {
      return [['note','Note with a leader','explain'],['badge','Number','badge'],['frame','Frame','frame']].map(([type,label,icon])=>({label:T(label),icon,run:s=>this.addNote(s,target,type,at,figure)}));
    },
    addNote(source,target,type,at=null) {
      const {items}=OrbfinMermaid.parse(source),onImage=items.find(q=>q.id===target)?.type==='image';
      const item={type,labels:target,color:'red',...(at?{at:at.map(percent)}:onImage&&type!=='note'?{at:['50%','50%']}:{})};
      if(type==='note')item.text=T('Write a note');
      if(type==='badge')item.text=String(Math.max(0,...items.filter(q=>q.type==='badge').map(q=>+q.text||0))+1);
      if(type==='badge'&&item.at)item.offset=[0,0];
      if(type==='frame'&&!onImage)delete item.at;
      const {source:out,id}=OrbfinMermaid.add(source,item);
      return {source:out,select:{k:'note_',id},edit:type==='note'};
    },
    addImage(source,target,name,asset) {
      const k=Math.min(1,170/asset.w,130/asset.h),{source:out,id}=OrbfinMermaid.add(source,{type:'image',shows:target,src:name,size:[asset.w,asset.h].map(v=>Math.max(8,Math.round(v*k)))});
      return {source:out,select:{k:'note_',id},say:T('Right-click the picture to annotate a point in it.')};
    },
    noteTools(M,key,figure) {
      const n=this.noteOf(M,key.id);
      if(!n)return [];
      const put=props=>s=>({source:OrbfinMermaid.setItem(s,key.id,props),select:key});
      const remove={label:T('Delete'),icon:'delete',remove:true,run:s=>({source:OrbfinMermaid.remove(s,key.id)})};
      const retarget={label:T('Change target'),icon:'right',go:f=>f.aim(T('Press what this annotation is about. Esc cancels.'),hit=>f.act(s=>this.retarget(s,key,hit.target)))};
      const color={label:T('Color'),icon:'color',items:swatches(n.color??(n.type==='image'?'gray':'red'),c=>put({color:c}))};
      if(n.type==='image')return [{label:T('Annotate'),icon:'explain',items:this.noteKinds(n.id,null,figure)},
        {label:T('Replace picture…'),icon:'open',pick:(name,a)=>s=>{
          const w=n.size?.[0]??160;
          return {source:OrbfinMermaid.setItem(s,key.id,{src:name,size:[w,Math.round(w*a.h/a.w)]}),select:key};
        }},color,retarget,remove];
      return [...(n.type==='frame'?[]:[{label:T('Text'),icon:'text',rename:true}]),color,
        ...(n.type==='frame'?[{label:T('Dashed'),icon:'dash',on:!!n.dashed,run:put({dashed:n.dashed?null:true})}]:[]),
        ...(n.offset&&n.type!=='frame'?[{label:T('Reset position'),icon:'undo',run:put({offset:null})}]:[]),retarget,remove];
    },
    retarget(source,key,target) {
      const {items}=OrbfinMermaid.parse(source),n=items.find(q=>q.id===key.id);
      for(let t=target,i=0;t&&i<=items.length;i++){
        if(t===key.id)return {source:null,say:T('An annotation cannot point at itself.')};
        const q=items.find(q=>q.id===t);t=q&&(q.labels??q.shows);
      }
      const image=items.find(q=>q.id===target)?.type==='image';
      return {source:OrbfinMermaid.setItem(source,key.id,{[n.type==='image'?'shows':'labels']:target,at:null,...(n.type==='frame'?{size:image?['30%','30%']:null}:{})}),select:key,say:T('Changed the target.')};
    },
    adds(M,source,figure) {
      const moved=M.notes_.parts.some(q=>q.move);
      return [...base.adds(M,source).map(deep),{label:T('Annotation'),icon:'explain',go:f=>{
        const hit=f.hit();
        if(hit?.target&&!hit.note)return f.act(s=>this.addNote(s,hit.target,'note'));
        f.aim(T('Press the part or line to annotate. Esc cancels.'),(hit,point)=>f.act(s=>this.addNote(s,hit.target,'note',hit.note?.type==='image'?f.percentIn(hit,point):null)));
      }},...(moved?[{label:T('Automatic layout'),icon:'undo',plain:true,run:s=>{
        for(const q of OrbfinMermaid.parse(s).parts)if(q.move)s=OrbfinMermaid.setPart(s,q.target,{move:null});
        return {source:s,say:T('Returned to the automatic layout.')};
      }}]:[])];
    },
    handles(M,key,hit){return key.k==='note_'?[]:base.handles(M,key,hit).map(h=>({...h,run:wrap(h.run)}))},
    connect(source,a,b,from,to){return a.k==='note_'?this.retarget(source,a,to):wrap(s=>base.connect(s,a,b,from,to))(source)},
    reconnect:base.reconnect&&function(source,i,end,key){return wrap(s=>base.reconnect(s,i,end,key))(source)},

    // The box that the size handles change. apply takes its new center and size.
    sizer(M,key,view) {
      const n=key.k==='note_'&&this.noteOf(M,key.id);
      if(!n)return null;
      const parent=view.boxes.get(n.labels??n.shows),b=view.boxes.get(n.id);
      if(n.type==='image'){
        const [dx,dy]=view.offsets.get(n.id);
        return {box:b,keep:true,corners:true,apply:(s,x,y,w,h)=>OrbfinMermaid.setItem(s,n.id,{size:[Math.round(w),Math.round(h)],offset:[Math.round(dx+x-b.x),Math.round(dy+y-b.y)]})};
      }
      if(n.type!=='frame'||!parent?.image)return null;
      return {box:b,apply:(s,x,y,w,h)=>OrbfinMermaid.setItem(s,n.id,{size:[percent(w/parent.w*100),percent(h/parent.h*100)],at:this.inside(parent,x,y)})};
    },
    inside:(b,x,y)=>[percent((x-b.x)/b.w*100+50),percent((y-b.y)/b.h*100+50)],
    // Start a drag. Returns the box to snap and a function from its new center
    // to a new source, or null when this cannot move.
    grab(M,key,hit,view) {
      if(hit.note){
        const n=hit.note,b=view.boxes.get(n.id),parent=view.boxes.get(n.labels??n.shows);
        if(n.at&&parent?.image&&(n.type==='frame'||n.type==='badge'))return {box:b,keep:n.id,put:(s,x,y)=>OrbfinMermaid.setItem(s,n.id,{at:this.inside(parent,x-(n.offset?.[0]??0),y-(n.offset?.[1]??0))})};
        // Read once: the drag redraws the view, and an automatic place moves along.
        const from=n.offset??view.offsets.get(n.id);
        return n.type==='frame'||!from?null:{box:b,keep:n.id,put:(s,x,y)=>OrbfinMermaid.setItem(s,n.id,{offset:[Math.round(from[0]+x-b.x),Math.round(from[1]+y-b.y)]})};
      }
      if(!this.movable(hit,view))return null;
      const p=hit.part,b={...p.now};
      return {box:b,keep:p.target,inner:p.inner,put:(s,x,y)=>view.move(p.target,x-b.x,y-b.y,s)};
    },
    // Where parts stand, so that a structural edit does not scatter them.
    spots:view=>new Map(view.scene.nodes.filter(n=>n.target!=null).map(n=>[n.target,{...n.now}])),
    pin(source,view,was,renamed={}) {
      const names=new Map(Object.entries(renamed)),old=new Map([...was].map(([k,v])=>[names.get(k)??k,v]));
      const {nodes,clusters,edges}=view.scene,kept=nodes.filter(n=>old.has(n.target));
      if(!kept.length)return source;
      const median=a=>a.sort((x,y)=>x-y)[a.length>>1],shift=['x','y'].map(k=>median(kept.map(n=>n.base[k]-old.get(n.target)[k])));
      const put=new Map(kept.map(n=>[n,{...n.base,x:old.get(n.target).x+shift[0],y:old.get(n.target).y+shift[1]}])),left=nodes.filter(n=>n.target!=null&&!put.has(n));
      const near=(a,b,air)=>Math.abs(a.x-b.x)<(a.w+b.w)/2+air&&Math.abs(a.y-b.y)<(a.h+b.h)/2+air;
      while(left.length){
        // Place new parts next to a neighbour, in the free spot closest to
        // where Mermaid would have put them.
        const joined=n=>edges.find(e=>e.a===n&&put.has(e.b)||e.b===n&&put.has(e.a)),i=Math.max(0,left.findIndex(joined)),[n]=left.splice(i,1),e=joined(n),o=e&&(e.a===n?e.b:e.a);
        const first=o?{...n.base,x:put.get(o).x+n.base.x-o.base.x,y:put.get(o).y+n.base.y-o.base.y}:{...n.base},air=clusters.some(c=>c.inner?.includes(n))?48:22;
        const free=q=>![...put.values()].some(b=>near(b,q,air));let best=first;
        if(!free(first))search:for(const d of [50,90,140,200,280,380])for(const [u,v] of [[0,1],[0,-1],[1,0],[-1,0],[1,1],[-1,1],[1,-1],[-1,-1]]){
          const q={...first,x:first.x+u*d,y:first.y+v*d};
          if(free(q)){best=q;break search}
        }
        put.set(n,best);
      }
      let out=source;
      for(const c of clusters)if(c.target!=null)out=OrbfinMermaid.setPart(out,c.target,{move:null});
      for(const [n,b] of put){
        const move=[Math.round(b.x-n.base.x),Math.round(b.y-n.base.y)];
        out=OrbfinMermaid.setPart(out,n.target,{move:move.some(v=>Math.abs(v)>1)?move:null});
      }
      return out;
    }
  });
}
const adapters=new Map();
function mermaidAdapter(kind) {
  if(!adapters.has(kind))adapters.set(kind,overlay({flowchart:flow,swimlane:flow,sequence,class:classes,json:dataAdapter}[kind]??lines(kind),kind));
  return adapters.get(kind);
}

// Orbfin figures: shapes, photographs, magnified details and annotations.
// Statements keep their tokens and comments. Only the edited ones are rewritten.
const quotedText='"(?:[^"\\\\]|\\\\.)*"';
const annotationTypes={note:'labels',badge:'labels',frame:'labels',image:'shows'};
const pageAir=20;
const near=(a,b,air=0)=>Math.abs(a[0]-b[0])<(a[2]+b[2])/2+air&&Math.abs(a[1]-b[1])<(a[3]+b[3])/2+air;
const numbers=s=>(String(s??'').match(/-?[\d.]+/g)??[]).map(Number);
const list=v=>'['+v.join(',')+']';
const figure={
  // Tokens after the text: key=value, flags, and "labels target".
  tokens(s) {
    const out=[];
    for(const m of s.matchAll(/(?:labels|shows)\s+\S+|[^\s=]+\s*=\s*(?:"(?:[^"\\]|\\.)*"|\[(?:[^[\]]|\[[^\]]*\])*\]|[^\s{]+)|[^\s{]+/g))out.push(m[0]);
    return out;
  },
  cut(s) {
    // Split off a trailing comment, which may not start inside quotes.
    const m=s.match(/^((?:"(?:[^"\\]|\\.)*"|(?!\/\/)[^"])*)(\/\/.*)$/);
    return m?[m[1],m[2]]:[s,''];
  },
  parse(source,engine,assets) {
    const M={items:new Map(),order:[],edges:[],relations:[],lines:source.split('\n'),slide:null,width:900,height:560,bounds:{},area:{},engine,assets};
    const open=[];
    const read=(x,rest)=>{
      const [body,comment]=this.cut(rest),brace=/\{\s*$/.test(body);
      x.comment=comment;x.block=brace;x.tokens=this.tokens(brace?body.replace(/\{\s*$/,''):body);
    };
    for(let i=0;i<M.lines.length;i++){
      const at=i;let text=M.lines[i];
      // A long statement may go on with key=value lines.
      while(/^\s*[A-Za-z_]\w*\s*(:|<->|->|--)/.test(text)&&!this.cut(text)[1]&&/^\s+[A-Za-z_]\w*\s*=/.test(M.lines[i+1]??''))text+=' '+M.lines[++i].trim();
      const s=text.trim();let m;
      if(/^slide\b/.test(s)){M.slide=at;continue}
      if(/^\}/.test(s)){const b=open.pop();if(b)b.end=i;continue}
      if(m=s.match(new RegExp('^([A-Za-z_]\\w*)\\s*:\\s*([A-Za-z_]\\w*)\\s*('+quotedText+')?\\s*(.*)$'))){
        const x={id:m[1],type:m[2],text:m[3]===undefined?undefined:JSON.parse(m[3]),line:at,last:i,end:i,parent:open.at(-1)??null};
        read(x,m[4]);M.items.set(x.id,x);M.order.push(x.id);
        if(x.block)open.push(x);
        continue;
      }
      if(m=s.match(/^rel\s+(\S+)\s+(\w+)\s+(\S+)/)){M.relations.push({line:at,from:m[1],kind:m[2],to:m[3]});continue}
      if(m=s.match(new RegExp('^([A-Za-z_]\\w*)\\s*(<->|->|--)\\s*([A-Za-z_]\\w*)\\s*('+quotedText+')?\\s*(.*)$'))){
        const e={i:M.edges.length,line:at,last:i,from:m[1],arrow:m[2],to:m[3],text:m[4]===undefined?undefined:JSON.parse(m[4])};
        read(e,m[5]);M.edges.push(e);
      }
    }
    for(const x of M.items.values())x.note=annotationTypes[x.type]&&x.tokens.some(t=>/^(labels|shows)\s/.test(t))?x.tokens.find(t=>/^(labels|shows)\s/.test(t)).replace(/^\w+\s+/,''):null;
    try{
      const d=engine.describe(source,assets);
      for(const n of d.nodes)M.bounds[n.id]=n.bounds;
      // Percentages count from the picture itself, which may not fill its box.
      M.area={...M.bounds};
      for(const x of M.items.values()){
        const b=M.bounds[x.id],a=x.type==='image'&&!x.note&&assets?.[JSON.parse(this.get(x,'src')??'null')??x.id];
        if(b&&a?.w){const k=Math[/cover/.test(this.get(x,'fit')??'')?'max':'min'](b[2]/a.w,b[3]/a.h);M.area[x.id]=[b[0],b[1],a.w*k,a.h*k]}
      }
      if(d.slide){M.width=d.slide.w;M.height=d.slide.h}
      M.placed=d.annotations??[];M.drawn=d.edges;
    }catch{M.placed=[]}
    M.photo=M.order.find(id=>M.items.get(id).type==='image'&&!M.items.get(id).note)??null;
    return M;
  },
  get(x,key) {
    const t=x.tokens.find(t=>t===key||t.startsWith(key+'=')||t.startsWith(key+' '));
    return t===undefined?undefined:t===key?true:t.slice(key.length).replace(/^\s*=?\s*/,'');
  },
  set(x,key,value) {
    const tokens=[...x.tokens],i=tokens.findIndex(t=>t===key||t.startsWith(key+'=')||t.startsWith(key+' '));
    const text=value===true?key:/^(labels|shows)$/.test(key)?key+' '+value:key+'='+value;
    if(value===null||value===undefined||value===false){if(i>=0)tokens.splice(i,1)}
    else if(i>=0)tokens[i]=text;else tokens.push(text);
    return {...x,tokens};
  },
  write(x) {
    const text=x.text===undefined?'':' '+JSON.stringify(x.text),rest=x.tokens.length?' '+x.tokens.join(' '):'';
    return (x.arrow?x.from+' '+x.arrow+' '+x.to:x.id+': '+x.type)+text+rest+(x.block?' {':'')+(x.comment?' '+x.comment:'');
  },
  look:(M,key)=>key.k==='edge'?M.edges[key.i]:M.items.get(key.id),
  read(source,M){return this.parse(source,M.engine,M.assets)},
  // Rewrite one statement. M supplies the engine and the pictures.
  put(source,M,key,change) {
    const N=this.read(source,M),x=this.look(N,key);
    return splice(source,x.line,x.last-x.line+1,indentOf(N.lines[x.line])+this.write(change(x)));
  },
  append:(source,...lines)=>{
    const rows=source.split('\n');let i=rows.length;
    while(i>1&&!rows[i-1].trim())i--;
    return splice(source,i,0,...lines);
  },
  hue(x) {
    const v=this.get(x,'color')??this.get(x,'border')??this.get(x,'ink');
    return colorNames.includes(v)?v:colorNames.find(c=>palette[c][1]===v?.toLowerCase?.());
  },

  // ---- A magnified detail is one thing: region, line, enlargement and text ----
  detail(M,id) {
    const x=M.items.get(id);
    if(!x||!['focus','zoom'].includes(x.type))return null;
    const region=x.type==='zoom'?this.get(x,'from'):id,zooms=[...M.items.values()].filter(q=>q.type==='zoom'&&this.get(q,'from')===region).map(q=>q.id);
    const all=new Set([region,...zooms]),notes=[...[...M.items.values()].filter(q=>all.has(q.note)).map(q=>q.id),...M.relations.filter(r=>all.has(r.to)&&M.items.get(r.from)&&!all.has(r.from)).map(r=>r.from)];
    return {region,zooms,notes,edges:M.edges.filter(e=>all.has(e.from)&&all.has(e.to)),caption:notes.find(n=>M.items.get(n).text!==undefined)??null};
  },
  paint(source,M,key,color) {
    const N=this.read(source,M);let out=source;
    const dye=(k,name)=>{out=this.put(out,M,k,x=>this.set(x,name,color))};
    if(key.k==='edge'){
      const e=N.edges[key.i],d=this.detail(N,e.from);
      if(!d)return this.put(source,M,key,x=>this.set(x,'color',color));
      key={k:'item',id:e.from};
    }
    const d=this.detail(N,key.id);
    for(const id of d?[d.region,...d.zooms,...d.notes]:[key.id]){
      const x=N.items.get(id);
      dye({k:'item',id},x.type==='text'?'ink':['focus','zoom'].includes(x.type)||this.get(x,'border')!==undefined&&!x.note?'border':'color');
    }
    for(const e of d?.edges??[])dye({k:'edge',i:e.i},'color');
    return out;
  },
  // Give the enlargement the proportions and the outline of its region.
  match(source,M,region) {
    const N=this.read(source,M),b=N.bounds[region],x=N.items.get(region);
    if(!b)return source;
    for(const id of this.detail(N,region).zooms){
      const z=N.bounds[id],side=Math.sqrt(z[2]*z[3]),k=Math.sqrt(b[2]/b[3]),radius=+this.get(x,'radius');
      source=this.put(source,M,{k:'item',id},q=>this.set(this.set(this.set(q,'size',list([side*k,side/k].map(Math.round))),'round',!!this.get(x,'round')),'radius',radius?Math.round(radius*side*k/b[2]):null));
    }
    return source;
  },

  // ---- Positions ----
  // A line has a length only.
  span:(x,size)=>x.type==='line'?size[0]:list(size),
  // Put the center of a shape exactly at a point, whatever its statement says.
  place(M,x,cx,cy,w=M.bounds[x.id]?.[2]??0) {
    const p=M.area[this.get(x,'ref')],align=x.type==='text'?this.get(x,'align'):null,r=n=>Math.round(n*100)/100;
    cx+=align==='left'?-w/2:align==='right'?w/2:0;
    x=this.set(x,'offset',null);
    if(p){
      const at=[r((cx-p[0]+p[2]/2)/p[2]*100),r((cy-p[1]+p[3]/2)/p[3]*100)],inside=at.map(v=>Math.max(0,Math.min(100,v)));
      if(x.type==='focus'||at.every((v,i)=>v===inside[i]))return this.set(x,'at',list(inside.map(v=>v+'%')));
      // A share of the picture cannot lie outside it. Count from the page instead.
      const size=this.get(x,'size');
      if(/%/.test(size??'')){const s=numbers(size);x=this.set(x,'size',/\[/.test(size)?list(s.map((v,i)=>r(v/100*p[2+i]))):r(s[0]/100*p[2]))}
      x=this.set(x,'ref',null);
    }
    return this.set(x,'at',list([cx,cy].map(v=>x.type==='line'?+v.toFixed(1):Math.round(v*2)/2)));
  },
  measure(M,x,w,h) {
    const p=M.area[this.get(x,'ref')];
    return p&&/%/.test(this.get(x,'size')??'')?list([+(w/p[2]*100).toFixed(2)+'%',+(h/p[3]*100).toFixed(2)+'%']):list([Math.round(w),Math.round(h)]);
  },
  // Write down where the automatic layout has put everything, before the first
  // manual move. Otherwise the rest would rearrange around the moved shape.
  settle(source,M) {
    const N=this.read(source,M);
    for(const x of N.items.values()){
      if(x.parent||x.block||x.note||['at','in','left','right','above','below','ref'].some(k=>this.get(x,k)!==undefined&&(k!=='ref'||this.get(x,'at')!==undefined)))continue;
      const b=N.bounds[x.id];
      if(b)source=this.put(source,M,{k:'item',id:x.id},q=>this.set(this.get(q,'size')===undefined?this.set(q,'size',this.span(q,b.slice(2).map(Math.round))):q,'at',list(b.slice(0,2).map(v=>Math.round(v*2)/2))));
    }
    return source;
  },
  free:(M,x)=>!x.parent&&!x.block,
  move(source,M,id,cx,cy) {
    const b=M.bounds[id],x=M.items.get(id);
    if(x.note)return this.moveNote(source,M,id,cx-b[0],cy-b[1]);
    if(M.slide!==null&&id!==M.photo&&(!this.sized(M)||this.slots(M))){
      // 16:9 and the like have a fixed edge. Any other page follows the shape.
      cx=Math.max(0,Math.min(M.width,cx));cy=Math.max(0,Math.min(M.height,cy));
    }
    source=this.settle(source,M);
    source=this.put(source,M,{k:'item',id},q=>this.place(M,['in','left','right','above','below','gap'].reduce((o,k)=>this.set(o,k,null),q),cx,cy));
    // An older caption is a box of its own. It travels with the enlargement.
    const c=x.type==='zoom'?this.detail(M,id).caption:null;
    if(c&&!M.items.get(c).note){const q=M.bounds[c];source=this.put(source,M,{k:'item',id:c},o=>this.place(M,o,q[0]+cx-b[0],q[1]+cy-b[1]))}
    return source;
  },
  moveNote(source,M,id,dx,dy) {
    const x=M.items.get(id),parent=M.bounds[x.note],now=M.placed.find(q=>q.id===id),b=M.bounds[id];
    if(x.type==='frame'||x.type==='badge'&&this.get(x,'at')!==undefined&&M.items.get(x.note)?.type==='image'){
      const o=numbers(this.get(x,'offset'));
      const u=(b[0]+dx-(o[0]??0)-parent[0])/parent[2]*100+50,v=(b[1]+dy-(o[1]??0)-parent[1])/parent[3]*100+50,hold=n=>Math.max(0,Math.min(100,n));
      // A number may stand beside its picture. The offset takes what is left over.
      const rest=[(u-hold(u))/100*parent[2],(v-hold(v))/100*parent[3]].map(Math.round);
      if(x.type==='badge'&&rest.some(Boolean))return this.put(source,M,{k:'item',id},q=>this.set(this.set(q,'at',list([percent(u),percent(v)])),'offset',list(rest.map((n,i)=>n+(o[i]??0)))));
      return this.put(source,M,{k:'item',id},q=>this.set(q,'at',list([percent((b[0]+dx-(o[0]??0)-parent[0])/parent[2]*100+50),percent((b[1]+dy-(o[1]??0)-parent[1])/parent[3]*100+50)])));
    }
    return this.put(source,M,{k:'item',id},q=>this.set(q,'offset',list([(now?.offset?.[0]??0)+dx,(now?.offset?.[1]??0)+dy].map(Math.round))));
  },
  // ---- The page ----
  // Free pages have a size of their own. 16:9 and the like stay as they are.
  sized:M=>M.slide!==null&&/\bsize\s*=/.test(figure.cut(M.lines[M.slide])[0]),
  slots(M){return [...M.items.values()].some(x=>this.get(x,'in')!==undefined)},
  setPage:(source,w,h)=>source.replace(/^(\s*slide\b)([^\n]*)/m,(_,head,rest)=>{
    const size='size='+list([w,h]);
    return head+(/\bsize\s*=/.test(rest)?rest.replace(/\bsize\s*=\s*\[[^\]]*\]/,()=>size):' '+size+rest.replace(/^\s*\d+:\d+/,''));
  }),
  // The place of the whole figure in the text around it.
  align:M=>(M.slide!==null&&figure.cut(M.lines[M.slide])[0].match(/\balign\s*=\s*(\w+)/)?.[1])||'left',
  setAlign(source,M,to) {
    if(M.slide===null){
      if(to==='left')return source;
      // Without a page there is no line to write it on. Add a page that fits.
      source=this.settle(source,M);
      const N=this.read(source,M),head=N.lines.findIndex(l=>/^\s*figure\s/.test(l));
      source=this.fit(splice(source,head+1,0,'slide size=[900,600]'),M);M=this.read(source,M);
    }
    const line=M.lines[M.slide],[body,comment]=this.cut(line),rest=body.replace(/\s+align\s*=\s*\w+/,'').trimEnd();
    return splice(source,M.slide,1,rest+(to==='left'?'':' align='+to)+(comment?' '+comment:''));
  },
  // Everything visible, with its lines, angles, words and connectors. Only a
  // picture may touch the edge of the page. Other things get some air.
  extent(source,M,air=0) {
    const {flush:p,ink:q}=M.engine.extent(source,M.assets);
    return p||q?[0,1,2,3].map(i=>{const s=i<2?-1:1;return !q?p[i]:p&&p[i]*s>=q[i]*s?p[i]:q[i]+s*air}):null;
  },
  // Change the page by whole units on each side and keep the drawing in place.
  frame(source,M,[left,top,right,bottom]) {
    source=this.settle(source,M);
    const N=this.read(source,M),w=Math.max(40,N.width+left+right),h=Math.max(40,N.height+top+bottom);
    for(const x of N.items.values()){
      const at=this.get(x,'at'),size=this.get(x,'size'),b=N.bounds[x.id];
      if(x.parent||x.note||this.get(x,'ref')!==undefined)continue;
      source=this.put(source,M,{k:'item',id:x.id},q=>{
        // Shares of the page would change along with it.
        if(b&&/%/.test(size??''))q=this.set(q,'size',this.span(q,b.slice(2)));
        return /^\[/.test(at??'')?this.set(q,'at',list(numbers(at).map((v,i)=>+((/%/.test(at)?v/100*[N.width,N.height][i]:v)+[left,top][i]).toFixed(2)))):q;
      });
    }
    source=this.setPage(source,w,h);
    // Notes choose their place by the page. Hold those that would jump.
    const now=this.read(source,M).placed;
    for(const o of N.placed){
      const q=now.find(q=>q.id===o.id);
      if(o.offset&&q?.offset&&Math.hypot(o.offset[0]-q.offset[0],o.offset[1]-q.offset[1])>1)source=this.put(source,M,{k:'item',id:o.id},x=>this.set(x,'offset',list(o.offset.map(Math.round))));
    }
    return source;
  },
  fit(source,M) {
    // A layout may center itself again on the new page, so look twice.
    for(let i=0;i<3;i++){
      const N=this.read(source,M),e=this.extent(source,M,pageAir);
      if(!e)return source;
      const by=[-Math.floor(e[0]),-Math.floor(e[1]),Math.ceil(e[2])-N.width,Math.ceil(e[3])-N.height];
      if(by.every(v=>!v))break;
      source=this.frame(source,M,by);
    }
    return source;
  },
  // Extend the page where a change has pushed something over its edge. What was
  // cut off before stays so, because the author may want it that way.
  room(source,M) {
    try{
      const N=this.read(source,M);
      if(!this.sized(N)||this.slots(N))return source;
      const over=(e,P)=>e?[-e[0],-e[1],e[2]-P.width,e[3]-P.height]:[0,0,0,0];
      const now=over(this.extent(source,M),N),old=over(this.extent(M.lines.join('\n'),M),M),want=over(this.extent(source,M,pageAir),N);
      const by=now.map((v,i)=>v>Math.max(0,old[i])+.5?Math.ceil(want[i]):0);
      // A centered page grows on both sides, so that nothing moves on the screen.
      if(this.align(N)==='center')by[0]=by[2]=Math.max(by[0],by[2]);
      return by.some(Boolean)?this.frame(source,M,by):source;
    }catch{return source}
  },
  // Swap places in an automatic layout.
  reorder(source,M,id,other) {
    const a=M.items.get(id),b=M.items.get(other);
    if(!a||!b||a.parent!==b.parent||a===b)return null;
    const rows=source.split('\n'),[p,q]=a.line<b.line?[a,b]:[b,a],cut=x=>rows.slice(x.line,x.end+1);
    return [...rows.slice(0,p.line),...cut(q),...rows.slice(p.end+1,q.line),...cut(p),...rows.slice(q.end+1)].join('\n');
  }
};

// What can be done to an Orbfin figure, in the same form as mermaidAdapter.
const figureShapes=[['line','Straight line'],['box','Rectangle'],['circle','Circle'],['ellipse','Ellipse'],['diamond','Diamond'],['triangle','Triangle'],['polygon','Polygon'],['cylinder','Cylinder'],['cloud','Cloud'],['callout','Speech bubble'],['arrow','Block arrow'],['star','Star'],['text','Words']];
const pictureTypes=['image','focus','zoom'],polygonSides=[3,4,5,6,7,8,10,12];
const figureAdapter={
  language:'orbfin',kind:'orbfin',
  hits(M,svg) {
    const out=[],pick=s=>svg.querySelector(s),nth=new Map();
    for(const e of M.edges){
      const pair=e.from+'->'+e.to,k=nth.get(pair)??0;nth.set(pair,k+1);
      const el=svg.querySelectorAll('[data-edge][data-from="'+e.from+'"][data-to="'+e.to+'"]')[k];
      if(el)out.push({key:{k:'edge',i:e.i},line:e.line,target:pair+(k?'#'+(k+1):''),el,path:el.querySelector('path'),caption:el.querySelector('text')});
    }
    for(const id of M.order){
      const x=M.items.get(id),el=pick('[data-node="'+id+'"]'),b=M.bounds[id];
      // A thin line needs a wider area to press.
      if(el&&x.type==='line'){const wide=el.querySelector('line').cloneNode();wide.setAttribute('style','stroke:transparent;stroke-width:18;stroke-dasharray:none;pointer-events:stroke');el.append(wide)}
      if(el&&b)out.push({key:{k:'item',id},line:x.line,target:id,el,box:b,note:x.note?x:null,back:id===M.photo,node:!x.note&&x.type!=='line'&&!pictureTypes.includes(x.type),turn:pictureTypes.includes(x.type)||x.note?0:+figure.get(x,'rotate')||0});
    }
    return out;
  },
  caption(M,key){const d=key.k==='item'&&figure.detail(M,key.id);return d?d.caption??false:null},
  name(M,key){const c=this.caption(M,key);return c?M.items.get(c).text:c===false?'':figure.look(M,key)?.text??''},
  rename(source,key,name,M) {
    const c=this.caption(M,key),empty=!name.trim();
    if(c===null){
      const x=figure.look(M,key);
      if(empty&&(x.type==='text'||x.note))return {source,select:key};
      return {source:figure.put(source,M,key,q=>({...q,text:empty?undefined:name})),select:key};
    }
    if(c)return empty?{...this.remove(source,{k:'item',id:c},M),select:key}:{source:figure.put(source,M,{k:'item',id:c},q=>({...q,text:name})),select:key};
    if(empty)return {source,select:key};
    return {source:this.describe(source,M,figure.detail(M,key.id).zooms[0]??key.id,name),select:key};
  },
  describe(source,M,id,text) {
    const b=M.bounds[id],below=M.slide===null||b[1]+b[3]/2+46<=M.height;
    return figure.append(source,freshId(source,'note')+': note '+JSON.stringify(text)+' labels '+id+' offset='+list([0,(below?1:-1)*Math.round(b[3]/2+19)])+' color='+(figure.hue(M.items.get(id))??'red'));
  },
  // A free place for a new shape. A right-click gives the exact point.
  spot(M,at) {
    if(at)return at;
    const boxes=Object.values(M.bounds),photo=M.area[M.photo];
    let page=photo??[M.width/2,M.height/2,M.width,M.height];
    if(!photo&&M.slide===null){
      if(!boxes.length)return [0,0];
      const r=Math.max(...boxes.map(b=>b[0]+b[2]/2));
      return [r+110,boxes[0][1]];
    }
    let best=null;
    for(const v of [.5,.3,.7,.18,.84])for(const u of [.5,.3,.7,.14,.86]){
      const q=[page[0]+(u-.5)*page[2],page[1]+(v-.5)*page[3]];
      const air=Math.min(400,...Object.entries(M.bounds).filter(([id])=>id!==M.photo).map(([,b])=>Math.hypot(Math.max(0,Math.abs(q[0]-b[0])-b[2]/2-60),Math.max(0,Math.abs(q[1]-b[1])-b[3]/2-35))))-Math.hypot(u-.5,v-.5)*180;
      if(!best||air>best.air)best={air,q};
    }
    return best.q;
  },
  add(source,M,type,at) {
    source=figure.settle(source,M);
    const [x,y]=this.spot(M,at),id=freshId(source,'s');
    const size={line:'200',polygon:'[110,110] sides=6',circle:'90',star:'90',ellipse:'[130,80]',diamond:'[130,90]',triangle:'[110,90]',cylinder:'[100,100]',cloud:'[150,90]',arrow:'[150,50]',callout:'[170,80]'}[type]??'[140,70]';
    const text={box:T('Box'),callout:T('A word'),cylinder:T('Storage'),cloud:T('Cloud'),text:T('Words')}[type];
    const line=id+': '+type+(text?' '+JSON.stringify(text):'')+' at='+list([x,y].map(Math.round))+(type==='text'?' font=20 bold':' size='+size+' color=blue');
    return {source:figure.append(source,line),select:{k:'item',id},edit:!!text};
  },
  addNote(source,M,target,type,at) {
    const id=freshId(source,{note:'note',badge:'num',frame:'mark'}[type]),x=M.items.get(target),b=M.area[target],picture=x&&pictureTypes.includes(x.type);
    let more='';
    if(picture&&(at||type!=='note'||target===M.photo)){
      const p=at??this.spot(M,null),inside=[(p[0]-b[0])/b[2]*100+50,(p[1]-b[1])/b[3]*100+50];
      more=' at='+list(inside.map(percent));
      if(type==='badge')more+=' offset=[0,0]';
      if(type==='note')more+=' offset='+list([p[0]<b[0]+b[2]*.12?150:-150,p[1]-90<b[1]-b[3]/2+24?80:-80]);
      if(type==='frame')more+=' size=[20%,20%]';
    }
    const n=Math.max(0,...[...M.items.values()].filter(q=>/^(badge|circle)$/.test(q.type)&&/^\d+$/.test(q.text??'')).map(q=>+q.text))+1;
    const text={note:' '+JSON.stringify(T('Write a note')),badge:' "'+n+'"'}[type]??'';
    return {source:figure.append(source,id+': '+type+text+' labels '+target+more+' color=red'),select:{k:'item',id},edit:type==='note'};
  },
  addImage(source,M,target,name,a) {
    const k=Math.min(1,170/a.w,130/a.h),id=freshId(source,'img');
    return {source:figure.append(source,id+': image src='+JSON.stringify(name)+' shows '+target+' size='+list([a.w,a.h].map(v=>Math.max(8,Math.round(v*k))))),select:{k:'item',id}};
  },
  // A picture that stands on its own.
  placeImage(source,M,name,a,at) {
    source=figure.settle(source,M);
    const k=Math.min(1,260/a.w,200/a.h),[x,y]=this.spot(M,at),id=freshId(source,'photo');
    return {source:figure.append(source,id+': image src='+JSON.stringify(name)+' at='+list([x,y].map(Math.round))+' size='+list([a.w,a.h].map(v=>Math.max(8,Math.round(v*k))))+' alt='+JSON.stringify(T('Picture'))),select:{k:'item',id}};
  },
  addZoom(source,M,photo,at) {
    source=figure.settle(source,M);
    M=figure.read(source,M);
    const b=M.area[photo],[x,y]=at??this.spot(M,null),w=b[2]*.18,h=Math.min(b[3]*.5,w*.62),k=Math.min(b[2]*.34,260)/w,W=Math.round(w*k),H=Math.round(h*k);
    const f=freshId(source,'focus'),z=freshId(source,'zoom'),side=x<b[0]?1:-1,page=M.slide===null?[b[0]-b[2]/2,b[1]-b[3]/2,b[0]+b[2]/2,b[1]+b[3]/2]:[0,0,M.width,M.height];
    const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v)),o=[clamp(x+side*(w/2+W/2+60),page[0]+W/2+10,page[2]-W/2-10),clamp(y-90,page[1]+H/2+10,page[3]-H/2-60)];
    // The region goes right after its photograph, below everything else on it.
    source=splice(source,M.items.get(photo).last+1,0,f+': focus ref='+photo+' at='+list([(x-b[0])/b[2]*100+50,(y-b[1])/b[3]*100+50].map(percent))+' size='+list([w/b[2]*100,h/b[3]*100].map(percent))+' alt='+JSON.stringify(T('Detail'))+' border=red stroke=3');
    source=figure.append(source,z+': zoom from='+f+' at='+list(o.map(Math.round))+' size='+list([W,H])+' border=red stroke=3',f+' -- '+z+' color=red route=direct',
      freshId(source,'note')+': note '+JSON.stringify(T('Write a note'))+' labels '+z+' offset='+list([0,Math.round(H/2+19)])+' color=red');
    return {source,select:{k:'item',id:z},edit:true};
  },
  next(source,M,id,at) {
    source=figure.settle(source,M);M=figure.read(source,M);
    const b=M.bounds[id],[u,v]=directions[at],w=freshId(source,'s'),x=b[0]+u*(b[2]/2+120),y=b[1]+v*(b[3]/2+85),low=M.slide===null||figure.sized(M)&&!figure.slots(M)?-Infinity:1;
    source=figure.append(source,w+': box '+JSON.stringify(T('Box'))+' at='+list([Math.max(60*low,x),Math.max(30*low,y)].map(Math.round))+' size=[120,60] color=blue',id+' -> '+w);
    return {source,select:{k:'item',id:w},edit:true};
  },
  joins:(key,hit)=>key.k==='item'&&!!hit?.node,
  connect(source,a,b,from,to,M) {
    if(M.items.get(a.id)?.note){
      for(let t=to,i=0;t&&i<=M.order.length;i++){if(t===a.id)return {source:null,say:T('An annotation cannot point at itself.')};t=M.items.get(t)?.note}
      const x=M.items.get(a.id),verb=annotationTypes[x.type],image=M.items.get(to)?.type==='image';
      return {source:figure.put(source,M,a,q=>{
        q=figure.set(figure.set(q,'at',null),verb,to);
        return x.type==='frame'?figure.set(image?figure.set(q,'at','[50%,50%]'):q,'size',image?'[30%,30%]':null):q;
      }),select:a,say:T('Changed the target.')};
    }
    if(a.k!=='item'||b.k!=='item'||a.id===b.id||M.items.get(b.id).note)return null;
    return {source:figure.append(source,a.id+' -> '+b.id),select:{k:'edge',i:M.edges.length}};
  },
  reconnect(source,i,end,key,M) {
    if(key.k!=='item'||M.items.get(key.id).note)return null;
    return {source:figure.put(source,M,{k:'edge',i},e=>({...e,[end==='a'?'from':'to']:key.id})),select:{k:'edge',i}};
  },
  remove(source,key,M) {
    if(key.k==='edge'){const e=M.edges[key.i];return {source:splice(source,e.line,e.last-e.line+1)}}
    const gone=new Set([key.id]);
    for(let size=0;gone.size>size;){
      size=gone.size;
      for(const x of M.items.values()){
        if(gone.has(x.id))continue;
        const refs=[...(x.note?.split(/->|#/)??[]),figure.get(x,'ref'),figure.get(x,'from'),x.parent?.id];
        if(refs.some(r=>gone.has(r))){gone.add(x.id);continue}
        // A bare dot that only served as the tip of a removed leader.
        const own=M.edges.filter(e=>e.from===x.id||e.to===x.id);
        if(own.length&&own.every(e=>gone.has(e.from)||gone.has(e.to))&&(x.type==='focus'||x.type==='circle'&&!x.text&&+figure.get(x,'size')<=16))gone.add(x.id);
      }
      for(const r of M.relations)if(gone.has(r.to)&&pictureTypes.includes(M.items.get(r.to)?.type)&&M.items.has(r.from))gone.add(r.from);
    }
    const cut=new Set(),drop=x=>{for(let i=x.line;i<=(x.end??x.last);i++)cut.add(i)};
    for(const id of gone)drop(M.items.get(id));
    for(const e of M.edges)if(gone.has(e.from)||gone.has(e.to))drop(e);
    for(const r of M.relations)if(gone.has(r.from)||gone.has(r.to))cut.add(r.line);
    return {source:M.lines.filter((_,i)=>!cut.has(i)).join('\n')};
  },

  // ---- Menus ----
  noteKinds(M,target,at) {
    const picture=pictureTypes.includes(M.items.get(target)?.type);
    return [['note','Note with a leader','explain'],['badge','Number','badge'],['frame','Frame','frame'],...(M.items.get(target)?.type==='image'&&!M.items.get(target).note?[['zoom','Magnified detail','zoom']]:[])]
      .map(([type,label,icon])=>({label:T(label),icon,run:(s,p)=>type==='zoom'?this.addZoom(s,M,target,picture?at??p:null):this.addNote(s,M,target,type,picture?at??p:null)}));
  },
  shapeItems(M) {
    return [...figureShapes.map(([type,label])=>({label:T(label),icon:type,run:(s,p)=>this.add(s,M,type,p)})),{divider:true},{label:T('Picture…'),icon:'open',pick:(name,a)=>(s,p)=>this.placeImage(s,M,name,a,p)}];
  },
  // Left, center or right in the text around the figure.
  align(M,select=null) {
    return [{label:T('Align'),icon:'alignleft',plain:true,whole:true,items:[['left','Align left'],['center','Align center'],['right','Align right']].map(([to,label])=>
      ({label:T(label),icon:'align'+to,on:figure.align(M)===to,run:s=>({source:figure.setAlign(s,M,to),select})}))}];
  },
  // Free space around the drawing.
  margin(M,select=null) {
    if(M.slide===null||figure.slots(M))return [];
    const wider=(label,...by)=>({label:T(label),run:s=>({source:figure.frame(s,M,by),select})});
    return [{label:T('Margin'),icon:'frame',plain:true,whole:true,items:[{label:T('Fit to content'),run:s=>({source:figure.fit(s,M),select})},{divider:true},
      wider('Wider',0,0,220,0),wider('Taller',0,0,0,160),wider('Wider on the left',220,0,0,0),wider('Taller at the top',0,160,0,0)]}];
  },
  adds(M) {
    return [...(M.photo?[{label:T('Annotation'),icon:'explain',items:this.noteKinds(M,M.photo)}]:[]),{label:T('Shape'),icon:'shapes',items:this.shapeItems(M)},...this.align(M),...this.margin(M)];
  },
  tools(M,key) {
    const x=figure.look(M,key);
    if(!x)return [];
    const A=this,put=change=>s=>({source:figure.put(s,M,key,change),select:key}),flag=(name,label,icon)=>({label:T(label),icon,on:!!figure.get(x,name),run:put(q=>figure.set(q,name,!figure.get(x,name)))});
    const text={label:T('Text'),icon:'text',rename:true},remove={label:T('Delete'),icon:'delete',remove:true,run:s=>A.remove(s,key,M)};
    const color={label:T('Color'),icon:'color',items:swatches(figure.hue(x)??(x.note?x.type==='image'?'gray':'red':undefined),c=>s=>({source:figure.paint(s,M,key,c),select:key}))};
    if(key.k==='edge')return [text,{label:T('Line'),icon:'dash',items:[['->','Arrow'],['<->','Arrows at both ends'],['--','Line only']].map(([arrow,label])=>({label:T(label),on:x.arrow===arrow,run:put(q=>({...q,arrow}))}))},
      flag('dashed','Dashed','dash'),color,{label:T('Annotate'),icon:'explain',run:s=>A.addNote(s,M,x.from+'->'+x.to,'note')},remove];
    const swap={label:T('Replace picture…'),icon:'open',pick:(name,a)=>s=>{const b=M.bounds[key.id];return {source:figure.put(s,M,key,q=>figure.set(figure.set(q,'src',JSON.stringify(name)),'size',list([b[2],b[2]*a.h/a.w].map(Math.round)))),select:key,say:T('Replaced the picture. Check where the annotations point.')}}};
    if(x.note){
      const target={label:T('Change target'),icon:'right',go:f=>f.aim(T('Press what this annotation is about. Esc cancels.'),hit=>f.act(s=>A.connect(s,key,hit.key,null,hit.target,f.model)))};
      return [...(x.type==='note'||x.type==='badge'?[text]:[]),...(x.type==='image'?[{label:T('Annotate'),icon:'explain',items:this.noteKinds(M,key.id)},swap]:[]),color,...(x.type==='frame'?[flag('dashed','Dashed','dash')]:[]),
        ...(figure.get(x,'offset')&&x.type!=='frame'?[{label:T('Reset position'),icon:'undo',run:put(q=>figure.set(q,'offset',null))}]:[]),target,remove];
    }
    if(x.type==='image')return [{label:T('Annotate here'),icon:'explain',items:this.noteKinds(M,key.id)},swap,
      ...(key.id===M.photo?[...this.align(M,key),...this.margin(M,key)]:[]),remove];
    if(x.type==='focus'||x.type==='zoom'){
      const {region}=figure.detail(M,key.id),r=M.items.get(region),now=figure.get(r,'round')?'round':figure.get(r,'radius')?'soft':'';
      return [text,color,{label:T('Outline'),icon:'box',items:[['','Rectangle'],['soft','Rounded'],['round','Circle']].map(([v,label])=>({label:T(label),on:now===v,run:s=>{
        const b=M.bounds[region],out=figure.put(s,M,{k:'item',id:region},q=>figure.set(figure.set(q,'round',v==='round'),'radius',v==='soft'?Math.max(3,Math.round(Math.min(b[2],b[3])*.18)):null));
        return {source:figure.match(out,M,region),select:key};
      }}))},remove];
    }
    const free=figure.free(M,x),turn=+figure.get(x,'rotate')||0;
    const line=x.type==='line',sides=x.type==='polygon'&&!figure.get(x,'points');
    return [...(x.block||line?[]:[text]),color,{label:T('Annotate'),icon:'explain',items:[...this.noteKinds(M,key.id),{label:T('Picture…'),icon:'open',pick:(name,a)=>s=>A.addImage(s,M,key.id,name,a)}]},
      ...(line?[flag('dashed','Dashed','dash')]:x.type==='text'||x.block?[]:[flag('solid','Fill','fill'),flag('dashed','Dashed','dash'),
        ...(sides?[{label:T('Corners'),icon:'polygon',items:polygonSides.map(n=>({label:String(n),on:(+figure.get(x,'sides')||6)===n,run:put(q=>figure.set(q,'sides',n))}))}]:[]),
        ...(figure.get(x,'points')?[]:[{label:T('Kind of shape'),icon:'diamond',items:figureShapes.filter(([t])=>!['text','line'].includes(t)).map(([type,label])=>({label:T(label),icon:type,on:x.type===type,run:put(q=>figure.set({...q,type},'sides',type==='polygon'?+figure.get(q,'sides')||6:null))}))}])]),
      ...(free?[{label:T('Rotate'),icon:'rotate',menu:true,items:[0,45,90,135,180,-45,-90].map(a=>({label:a+'°',on:turn===a,run:put(q=>figure.set(q,'rotate',a||null))}))},
        {label:T('Duplicate'),icon:'copy',run:s=>{
          const id=freshId(s,key.id.replace(/\d+$/,'')||'s'),out=figure.settle(s,M),b=M.bounds[key.id],q=figure.read(out,M).items.get(key.id);
          return {source:figure.append(out,figure.write({...figure.place(M,q,b[0]+24,b[1]+24),id,comment:''})),select:{k:'item',id}};
        }},
        {label:T('Order'),icon:'layers',menu:true,items:[[1,'Bring forward','up'],[-1,'Send backward','down']].map(([d,label,icon])=>({label:T(label),icon,run:s=>{
          const peers=M.order.filter(id=>!M.items.get(id).parent&&!M.items.get(id).note),o=peers[peers.indexOf(key.id)+d],q=M.items.get(o);
          if(!q||q.type==='image'||['ref','from'].some(k=>figure.get(d<0?x:q,k)===(d<0?o:key.id)))return null;
          const out=figure.reorder(figure.settle(s,M),M,key.id,o);
          return out&&{source:out,select:key};
        }}))}]:[]),remove];
  },
  handles(M,key,hit) {
    if(!this.joins(key,hit)||M.items.get(key.id).block||['text','line'].includes(M.items.get(key.id).type))return [];
    const free=!M.items.get(key.id).parent;
    return ['n','e','s','w'].map(at=>({at,connect:true,label:T(free?'Press to add. Pull to a part to connect.':'Pull to a part to connect.'),run:s=>free?this.next(s,M,key.id,at):{source:s,select:key,say:T('Pull to a part to connect.')}}));
  },

  // ---- Handles for size and angle ----
  sizer(M,key) {
    const x=key.k==='item'&&M.items.get(key.id),b=x&&M.bounds[key.id];
    if(!b)return null;
    const box={x:b[0],y:b[1],w:b[2],h:b[3]},type=x.type;
    if(x.note){
      const p=M.area[x.note];
      if(type==='image'){
        const o=M.placed.find(q=>q.id===x.id)?.offset??[0,0];
        return {box,keep:true,corners:true,apply:(s,cx,cy,w,h)=>figure.put(s,M,key,q=>figure.set(figure.set(q,'size',list([w,h].map(Math.round))),'offset',list([o[0]+cx-b[0],o[1]+cy-b[1]].map(Math.round))))};
      }
      if(type!=='frame'||M.items.get(x.note)?.type!=='image')return null;
      return {box,apply:(s,cx,cy,w,h)=>figure.put(s,M,key,q=>figure.set(figure.set(q,'size',list([w/p[2]*100,h/p[3]*100].map(percent))),'at',list([(cx-p[0])/p[2]*100+50,(cy-p[1])/p[3]*100+50].map(percent))))};
    }
    if(!figure.free(M,x))return null;
    // A line is held at its two ends. They set the length and the angle.
    if(type==='line')return {box,ends:true,angle:+figure.get(x,'rotate')||0,apply:(s,cx,cy,w,angle)=>figure.put(figure.settle(s,M),M,key,q=>
      figure.place(M,figure.set(figure.set(q,'size',+w.toFixed(1)),'rotate',+angle.toFixed(2)||null),cx,cy))};
    const single=!/\[/.test(figure.get(x,'size')??'[')&&['circle','star','ring','burst','pin'].includes(type),picture=pictureTypes.includes(type);
    return {box,turn:picture?null:(s,a)=>figure.put(figure.settle(s,M),M,key,q=>figure.set(q,'rotate',a||null)),angle:picture?0:+figure.get(x,'rotate')||0,
      corners:type==='image'||type==='text'||single,keep:['image','zoom','text'].includes(type)||single,
      apply:(s,cx,cy,w,h,grip)=>{
        s=figure.settle(s,M);
        if(type==='text')return figure.put(s,M,key,q=>figure.place(M,figure.set(figure.set(q,'size',null),'font',Math.max(8,Math.round((+figure.get(x,'font')||18)*w/b[2]))),cx,cy,w));
        let out=figure.put(s,M,key,q=>figure.place(M,figure.set(q,'size',single?Math.round(w):figure.measure(M,q,w,h)),cx,cy));
        if(type==='image')return out;
        if(type==='focus')return figure.match(out,M,key.id);
        if(type!=='zoom')return out;
        // Pulling one side of the enlargement shows more of the photograph.
        const region=figure.get(x,'from'),r=M.bounds[region];
        if(r&&!(grip[0]&&grip[1])){
          const k=grip[0]?b[3]/r[3]:b[2]/r[2];
          out=figure.put(out,M,{k:'item',id:region},q=>figure.set(q,'size',figure.measure(M,q,grip[0]?w/k:r[2],grip[0]?r[3]:h/k)));
        }
        const {caption}=figure.detail(M,key.id),c=caption&&M.items.get(caption),o=c&&M.bounds[caption];
        if(c?.note===x.id&&figure.get(c,'offset')){
          const at=numbers(figure.get(c,'offset'));
          if(Math.abs(at[1])>=b[3]/2)out=figure.put(out,M,{k:'item',id:caption},q=>figure.set(q,'offset',list([at[0],at[1]+Math.sign(at[1])*(h-b[3])/2].map(Math.round))));
        }else if(o){
          const below=o[1]>b[1]?1:-1;
          out=figure.put(out,M,{k:'item',id:caption},q=>figure.place(M,q,o[0]+cx-b[0],o[1]+cy-b[1]+below*(h-b[3])/2));
        }
        return out;
      }};
  },
  movable:(hit,M)=>hit.key.k==='item'&&!(hit.note?.type==='frame'&&M.items.get(hit.note.note)?.type!=='image'),
  grab(M,key,hit) {
    if(!this.movable(hit,M))return null;
    const x=M.items.get(key.id),b=M.bounds[key.id],box={x:b[0],y:b[1],w:b[2],h:b[3]};
    if(x.note||figure.free(M,x))return {box,keep:key.id,put:(s,cx,cy)=>figure.move(s,M,key.id,cx,cy)};
    // Inside an automatic layout, a drag changes the order.
    return {box,keep:key.id,loose:true,put:(s,cx,cy)=>{
      const peers=M.order.filter(id=>id!==key.id&&M.items.get(id).parent===x.parent&&M.bounds[id]);
      const over=peers.find(id=>near(M.bounds[id],[cx,cy,2,2]));
      return over?figure.reorder(s,M,key.id,over):null;
    }};
  }
};

// Some kinds of Mermaid diagrams have fixed colors for a white page. On a dark
// page, change the words and lines that would be hard to see, and no others.
const channels=c=>{const m=c?.match(/^rgba?\(([^)]+)\)/)?.[1].split(/[ ,/]+/).map(Number);return m&&[m[0],m[1],m[2],m[3]??1]};
const brightness=c=>c.slice(0,3).reduce((s,v,i)=>{v/=255;return s+[.2126,.7152,.0722][i]*(v<=.04?v/12.92:((v+.055)/1.055)**2.4)},0);
const contrast=(a,b)=>(Math.max(a,b)+.05)/(Math.min(a,b)+.05);
function backgroundOf(el) {
  for(;el;el=el.parentElement){const c=channels(getComputedStyle(el).backgroundColor);if(c?.[3]>.5)return c}
  return [27,32,40,1];
}
function readable(svg) {
  const look=e=>getComputedStyle(e),page=backgroundOf(svg),ground=brightness(page),shapes=[],todo=[];
  const own=e=>e.closest('defs,marker,clipPath,.orbfin-annotations');
  const fade=e=>{let o=1;for(;e&&e!==svg;e=e.parentNode)o*=+look(e).opacity;return o};
  // A white sheet behind the whole drawing would shine.
  const wide=svg.getBoundingClientRect().width*.5;
  for(const e of svg.querySelectorAll('rect')){
    const c=channels(look(e).fill);
    if(c?.[3]>.5&&!own(e)&&!e.closest('.node')&&brightness(c)>.85&&(e.matches('.packetBlock')||e.getBoundingClientRect().width>wide))e.style.setProperty('fill','color-mix(in srgb,var(--orbfin-paper) 88%,#fff)','important');
  }
  for(const e of svg.querySelectorAll('[style*=mix-blend-mode]'))e.style.mixBlendMode='normal';
  for(const e of svg.querySelectorAll('rect,circle,ellipse,polygon,path,text,foreignObject')){
    if(own(e))continue;
    const box=e.getBoundingClientRect(),words=e.tagName==='text'||e.tagName==='foreignObject';
    if(!words){
      const s=look(e),c=channels(s.fill),a=c?c[3]*s.fillOpacity*fade(e):0;
      if(a>.02&&box.width>8&&box.height>8)shapes.push({e,c,a,box});
      continue;
    }
    if(!e.textContent.trim())continue;
    // Mix the fills under the middle of the words.
    const x=box.x+box.width/2,y=box.y+box.height/2;let under=page;
    for(const s of shapes){
      if(x<s.box.left||x>s.box.right||y<s.box.top||y>s.box.bottom)continue;
      const m=s.e.getScreenCTM();
      if(m&&s.e.isPointInFill(new DOMPoint(x,y).matrixTransform(m.inverse())))under=under.map((v,i)=>i<3?v*(1-s.a)+s.c[i]*s.a:1);
    }
    const l=brightness(under),light=contrast(brightness([228,232,244]),l)>contrast(brightness([17,22,42]),l)?'#e4e8f4':'#11162a',name=e.tagName==='text'?'fill':'color';
    for(const n of name==='fill'?[e,...e.querySelectorAll('tspan')]:e.querySelectorAll('*')){const c=channels(look(n)[name]);if(c&&contrast(brightness(c),l)<4)todo.push([n,name,light])}
  }
  for(const e of svg.querySelectorAll('path,line,polyline,rect,circle')){
    if(own(e))continue;
    const s=look(e),c=channels(s.stroke),f=channels(s.fill);
    if(c?.[3]>.1&&(e.tagName==='line'||!f||f[3]*s.fillOpacity<.1)&&contrast(brightness(c),ground)<2)todo.push([e,'stroke','#a9b3cc']);
  }
  for(const [e,name,color] of todo)e.style.setProperty(name,color,'important');
}

// A menu that opens to the side, for the mouse and for the keyboard.
const menu={
  levels:[],shade:null,
  // items: {label, icon, art, swatch, on, key, disabled, remove, items, run, preview} or {divider}.
  open(doc,items,x,y,{back,dark:night}={}) {
    this.close();
    Object.assign(this,{doc,back,night});
    const s=this.shade=doc.createElement('div');
    s.className='orbfin-menu-shade';
    s.onpointerdown=e=>{e.preventDefault();e.stopPropagation()};
    s.onclick=()=>this.close(true);
    s.oncontextmenu=e=>{e.preventDefault();this.close(true)};
    doc.body.append(s);
    this.show(items,x,y,0);
    this.levels[0].querySelector('button:not(:disabled)')?.focus({preventScroll:true});
  },
  close(focus=false) {
    clearTimeout(this.timer);
    for(const m of this.levels)m.remove();
    this.levels=[];this.shade?.remove();this.shade=null;this.peek(null);
    if(focus)this.back?.();
  },
  panel(items) {
    const {doc}=this,m=doc.createElement('div');
    m.className='orbfin-menu orbfin-ui';m.setAttribute('role','menu');m.toggleAttribute('data-dark',!!this.night);
    for(const it of items){
      if(it.divider){m.append(doc.createElement('hr'));continue}
      const b=doc.createElement('button');
      b.type='button';b.setAttribute('role','menuitem');b.disabled=!!it.disabled;b.item=it;
      if(it.remove)b.className='orbfin-remove';
      b.innerHTML=face(it)+'<span>'+escapeText(it.label)+'</span>'+(it.on?'<small>'+escapeText(T('Selected'))+'</small>':it.key?'<small>'+escapeText(it.key)+'</small>':'')+(it.items?'<span class="orbfin-more">›</span>':'');
      if(it.items){b.setAttribute('aria-haspopup','true');b.setAttribute('aria-expanded','false')}
      b.onclick=()=>{if(it.items)return this.expand(b,m);this.close(true);it.run?.()};
      b.onpointerenter=()=>{
        clearTimeout(this.timer);
        if(!it.disabled)b.focus({preventScroll:true});
        this.timer=setTimeout(()=>{if(b.isConnected)it.items?this.expand(b,m):this.cut(this.levels.indexOf(m)+1)},110);
      };
      b.onfocus=()=>this.peek(it.preview?b:null);
      m.append(b);
    }
    m.oncontextmenu=e=>e.preventDefault();
    m.onkeydown=e=>{
      const all=[...m.querySelectorAll('button:not(:disabled)')],i=all.indexOf(doc.activeElement),n=this.levels.indexOf(m),step={ArrowDown:1,ArrowUp:-1}[e.key];
      if(step)all[(i+step+all.length)%all.length].focus();
      else if(e.key==='ArrowRight'&&all[i]?.item.items){this.expand(all[i],m);this.levels[n+1].querySelector('button:not(:disabled)')?.focus()}
      else if(e.key==='ArrowLeft'&&n>0){this.cut(n);this.levels[n-1].querySelector('[data-open]')?.focus()}
      else if(e.key==='Escape')this.close(true);
      else if(e.key!=='Tab')return;
      e.preventDefault();e.stopPropagation();
    };
    return m;
  },
  cut(n) {
    while(this.levels.length>n)this.levels.pop().remove();
    for(const b of this.levels[n-1]?.querySelectorAll('[aria-expanded=true]')??[])b.setAttribute('aria-expanded','false');
  },
  expand(b,m) {
    if(b.getAttribute('aria-expanded')==='true')return;
    const n=this.levels.indexOf(m);
    this.cut(n+1);
    for(const x of m.querySelectorAll('[data-open]'))x.removeAttribute('data-open');
    b.setAttribute('data-open','');b.setAttribute('aria-expanded','true');
    const r=b.getBoundingClientRect(),w=m.getBoundingClientRect();
    this.show(b.item.items,w.right-3,r.top-6,n+1,w.left+3);
  },
  show(items,x,y,n,left) {
    const m=this.panel(items),{innerWidth:W,innerHeight:H}=this.doc.defaultView;
    this.doc.body.append(m);
    const r=m.getBoundingClientRect();
    if(x+r.width>W-8)x=left!==undefined&&left-r.width>8?left-r.width:W-r.width-8;
    m.style.left=Math.max(8,x)+'px';m.style.top=Math.max(8,Math.min(y,H-r.height-8))+'px';
    this.levels[n]=m;
  },
  // A picture of what an item inserts, next to the menu.
  peek(b) {
    this.card?.remove();this.card=null;
    if(!b)return;
    const card=this.card=this.doc.createElement('div'),{innerWidth:W,innerHeight:H}=this.doc.defaultView;
    card.className='orbfin-preview orbfin-ui';card.toggleAttribute('data-dark',!!this.night);
    this.doc.body.append(card);
    const list=b.closest('.orbfin-menu'),r=(list??b).getBoundingClientRect();let x=r.right+6;
    // Outside a menu the picture goes above or below, not over the next button.
    if(!list){
      const h=226;
      card.style.left=Math.max(8,Math.min(r.left,this.doc.documentElement.clientWidth-288))+'px';card.style.top=(r.bottom+6+h>H&&r.top-6-h>0?r.top-6-h:r.bottom+6)+'px';
      return void Promise.resolve(b.item.preview(card)).catch(()=>{if(this.card===card)this.peek(null)});
    }
    if(x+280>W-8)x=Math.min(...this.levels.map(m=>m.getBoundingClientRect().left))-286;
    if(x<4){card.remove();this.card=null;return}
    card.style.left=x+'px';card.style.top=Math.max(8,Math.min(b.getBoundingClientRect().top-20,H-230))+'px';
    Promise.resolve(b.item.preview(card)).catch(()=>{if(this.card===card)this.peek(null)});
  }
};
const face=it=>it.swatch?'<i class="orbfin-swatch" style="background:'+it.swatch+'"></i>':it.art?'<svg class="orbfin-glyph" viewBox="0 0 24 24" aria-hidden="true">'+it.art+'</svg>':it.icon?glyph(it.icon):'';
// Is the page behind an element dark?
function isDark(el) {
  const doc=el.ownerDocument,view=doc.defaultView;
  for(let e=el;e;e=e.parentElement){
    const m=view.getComputedStyle(e).backgroundColor.match(/^rgba?\(([^)]+)\)/),v=m?.[1].split(/[ ,/]+/).map(Number);
    if(v&&(v[3]??1)>.5)return v[0]*.299+v[1]*.587+v[2]*.114<110;
  }
  const scheme=view.getComputedStyle(doc.documentElement).colorScheme;
  return /dark/.test(scheme)&&(!/light/.test(scheme)||view.matchMedia('(prefers-color-scheme: dark)').matches);
}

// One figure on the page: drawing, selection and direct manipulation. Every
// action becomes a new source. One that cannot be drawn is never applied.
const directions={e:[1,0],w:[-1,0],s:[0,1],n:[0,-1]};
let active=null,serialNumber=0,drawing=Promise.resolve(),blobs=null;
// Mermaid keeps global state while it draws, so take turns.
const inTurn=work=>drawing=drawing.catch(()=>{}).then(work);
// A strict content policy may forbid blob: images. Try once with one pixel.
const blobsWork=()=>blobs??=(async()=>{
  const url=URL.createObjectURL(new Blob([Uint8Array.from(atob('R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw=='),c=>c.charCodeAt(0))],{type:'image/gif'}));
  try{const i=new Image();i.src=url;await i.decode();return true}catch{return false}finally{URL.revokeObjectURL(url)}
})();
const messageOf=e=>String(e?.message??e).split('\n').slice(0,3).join('\n').slice(0,260);
const clampAngle=a=>((Math.round(a)+180)%360+360)%360-180;

class FigureEditor {
  constructor(parent,options) {
    this.options={...options};this.language=options.language??'mermaid';this.source='';this.engine=options.engine??Orbfin;
    if(this.language==='mermaid'&&!options.mermaid)throw new Error('Pass your Mermaid as options.mermaid.');
    this.icons={...basicIcons,...options.icons};this.pictures=new Map();this.assets={};
    this.selection=null;this.hits=[];this.extras=[];this.past=[];this.future=[];this.queue=Promise.resolve();this.ticket=0;
    const doc=this.doc=parent.ownerDocument,el=this.element=doc.createElement('div');
    el.className='orbfin-editor orbfin-ui';el.tabIndex=0;el.setAttribute('role','group');
    el.innerHTML='<div class="orbfin-bar"></div><div class="orbfin-stage"></div><p class="orbfin-trouble" hidden></p>';
    [this.bar,this.stage,this.trouble]=el.children;
    parent.append(el);
    this.stops=[];this.listen();this.shade();
    this.ready=this.load(options.source??'');
  }
  on(target,type,run,more){target.addEventListener(type,run,more);this.stops.push(()=>target.removeEventListener(type,run,more))}
  get adapter(){return this.language==='orbfin'?figureAdapter:mermaidAdapter(this.kind)}

  // ---- Pictures ----
  async collect(source) {
    const all=this.options.assets??{};
    await Promise.all(assetNames(source,this.language,this.engine).map(async name=>{
      if(this.pictures.has(name)&&this.pictures.get(name).from===(has(all,name)?all[name]:undefined))return;
      let a=has(all,name)?all[name]:null;
      const from=a??undefined;
      if(!a&&this.pictures.get(name)?.added)return;
      if(!a)try{a=await this.options.resolve?.(name)}catch{}
      if(a)await this.keep(name,a,from);
    }));
  }
  async keep(name,a,from,added=false) {
    let url=a.url;
    if(/^data:/.test(url)&&await blobsWork()){
      const [head,data]=url.split(',');
      url=URL.createObjectURL(new Blob([Uint8Array.from(atob(data),c=>c.charCodeAt(0))],{type:head.match(/:(.*?);/)[1]}));
      this.stops.push(()=>URL.revokeObjectURL(url));
    }
    this.pictures.set(name,{from,url,data:/^data:/.test(a.url)?a.url:null,w:a.w,h:a.h,added,mark:'data:image/png;base64,'+btoa('orbfin-asset-'+String(this.pictures.size).padStart(5,'0'))});
    // The engine only sees a short stand-in, so a redraw stays quick.
    this.assets[name]=this.language==='orbfin'?{...this.pictures.get(name),url:this.pictures.get(name).mark}:{url,w:a.w,h:a.h};
  }
  async importImage(file) {
    try{
      let asset=await imageAsset(file);
      if(this.options.saveImage){
        asset=await lighter(asset);
        const saved=await this.options.saveImage(file,asset);
        if(!saved)return null;
        const name=typeof saved==='string'?saved:saved.name;
        asset=saved.asset??asset;await this.keep(name,asset,undefined,true);return [name,asset];
      }
      const limit=this.options.imageLimit??1600,k=Math.min(1,limit/Math.max(asset.w,asset.h));
      if(k<1){
        const img=new Image(),c=this.doc.createElement('canvas');img.src=asset.url;await img.decode();
        c.width=Math.round(asset.w*k);c.height=Math.round(asset.h*k);
        const g=c.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,c.width,c.height);g.drawImage(img,0,0,c.width,c.height);
        asset={url:c.toDataURL('image/jpeg',.88),w:c.width,h:c.height};
      }
      let i=1;while(has(this.assets,'image'+i)||has(this.options.assets??{},'image'+i))i++;
      await this.keep('image'+i,asset,undefined,true);this.options.onAsset?.('image'+i,asset);
      return ['image'+i,asset];
    }catch(e){this.say(T('This picture could not be read. Use PNG, JPEG or WebP.'),true);return null}
  }
  // A pasted picture goes to the selected part, or into the figure.
  async pasteImage(file) {
    if(this.options.readOnly)return;
    const empty=!this.bodyOf(this.source).trim(),orbfin=this.language==='orbfin';
    if(!empty&&(this.failed||!this.model))return this.say(T('The picture cannot go into this figure now.'),true);
    const target=!orbfin&&this.hit()?.target,below=!empty&&!orbfin&&!target;
    if(below&&!this.options.onInsert)return this.say(T('Select a part of the diagram first, then paste the picture.'),true);
    const got=await this.importImage(file);
    if(!got)return;
    const whole={language:'orbfin',source:pictureFigure(...got)};
    if(below)return this.options.onInsert(whole);
    if(empty)return this.fill(whole);
    return this.act(s=>orbfin?this.adapter.placeImage(s,this.model,...got,null):this.adapter.addImage(s,target,...got));
  }
  async pickImage() {
    if(this.options.pickImage)return this.options.pickImage();
    return new Promise(done=>{
      const f=this.doc.createElement('input');f.type='file';f.accept='image/png,image/jpeg,image/webp';
      f.onchange=()=>done(f.files[0]??null);f.oncancel=()=>done(null);f.click();
    });
  }

  // ---- Drawing ----
  figureSVG(source) {
    let svg=this.engine.render(source,this.assets);
    for(const p of this.pictures.values())svg=svg.replaceAll(p.mark,p.url);
    // The figure lies on the page of the note, without a sheet of its own.
    return /^\s*slide\b.*\sbackground\s*=/m.test(source)?svg:svg.replace('<g fill="#ffffff"><rect','<g fill="none"><rect');
  }
  async paint(source) {
    await this.collect(source);
    if(this.language==='orbfin')return {svg:this.figureSVG(source)};
    return inTurn(()=>this.options.mermaid.render('orbfin-editor-'+(++serialNumber),source));
  }
  load(source) {
    const ticket=++this.ticket;this.source=source;
    if(!this.bodyOf(source).trim())return Promise.resolve(this.offer());
    return this.paint(source).then(drawn=>{if(ticket===this.ticket&&!this.dead)this.put(source,drawn)},e=>{
      if(ticket!==this.ticket||this.dead)return;
      this.failed=true;this.kind??=this.language==='orbfin'?'orbfin':mermaidKind(source);
      this.select(null);this.report([(this.svg?T('The source cannot be read. Showing the figure before the change.'):T('The source cannot be read.'))+'\n'+messageOf(e)]);
      this.header();this.options.onDraw?.(this);
    });
  }
  // A block without a figure offers every kind instead of an error.
  offer() {
    const {stage,doc}=this,make=(tag,cls,host,text='')=>{const e=doc.createElement(tag);e.className=cls;e.textContent=text;host.append(e);return e};
    this.waiting=this.svg=this.view=this.model=this.drawn=this.kind=null;this.failed=false;this.hits=[];this.owners=new Map();this.lines=null;this.selection=null;
    stage.replaceChildren();stage.style.cursor='';
    const box=make('div','orbfin-offer',stage);
    if(this.options.readOnly)make('p','',box,T('This figure is empty.'));
    else{
      make('h3','',box,T('Choose a kind of figure'));make('p','',box,T('It goes into this block, ready to edit with the mouse. You can also right-click here.'));
      for(const g of this.kinds(f=>this.fill(f))){
        if(g.divider)continue;
        const part=make('section','',box);
        if(g.items)make('h4','',part,g.label);
        const row=make('div','',part);
        for(const it of g.items??[g]){
          const b=this.button(row,it.label,face(it)+'<span>'+escapeText(it.label)+'</span>',()=>{menu.peek(null);it.run()});
          b.item=it;b.removeAttribute('title');
          if(it.preview){b.onpointerenter=()=>{clearTimeout(this.hover);this.hover=setTimeout(()=>{if(b.isConnected){menu.doc=doc;menu.night=this.dark;menu.peek(b)}},350)};b.onpointerleave=()=>{clearTimeout(this.hover);menu.peek(null)}}
        }
      }
    }
    this.report([]);this.element.setAttribute('aria-label',this.title());
    this.header();this.show();this.options.onDraw?.(this);
  }
  // The other language needs a host that can rename the code block.
  kinds(onInsert,any=!!this.options.onReplace){return insertItems({...this.options,document:this.doc,onInsert,only:any?undefined:this.language})}
  fill({language,source}) {
    return this.queue=this.queue.then(async()=>{
      if(this.dead||this.options.readOnly||this.bodyOf(this.source).trim())return;
      if(language!==this.language)return this.options.onReplace({language,source},this);
      const before=this.source;let drawn;
      try{drawn=await this.paint(source)}
      catch(e){return this.say(T('Mermaid or Orbfin could not draw that, so nothing was changed.')+' '+messageOf(e).split('\n')[0])}
      if(this.dead||this.source!==before)return;
      this.ticket++;this.put(source,drawn);
      this.commit(source,before);this.select(null);this.focus();
    }).catch(e=>console.error(e));
  }
  put(source,drawn) {
    // Mermaid's output can only be measured while it is visible.
    if(!this.stage.isConnected||!this.stage.getClientRects().length){this.waiting=[source,drawn];return}
    this.waiting=null;this.source=source;this.drawn=drawn;this.failed=false;
    this.kind=this.language==='orbfin'?'orbfin':mermaidKind(source);
    this.stage.innerHTML=drawn.svg;drawn.bindFunctions?.(this.stage);
    this.svg=this.stage.querySelector('svg');
    if(this.language==='orbfin')this.size();
    else this.view=OrbfinMermaid.apply(this.svg,source,{assets:this.assets,icons:this.icons});
    if(this.view&&this.dark)try{readable(this.svg)}catch(e){console.warn(e)}
    this.read();this.after();
  }
  size() {
    const v=this.svg.viewBox.baseVal;
    this.svg.classList.toggle('orbfin-page',this.svg.querySelector(':scope > g[clip-path]')!==null);
    this.svg.removeAttribute('height');this.svg.setAttribute('width','100%');
    this.svg.style.maxWidth=v.width+'px';this.svg.style.height='auto';
    // The same place in the text as in a preview.
    this.svg.style.margin=alignMargin[this.svg.dataset.align??'left'];
  }
  read() {
    const {source}=this;this.lines=null;
    try{
      this.model=this.language==='orbfin'?figure.parse(source,this.engine,this.assets):this.adapter.parse(source);
      this.hits=this.adapter.hits(this.model,this.language==='orbfin'?this.svg:this.view);
    }catch(e){console.error(e);this.model=null;this.hits=[]}
    // From an element of the drawing to what it stands for.
    const map=this.owners=new Map(),set=(el,h)=>{if(el&&!map.has(el))map.set(el,h)};
    for(const h of this.hits){
      if(h.note&&this.view)set(this.svg.querySelector('[data-orbfin-id="'+h.target+'"]'),h);
      else if(h.el)set(h.el,h);
    }
    for(const h of this.hits)if(h.part&&!(h.key.k==='member')){set(h.part.el,h);h.part.labels.forEach(l=>set(l,h))}
    if(this.language==='orbfin')this.tone();
  }
  after() {
    const problems=this.language==='mermaid'?this.view.problems:[];
    this.report(problems.map(p=>(p.line?T('Line {n}: ',p.line):'')+(p.code==='missing-target'?T('No part {n} in this figure.',p.target):p.code==='missing-asset'?T('A picture is missing.'):p.message)));
    if(this.selection&&!this.hit())this.selection=null;
    this.element.setAttribute('aria-label',this.title());
    this.header();this.show();this.options.onDraw?.(this);
  }
  title(){return !this.model&&!this.failed?T('New figure'):this.language==='orbfin'?T(this.model?.photo?'Annotated picture':'Figure'):titleOf(this.model?.yaml?'yaml':this.kind)}
  report(messages){this.trouble.hidden=!messages.length;this.trouble.textContent=messages.join('\n')}
  // Lines and words without a filled shape behind them follow a dark page.
  tone() {
    if(!this.dark)return;
    const M=this.model,photo=M?.photo&&M.bounds[M.photo],set=(e,a)=>{const c=e.getAttribute(a);if(/^#[0-9a-f]{6}$/i.test(c??''))e.style[a]=lighten(c)};
    for(const g of this.svg.querySelectorAll('[data-node]')){
      const b=M?.bounds[g.getAttribute('data-node')];
      if(!b||M.items.get(g.getAttribute('data-node'))?.note||photo&&Math.abs(b[0]-photo[0])<photo[2]/2&&Math.abs(b[1]-photo[1])<photo[3]/2)continue;
      const body=[...g.children].find(e=>e.tagName==='g'&&e.hasAttribute('stroke')),bare=!body||body.getAttribute('fill')==='none'||!body.children.length;
      if(body)set(body,'stroke');
      if(bare)g.querySelectorAll('text').forEach(t=>set(t,'fill'));
    }
    for(const e of this.svg.querySelectorAll('[data-edge] *')){
      if(e.getAttribute('stroke')==='white')e.style.stroke='var(--orbfin-paper)';
      else if(e.getAttribute('fill')==='white')e.style.fill='var(--orbfin-paper)';
      else if(!photo){set(e,'stroke');set(e,'fill')}
    }
  }
  shade() {
    const now=this.options.theme==='dark'||this.options.theme!=='light'&&isDark(this.element.parentElement??this.element);
    if(now===this.dark)return;
    this.dark=now;this.element.toggleAttribute('data-dark',now);
    if(this.svg&&this.source)this.load(this.source);
  }
  // Tell the editor that the page has changed its colors or its Mermaid theme.
  refresh(){this.dark=undefined;this.shade();return this.load(this.source)}
  setReadOnly(on){this.options.readOnly=on;if(!this.svg&&!this.failed&&!this.bodyOf(this.source).trim())this.offer();this.unaim();this.endRename?.(true);this.header();this.show()}
  setSource(source) {
    if(source===this.source)return Promise.resolve();
    this.endRename?.(false);
    return this.load(source);
  }

  // ---- Changes ----
  bodyOf(source){return this.language==='mermaid'?OrbfinMermaid.strip(source).trim():source}
  act(change) {
    return this.queue=this.queue.then(async()=>{
      if(this.dead||this.failed||this.options.readOnly||!this.model)return;
      const before=this.source;let r;
      try{r=change(before)}catch(e){console.error(e)}
      if(!r)return this.say(T('That cannot be done here.'));
      if(r.source==null)return r.say&&this.say(r.say);
      let source=r.source.replace(/\s+$/,'')+before.match(/\s*$/)[0];
      if(source===before){if(r.select)this.select(r.select);if(r.say)this.say(r.say);return}
      if(this.language==='orbfin')source=figure.room(source,this.model);
      const same=this.language==='mermaid'&&this.bodyOf(source)===this.bodyOf(before);let drawn=this.drawn;
      try{if(same)await this.collect(source);else drawn=await this.paint(source)}
      catch(e){return this.say(this.adapter.ascii&&r.renamed?T('Mermaid may not allow this name in this kind of diagram. Try letters and digits.'):T('Mermaid or Orbfin could not draw that, so nothing was changed.')+' '+messageOf(e).split('\n')[0])}
      if(this.dead||this.source!==before)return;
      this.ticket++;
      const moved=!same&&this.language==='mermaid'&&this.view?.movable&&this.model.notes_.parts.some(q=>q.move)&&this.adapter.spots(this.view);
      if(same){this.source=source;this.view.update(source);this.read()}
      else{
        this.put(source,drawn);
        if(moved&&this.view.scene.nodes.length){
          const pinned=this.adapter.pin(source,this.view,moved,r.renamed);
          if(pinned!==source){source=pinned;this.source=source;this.view.update(source);this.read()}
        }
      }
      let next=r.select??null,{edit}=r;
      if(r.find){
        const old=before.split('\n'),fresh=this.hits.filter(h=>h.key.text===r.find);
        next=(fresh.find(h=>source.split('\n')[h.line]!==old[h.line])??fresh.at(-1))?.key??null;edit=!!next;
        // Some kinds show only the name of a new part.

        next??=this.hits.find(h=>h.target===r.target&&r.target)?.key??null;
      }else if(next?.k==='line'&&!this.hits.some(h=>sameKey(h.key,next)))next=this.hits.find(h=>h.key.text===next.text)?.key??null;
      this.selection=next;active=this;
      this.commit(source,before);this.after();
      if(r.say)this.say(r.say);
      if(this.doc.activeElement===this.doc.body)this.focus();
      if(edit&&this.hit())this.rename();
    }).catch(e=>console.error(e));
  }
  commit(source,before) {
    this.past.push(before);this.future.length=0;
    if(this.past.length>200)this.past.shift();
    this.options.onChange?.(source,this);
  }
  step(from,to) {
    if(!from.length)return Promise.resolve();
    to.push(this.source);
    const source=from.pop();
    return this.load(source).then(()=>this.options.onChange?.(source,this));
  }
  undo(){return this.options.onUndo?Promise.resolve(this.options.onUndo()):this.queue=this.queue.then(()=>this.step(this.past,this.future))}
  redo(){return this.options.onRedo?Promise.resolve(this.options.onRedo()):this.queue=this.queue.then(()=>this.step(this.future,this.past))}
  // problem: something that the person asked for did not happen.
  say(text,problem=false){(this.options.onMessage??(t=>toast(this.doc,t)))(text,problem)}
  // Run a menu item, whatever form it has.
  async run(item,at) {
    if(item.rename)return this.rename();
    if(item.go)return item.go(this);
    if(item.pick){
      const file=await this.pickImage(),got=file&&await this.importImage(file);
      return got&&this.act(s=>item.pick(...got)(s,at));
    }
    return this.act(s=>item.run(s,at));
  }
  menuItems(items,at) {
    return items.map(t=>t.divider?t:{...t,...(t.items?{items:this.menuItems(t.items,at)}:{run:()=>this.run(t,at)})});
  }

  // ---- Selection ----
  hit(key=this.selection){return key?this.hits.find(h=>sameKey(h.key,key)):undefined}
  select(key) {
    if(active&&active!==this){const other=active;active=null;other.unaim();other.selection=null;other.endRename?.(true);other.show()}
    if(!sameKey(key,this.selection))this.endRename?.(true);
    active=this;this.selection=key??null;this.show();
    this.options.onSelect?.(this.hit()??null,this);
  }
  // Select by the name used in annotations, such as judge or a->b.
  selectTarget(target){const h=this.hits.find(h=>h.target===target);if(h)this.select(h.key);return !!h}
  // Resolves when every change so far has been drawn.
  idle(){return this.ready.then(()=>this.queue).then(()=>{})}
  blur(){if(active===this){this.unaim();this.endRename?.(true);this.selection=null;active=null;this.show();this.options.onSelect?.(null,this)}}
  focus(){this.element.focus({preventScroll:true})}
  scale(){return this.svg.getScreenCTM()}
  local(e){const p=new DOMPoint(e.clientX,e.clientY).matrixTransform(this.scale().inverse());return [p.x,p.y]}
  // Points along every connector, to select it from a small distance.
  wires() {
    return this.lines??=this.hits.filter(h=>h.path||h.part?.type==='edge').map(h=>{
      const path=h.path??h.part.path,m=this.scale().inverse().multiply(path.getScreenCTM()),n=path.getTotalLength(),points=[];
      for(let l=0;l<=n;l+=5){const p=path.getPointAtLength(l).matrixTransform(m);points.push([p.x,p.y])}
      return {h,points};
    });
  }
  at(e,test=()=>true) {
    if(!this.svg)return null;
    let low=null;
    const under=h=>h.back||h.part?.type==='group'&&!h.el;
    for(const el of this.doc.elementsFromPoint(e.clientX,e.clientY)){
      if(el===this.svg||!this.svg.contains(el))continue;
      for(let q=el;q&&q!==this.svg;q=q.parentNode){
        const h=this.owners.get(q);
        if(!h||!test(h))continue;
        if(under(h))low??=h;else return h;
        break;
      }
    }
    const [x,y]=this.local(e),reach=9/this.scale().a;let best=null;
    for(const {h,points} of this.wires())if(test(h))for(const p of points){const d=Math.hypot(p[0]-x,p[1]-y);if(d<reach&&(!best||d<best.d))best={d,h}}
    return best?.h??low;
  }
  // The box of a hit in the units of the drawing.
  boxOf(h) {
    if(h.box)return {x:h.box[0],y:h.box[1],w:h.box[2],h:h.box[3]};
    if(h.note)return this.view.boxes.get(h.target);
    if(h.part&&h.part.type!=='edge'&&(!h.el||h.key.k==='line'&&h.node))return h.part.now??this.view.boxOf(h.part);
    const els=h.part?.type==='edge'?[h.part.path,...h.part.labels]:h.path?[h.path,h.caption]:[h.el],m=this.scale(),r=els.filter(Boolean).map(e=>e.getBoundingClientRect());
    const l=Math.min(...r.map(q=>q.left)),t=Math.min(...r.map(q=>q.top)),w=Math.max(...r.map(q=>q.right))-l,d=Math.max(...r.map(q=>q.bottom))-t;
    return {x:(l+w/2-m.e)/m.a,y:(t+d/2-m.f)/m.d,w:w/m.a,h:d/m.d};
  }
  px(b){const m=this.scale(),o=this.element.getBoundingClientRect(),k=[this.element.clientLeft,this.element.clientTop];return {x:m.e+b.x*m.a-o.left-k[0],y:m.f+b.y*m.d-o.top-k[1],w:b.w*m.a,h:b.h*m.d}}
  along(h,t) {
    const p=h.path??h.part?.path;
    if(!p)return null;
    const q=p.getPointAtLength(p.getTotalLength()*t).matrixTransform(p.getScreenCTM()),o=this.element.getBoundingClientRect();
    return [q.x-o.left-this.element.clientLeft,q.y-o.top-this.element.clientTop];
  }
  percentIn(h,[x,y]){const b=this.boxOf(h);return [(x-b.x)/b.w*100+50,(y-b.y)/b.h*100+50]}
  // Ask for a part by pressing it.
  aim(text,done){this.wanted=done;this.element.classList.add('orbfin-aim');this.say(text);this.focus()}
  unaim(){if(this.wanted){this.wanted=null;this.element.classList.remove('orbfin-aim')}}

  // ---- Controls around the figure and the selection ----
  button(host,label,face_,run,cls='') {
    const b=this.doc.createElement('button');
    b.type='button';b.className=cls;b.innerHTML=face_;b.title=label;b.setAttribute('aria-label',label);
    if(run)b.onclick=run;
    host.append(b);return b;
  }
  header() {
    const {bar,options}=this;bar.replaceChildren();
    const name=this.doc.createElement('b');name.innerHTML=glyph(this.language==='orbfin'||!this.kind?this.model?.photo?'photo':'shapes':this.model?.yaml?'yaml':this.kind)+escapeText(this.title());bar.append(name);
    bar.hidden=!!options.readOnly;
    if(options.readOnly)return;
    if(this.model&&!this.failed)for(const a of this.adapter.adds(this.model,this.source,this)){
      const b=this.button(bar,a.label,(a.plain?'':'+ ')+escapeText(a.label),()=>a.items?this.menuAt(a.items,b):this.run(a),a.plain?'orbfin-plain':'orbfin-add');
    }
    const code=this.button(bar,T('Source'),glyph('code')+escapeText(T('Source')),()=>this.toggleSource());
    code.setAttribute('aria-pressed',String(!!(options.sourceShown?.()??this.code)));
    const files=this.exportItems();
    if(files.length){const b=this.button(bar,T('Save as a picture'),glyph('save'),()=>this.menuAt(files,b))}
    if(options.onRemove)this.button(bar,T('Delete figure'),glyph('delete'),()=>options.onRemove(this));
  }
  menuAt(items,b){const r=b.getBoundingClientRect();menu.open(this.doc,this.menuItems(items),r.left,r.bottom+4,{back:()=>b.isConnected&&b.focus(),dark:this.dark})}
  // Without a place of its own in the host, the source opens below the figure.
  toggleSource() {
    if(this.options.onToggleSource){this.options.onToggleSource(this);return this.header()}
    if(this.code){this.code.remove();this.code=null;return this.header()}
    const t=this.code=this.doc.createElement('textarea');let timer=0;
    t.className='orbfin-source';t.value=this.source;t.spellcheck=false;t.setAttribute('aria-label',T('Source'));t.rows=Math.min(24,this.source.split('\n').length+1);
    t.oninput=()=>{clearTimeout(timer);timer=setTimeout(()=>{const old=this.source;if(t.value!==old)this.load(t.value).then(()=>this.commit(t.value,old))},350)};
    this.element.append(t);this.header();t.focus();
  }
  clear(){for(const e of this.extras)e.remove();this.extras=[];this.box=null}
  extra(tag,cls,html=''){const e=this.doc.createElement(tag);e.className=cls;e.innerHTML=html;this.element.append(e);this.extras.push(e);return e}
  show(sub) {
    if(this.code&&this.code!==this.doc.activeElement&&this.code.value!==this.source)this.code.value=this.source;
    this.clear();
    const h=active===this&&!this.failed?this.hit():null,A=this.model&&this.adapter;
    this.element.classList.toggle('orbfin-active',active===this);
    if(!h||this.options.readOnly)return;
    this.box=this.extra('div','orbfin-box');
    const add=(cls,label,html)=>{const b=this.extra('button',cls,html);b.type='button';b.title=label;b.setAttribute('aria-label',label);return b};
    this.pluses=A.handles(this.model,h.key,h).map(d=>{const b=add('orbfin-plus',d.label,d.arrow?'↓':'+');b.place=d;this.pull(b,d);return b});
    this.ends=A.reconnect&&(h.path||h.part?.type==='edge')&&h.key.i!==undefined?['a','b'].map(end=>{const b=add('orbfin-end',T('Pull this end to another part.'),'');this.pullEnd(b,end);b.end=end;return b}):[];
    const Z=this.sizer=A.sizer?.(this.model,h.key,this.view)??null;
    this.sizes=!Z?[]:(Z.ends?[[-1,0],[1,0]]:[[-1,-1],[1,-1],[1,1],[-1,1],...(Z.corners?[]:[[0,-1],[1,0],[0,1],[-1,0]])]).map(([x,y])=>{
      const b=add(Z.ends?'orbfin-size orbfin-tip-end':'orbfin-size',T(Z.ends?'Pull to move this end. Shift turns in steps of 15°.':'Pull to change the size.'),''),angle=((Math.atan2(y,x)*180/Math.PI+(Z.angle??0))%180+180)%180;
      b.grip=[x,y];b.style.cursor=Z.ends?'crosshair':['ew-resize','nwse-resize','ns-resize','nesw-resize'][Math.round(angle/45)%4];this.stretch(b);return b;
    });
    this.turn=Z?.turn?add('orbfin-turn',T('Pull to rotate. Shift turns in steps of 15°.'),glyph('rotate')):null;
    if(this.turn)this.spin(this.turn);
    const tools=sub?sub.items:A.tools(this.model,h.key,this.source,this),tb=this.tools=this.extra('div','orbfin-tools');
    tb.setAttribute('role','toolbar');
    if(sub)this.button(tb,T('Back'),'‹',()=>this.show(),'orbfin-square');
    for(const t of tools){
      if(t.divider||t.menu)continue;
      const square=t.swatch||t.art,b=this.button(tb,t.label,face(t)+(square?'':escapeText(t.label)),()=>t.items?this.show(t):this.run(t),square?'orbfin-square':t.remove?'orbfin-remove':'');
      b.disabled=!!t.disabled;
      if(t.on!==undefined)b.setAttribute('aria-pressed',String(!!t.on));
    }
    tb.hidden=!tools.length;
    this.place();
  }
  place() {
    const h=active===this&&this.hit();
    if(!h||!this.box?.isConnected)return;
    const set=(e,x,y)=>{e.style.left=x+'px';e.style.top=y+'px'},Z=this.sizer,b=this.px(Z?.box??this.boxOf(h)),angle=Z?.angle??h.turn??0,edge=!!(h.path||h.part?.type==='edge');
    const c=Math.cos(angle*Math.PI/180),s=Math.sin(angle*Math.PI/180),at=(x,y)=>[b.x+x*c-y*s,b.y+x*s+y*c],pad=4;
    Object.assign(this.box.style,{left:b.x-b.w/2-pad+'px',top:b.y-b.h/2-pad+'px',width:b.w+2*pad+'px',height:b.h+2*pad+'px',transform:angle?'rotate('+angle+'deg)':''});
    for(const q of this.pluses){
      const side=directions[q.place.at],m=side?null:this.along(h,.5),p=side?at(side[0]*(b.w/2+24),side[1]*(b.h/2+24)):[m[0],m[1]+(q.place.at==='below'?22:0)];set(q,...p);
    }
    for(const q of this.ends)set(q,...this.along(h,q.end==='a'?0:1));
    for(const q of this.sizes)set(q,...at(q.grip[0]*(b.w/2+pad),q.grip[1]*(b.h/2+pad)));
    if(this.turn)set(this.turn,...at(b.w/2+24,-b.h/2-24));
    // The toolbar goes above the selection, or below when there is no room.
    const reach=(Math.abs(b.w*s)+Math.abs(b.h*c))/2,o=this.element.getBoundingClientRect(),w=this.tools.offsetWidth,H=this.tools.offsetHeight;
    const wide=this.pluses.some(q=>directions[q.place.at])||this.turn,below=this.pluses.length||wide,top=this.visibleTop();
    let y=b.y-reach-H-(wide?46:14);
    if(o.top+y<top)y=b.y+reach+(below?46:16);
    if(o.top+y+H>this.doc.defaultView.innerHeight-4)y=Math.max(top-o.top+4,b.y-reach+6);
    set(this.tools,Math.max(4,Math.min(o.width-w-6,b.x-w/2)),y);
    if(this.input){
      const l=h.el??h.caption??h.part?.labels[0],r=l&&h.key.k!=='part'&&this.language==='mermaid'?l.getBoundingClientRect():null,m=edge&&!r?this.along(h,.5):null;
      const q=r?.width?{x:r.left+r.width/2-o.left,y:r.top+r.height/2-o.top,w:r.width}:m?{x:m[0],y:m[1],w:120}:b,W=Math.min(o.width-12,Math.max(180,q.w+44));
      this.input.style.width=W+'px';set(this.input,Math.max(6,Math.min(o.width-W-6,q.x-W/2)),q.y-this.input.offsetHeight/2);
    }
  }
  visibleTop() {
    for(let e=this.element.parentElement;e;e=e.parentElement){const o=this.doc.defaultView.getComputedStyle(e).overflowY;if(/auto|scroll|hidden/.test(o)&&e!==this.doc.body&&e!==this.doc.documentElement)return Math.max(0,e.getBoundingClientRect().top)}
    return 0;
  }
  // Type over the figure. An input method may use Enter while it composes.
  rename() {
    const key=this.selection;
    if(!this.hit()||!this.adapter.tools(this.model,key,this.source,this).some(t=>t.rename))return;
    this.endRename?.(true);this.show();
    const old=this.adapter.name(this.model,key)??'',t=this.input=this.extra('textarea','orbfin-rename');let done=false;
    t.rows=old.split('\n').length;t.value=old;t.setAttribute('aria-label',T('Text'));this.tools.hidden=true;this.place();
    t.focus({preventScroll:true});t.select();
    const end=this.endRename=keep=>{
      if(done)return;
      done=true;this.endRename=null;this.input=null;
      const text=t.value;t.remove();
      if(keep&&text!==old)this.act(s=>({renamed:{},select:key,...this.adapter.rename(s,key,text,this.model)}));
      else if(active===this)this.show();
    };
    t.onblur=()=>end(true);
    t.oninput=()=>{t.rows=t.value.split('\n').length;this.place()};
    t.onkeydown=e=>{
      e.stopPropagation();
      if(e.isComposing||e.keyCode===229)return;
      if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();end(true);this.focus()}
      if(e.key==='Escape'){e.preventDefault();end(false);this.focus()}
    };
  }

  // ---- Dragging ----
  // next(dx, dy, event) returns the source for a pointer position. Until the
  // release, only the drawing changes.
  drag(e,next,{done,start}={}) {
    const x0=e.clientX,y0=e.clientY,base=this.source,m=this.scale(),win=this.doc.defaultView;let on=false,source=base,frame=0,last=e;
    const page=this.svg.getAttribute('viewBox'),limit=this.svg.style.maxWidth;
    const step=()=>{
      frame=0;
      if(!on)return;
      this.guide([]);
      const r=next((last.clientX-x0)/m.a,(last.clientY-y0)/m.d,last);
      if(r!=null){source=r;this.live(r,page,limit)}
    };
    const move=v=>{
      if(v.pointerId!==e.pointerId)return;
      if(!on){
        if(Math.hypot(v.clientX-x0,v.clientY-y0)<5)return;
        on=true;start?.();
        // Not before: a captured press would take its click and double click along.
        try{this.element.setPointerCapture(e.pointerId)}catch{}
        if(this.tools)this.tools.hidden=true;this.element.classList.add('orbfin-dragging');
      }
      last=v;frame||=win.requestAnimationFrame(step);
    };
    const finish=(cancel=false)=>{
      win.removeEventListener('pointermove',move);win.removeEventListener('pointerup',up);win.removeEventListener('pointercancel',up);win.removeEventListener('keydown',escape,true);
      try{this.element.releasePointerCapture(e.pointerId)}catch{}
      if(!on)return;
      if(frame){win.cancelAnimationFrame(frame);if(!cancel)step()}
      on=false;this.guide([]);this.tip();this.element.classList.remove('orbfin-dragging');this.dragged=Date.now();
      const key=this.selection;
      // Back to the state before the drag. act() then applies the result once.
      this.source=base;
      if(this.view){this.view.update(base);this.read()}else this.put(base,this.drawn);
      this.show();
      if(!cancel&&source!==base)this.act(()=>({source,select:key,say:done?.()}));
    };
    const up=v=>{if(v.pointerId===e.pointerId)finish(v.type==='pointercancel')};
    const escape=v=>{if(v.key==='Escape'&&on){v.preventDefault();v.stopPropagation();finish(true)}};
    win.addEventListener('pointermove',move);win.addEventListener('pointerup',up);win.addEventListener('pointercancel',up);win.addEventListener('keydown',escape,true);
  }
  live(source,page,limit) {
    try{
      if(this.view)this.view.update(source);
      else{this.stage.innerHTML=this.figureSVG(source);this.svg=this.stage.querySelector('svg');this.size();
        // Show what leaves the page. It grows after the release.
        this.svg.querySelector(':scope > g[clip-path]')?.removeAttribute('clip-path');
      }
      // Hold the page still under the pointer.
      this.svg.setAttribute('viewBox',page);this.svg.style.maxWidth=limit;
      this.source=source;this.read();
      this.sizer=this.sizer&&this.adapter.sizer(this.model,this.selection,this.view);
      this.place();
    }catch(e){console.warn(e)}
  }
  // Line up with the centers of other parts. Alt turns this off.
  snap(x,y,boxes,e) {
    if(e.altKey)return [x,y];
    const reach=6/this.scale().a,found=[];
    for(const k of ['x','y']){
      let best=null,d=reach;
      for(const b of boxes){const q=Math.abs(b[k]-(k==='x'?x:y));if(q<d){d=q;best=b}}
      if(best){if(k==='x')x=best.x;else y=best.y;found.push([k,best])}
    }
    this.guide(found.map(([k,b])=>k==='x'?[x,Math.min(y,b.y)-40,x,Math.max(y,b.y)+40]:[Math.min(x,b.x)-40,y,Math.max(x,b.x)+40,y]));
    return [x,y];
  }
  guide(list) {
    for(const e of this.guides??[])e.remove();
    this.guides=list.map(([x,y,X,Y])=>{
      const e=this.doc.createElement('div'),a=this.px({x,y,w:X-x,h:Y-y});e.className='orbfin-guide';
      Object.assign(e.style,{left:a.x+'px',top:a.y+'px',width:Math.max(1,a.w)+'px',height:Math.max(1,a.h)+'px'});
      this.element.append(e);return e;
    });
  }
  tip(text,e) {
    this.tipBox?.remove();this.tipBox=null;
    if(!text)return;
    const o=this.element.getBoundingClientRect(),t=this.tipBox=this.doc.createElement('div');
    t.className='orbfin-tip';t.textContent=text;t.style.left=e.clientX-o.left+16+'px';t.style.top=e.clientY-o.top+16+'px';this.element.append(t);
  }
  // The corner or side opposite to the one held stays where it is.
  stretch(b) {
    b.onpointerdown=e=>{
      if(e.button)return;
      e.preventDefault();e.stopPropagation();
      const Z=this.sizer,{x,y,w,h}=Z.box,[u,v]=b.grip,a=(Z.angle??0)*Math.PI/180,c=Math.cos(a),s=Math.sin(a),base=this.source;
      if(Z.ends)return this.drag(e,(dx,dy,ev)=>{
        // The other end stays. Near an upright, level or diagonal line, snap.
        const ox=x-u*w/2*c,oy=y-u*w/2*s;let X=x+u*w/2*c+dx-ox,Y=y+u*w/2*s+dy-oy,t=Math.atan2(Y,X)*180/Math.PI;
        const step=ev.shiftKey?15:45,q=Math.round(t/step)*step,L=Math.max(8,Math.hypot(X,Y));
        if(ev.shiftKey||!ev.altKey&&Math.abs(t-q)<3)t=q;
        X=L*Math.cos(t*Math.PI/180);Y=L*Math.sin(t*Math.PI/180);
        const turn=((t+(u<0?180:0)+180)%360+360)%360-180;
        this.tip(Math.round(L)+' / '+Math.round(turn)+'°',ev);
        return Z.apply(base,ox+X/2,oy+Y/2,L,turn);
      });
      this.drag(e,(dx,dy,ev)=>{
        const px=dx*c+dy*s,py=-dx*s+dy*c;let W=Math.max(12,w+u*px),H=Math.max(12,h+v*py);
        if(u&&v&&(Z.keep||ev.shiftKey)){const k=Math.max(12/Math.min(w,h),((w+u*px)*w+(h+v*py)*h)/(w*w+h*h));W=w*k;H=h*k}
        const ox=u*(W-w)/2,oy=v*(H-h)/2;
        this.tip(Math.round(W)+' × '+Math.round(H),ev);
        return Z.apply(base,x+ox*c-oy*s,y+ox*s+oy*c,W,H,b.grip);
      });
    };
  }
  spin(b) {
    b.onclick=()=>{if(Date.now()-(this.dragged??0)>250)this.show(this.adapter.tools(this.model,this.selection,this.source,this).find(t=>t.icon==='rotate'))};
    b.onpointerdown=e=>{
      if(e.button)return;
      e.preventDefault();e.stopPropagation();
      const Z=this.sizer,m=this.scale(),x=m.e+Z.box.x*m.a,y=m.f+Z.box.y*m.d,from=Math.atan2(e.clientY-y,e.clientX-x),base=this.source;
      this.drag(e,(dx,dy,ev)=>{
        let a=Z.angle+(Math.atan2(ev.clientY-y,ev.clientX-x)-from)*180/Math.PI;
        const step=ev.shiftKey?15:45,q=Math.round(a/step)*step;
        if(ev.shiftKey||!ev.altKey&&Math.abs(a-q)<3)a=q;
        a=clampAngle(a);this.tip(a+'°',ev);
        return Z.turn(base,a);
      });
    };
  }
  // A wire from a button to the part under the pointer.
  wire(b,e,test,done,click) {
    if(e.button)return;
    e.preventDefault();e.stopPropagation();b.setPointerCapture(e.pointerId);
    let wire=null,over=null;
    b.onpointermove=v=>{
      if(!wire){
        if(Math.hypot(v.clientX-e.clientX,v.clientY-e.clientY)<8)return;
        wire=this.extra('div','orbfin-wire','<svg><line/><rect rx="6"/></svg>');this.tools.hidden=true;
      }
      const o=this.element.getBoundingClientRect(),r=b.getBoundingClientRect(),[line,rect]=wire.firstChild.children,set=(el,a)=>{for(const k in a)el.setAttribute(k,a[k])};
      over=this.at(v,test);
      if(over?.key.k==='member')over=this.hits.find(h=>h.key.k==='class'&&h.key.id===over.key.id)??over;
      set(line,{x1:r.x+r.width/2-o.left,y1:r.y+r.height/2-o.top,x2:v.clientX-o.left,y2:v.clientY-o.top});
      const q=over&&this.px(over.part&&over.part.type!=='edge'?over.part.now??this.boxOf(over):this.boxOf(over));
      set(rect,q?{x:q.x-q.w/2-5,y:q.y-q.h/2-5,width:q.w+10,height:q.h+10}:{width:0,height:0});
    };
    b.onpointerup=b.onpointercancel=v=>{
      b.onpointermove=b.onpointerup=b.onpointercancel=null;
      if(!wire)return v.type==='pointerup'&&click?.();
      wire.remove();this.tools.hidden=false;this.dragged=Date.now();
      if(v.type==='pointercancel')return;
      over?done(over):this.say(T('Release over the part to connect.'));
    };
  }
  pull(b,d) {
    b.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();e.stopPropagation();this.act(d.run)}};
    if(!d.connect){b.onclick=e=>{if(e.detail)this.act(d.run)};return}
    b.onpointerdown=e=>{
      const from=this.hit(),{key}=from,M=this.model;
      this.wire(b,e,h=>h!==from&&!h.note&&!h.back&&!(h.key.k==='member'&&h.key.id===key.id)&&!(h.part&&h.part===from.part)&&(this.adapter.joins(h.key,h)||h.key.k==='member'),
        to=>this.act(s=>this.adapter.connect(s,key,to.key,from.target,to.target,M)),()=>this.act(d.run));
    };
  }
  pullEnd(b,end) {
    b.onpointerdown=e=>{
      const {key}=this.hit(),M=this.model;
      this.wire(b,e,h=>!h.note&&!h.back&&(this.adapter.joins(h.key,h)||h.key.k==='member'),to=>this.act(s=>this.adapter.reconnect(s,key.i,end,to.key,M)));
    };
  }
  startMove(e,h) {
    const grab=this.adapter.grab(this.model,h.key,h,this.view),base=this.source;
    if(!grab){
      if(this.view&&!this.view.movable&&h.part&&h.part.type!=='edge')this.hintFixed(e);
      return;
    }
    const inner=new Set(grab.inner?.map(p=>p.target)),boxes=this.hits.filter(q=>q!==h&&!q.back&&!q.path&&q.part?.type!=='edge'&&q.target!==grab.keep&&!inner.has(q.part?.target)&&q.part!==h.part).map(q=>this.boxOf(q));
    this.drag(e,(dx,dy,ev)=>{
      const [x,y]=grab.loose?[grab.box.x+dx,grab.box.y+dy]:this.snap(grab.box.x+dx,grab.box.y+dy,boxes,ev);
      return grab.put(base,x,y);
    });
  }
  hintFixed(e) {
    const win=this.doc.defaultView,stop=()=>{win.removeEventListener('pointermove',move);win.removeEventListener('pointerup',stop)};
    const move=v=>{if(Math.hypot(v.clientX-e.clientX,v.clientY-e.clientY)>14){this.say(T('Positions carry meaning in this kind of diagram, so parts stay in place. Annotations and pictures can move.'));stop()}};
    win.addEventListener('pointermove',move);win.addEventListener('pointerup',stop);
  }
  nudge(dx,dy) {
    const h=this.hit(),grab=h&&this.adapter.grab(this.model,h.key,h,this.view);
    if(!grab||grab.loose)return false;
    this.act(s=>({source:grab.put(s,grab.box.x+dx,grab.box.y+dy),select:h.key}));return true;
  }

  // ---- Events ----
  listen() {
    const {element:el,stage,doc}=this,win=doc.defaultView,own=e=>e.target.closest('.orbfin-bar,.orbfin-tools,.orbfin-plus,.orbfin-size,.orbfin-turn,.orbfin-end,.orbfin-rename,.orbfin-source');
    this.on(stage,'pointerdown',e=>{
      if(e.button||this.failed||!this.model||this.wanted||this.options.readOnly)return;
      const h=this.at(e);
      if(!h)return;
      e.preventDefault();this.focus();
      // A photograph below annotations moves only once it is selected.
      const again=active===this&&sameKey(this.selection,h.key);
      if(!again)this.select(h.key);
      if(!h.back||again)this.startMove(e,this.hit(h.key)??h);
    });
    this.on(stage,'click',e=>{
      if(Date.now()-(this.dragged??0)<250||this.failed)return;
      const usable=h=>!!h.target&&!(this.language==='orbfin'&&h.key.k==='edge'&&!h.target),h=this.at(e,this.wanted?usable:undefined);
      if(this.wanted){
        if(!h)return this.say(T('Press a part. Esc cancels.'));
        const done=this.wanted,p=this.local(e);this.unaim();return done(h,p);
      }
      this.select(h?.key??null);
    });
    this.on(stage,'dblclick',e=>{const h=!this.options.readOnly&&this.at(e);if(h){this.select(h.key);this.rename()}});
    let hover=0;
    this.on(stage,'pointermove',e=>{
      if(hover||e.buttons)return;
      hover=win.requestAnimationFrame(()=>{
        hover=0;
        if(this.dead||!this.model||!this.svg?.isConnected)return;
        const h=this.at(e);
        stage.style.cursor=!h?'':this.options.readOnly?'':(h.back?false:this.adapter.movable(h,this.view??this.model))?'move':'pointer';
      });
    });
    this.on(el,'contextmenu',e=>{
      if(e.target.closest('.orbfin-rename,.orbfin-source')||this.options.readOnly)return;
      e.preventDefault();e.stopPropagation();
      this.focus();
      const drawn=this.model&&!this.failed,h=drawn&&(stage.contains(e.target)||e.target===el||own(e))?this.at(e):null,p=drawn?this.local(e):null;
      menu.open(doc,this.menuItems(this.contextItems(h,p),p),e.clientX,e.clientY,{back:()=>this.focus(),dark:this.dark});
    });
    this.on(el,'keydown',e=>this.key(e,own(e)));
    // The figure holds no text, so the page sends the event to the note around
    // it or to the body. The figure takes the pictures while it is selected.
    this.on(doc,'paste',e=>{
      const at=doc.activeElement;
      if(this.options.readOnly||this.options.pastePictures===false||e.defaultPrevented||!(el.contains(at)||at===doc.body&&active===this)||at.closest?.('input,textarea,select,.orbfin-rename,.orbfin-source'))return;
      const file=pictureIn(e.clipboardData?.files);
      if(!file)return;
      e.preventDefault();e.stopImmediatePropagation();this.pasteImage(file);
    },true);
    // A press elsewhere ends the selection.
    this.on(doc,'pointerdown',e=>{if(active===this&&!el.contains(e.target)&&!e.target.closest?.('.orbfin-menu,.orbfin-menu-shade'))this.blur()},true);
    const watch=new win.ResizeObserver(()=>{if(this.waiting)this.put(...this.waiting);else this.place()});
    watch.observe(stage);this.stops.push(()=>watch.disconnect());
    if((this.options.theme??'auto')==='auto'){
      const look=new win.MutationObserver(()=>this.shade()),media=win.matchMedia('(prefers-color-scheme: dark)');
      for(const n of [doc.documentElement,doc.body])look.observe(n,{attributes:true,attributeFilter:['class','style','data-theme']});
      this.stops.push(()=>look.disconnect());this.on(media,'change',()=>this.shade());
    }
  }
  contextItems(h,p) {
    const A=this.adapter,M=this.model;
    if(!h){
      this.select(null);
      const {onInsert}=this.options,go=items=>items.map(i=>i.divider?i:{...i,...(i.items?{items:go(i.items)}:{go:i.run})});
      const adds=M&&!this.failed?A.adds(M,this.source,this).flatMap(a=>a.items&&this.language==='orbfin'&&!M.photo&&!a.whole?a.items:[a]):!this.failed&&!this.svg?go(this.kinds(f=>this.fill(f))):[];
      const more=onInsert&&this.bodyOf(this.source).trim()?[{label:T('Insert another figure below'),icon:'shapes',items:go(this.kinds(f=>onInsert(f,this),true))}]:[];
      return [...adds,...(adds.length?[{divider:true}]:[]),...more,{label:T('Source'),icon:'code',go:()=>this.toggleSource()},{label:T('Copy source'),icon:'copy',go:async()=>{
        try{await navigator.clipboard.writeText('```'+this.language+'\n'+this.source.replace(/\n$/,'')+'\n```');this.say(T('Copied.'))}catch{this.say(T('Could not copy.'))}
      }},...(this.exportItems().length?[{label:T('Save as a picture'),icon:'save',items:this.exportItems()}]:[]),...(this.options.onRemove?[{label:T('Delete figure'),icon:'delete',remove:true,go:()=>this.options.onRemove(this)}]:[])];
    }
    this.select(h.key);
    const tools=A.tools(M,h.key,this.source,this);
    if(this.language==='orbfin'&&h.back)return [...A.noteKinds(M,h.key.id,p),{divider:true},{label:T('Shape'),icon:'shapes',items:A.shapeItems(M)},...tools.slice(1)];
    if(this.view&&h.note?.type==='image')return [...A.noteKinds(h.target,this.percentIn(h,p),this),{divider:true},...tools.slice(1)];
    return tools;
  }
  key(e,inside) {
    if(e.isComposing||e.target.closest?.('.orbfin-source'))return;
    const mod=e.ctrlKey||e.metaKey,k=e.key.toLowerCase(),stop=()=>{e.preventDefault();e.stopPropagation()};
    if(mod&&(k==='z'||k==='y')){stop();k==='y'||e.shiftKey?this.redo():this.undo();return}
    if(!this.model||this.failed||inside&&!/^(Escape|Delete)$/.test(e.key))return;
    const arrow={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key],h=this.hit();
    if(arrow&&!mod){
      stop();
      const shape=this.language==='orbfin'&&h&&!h.back&&h.key.k==='item';
      if(!this.options.readOnly&&h&&(shape?!e.shiftKey:e.shiftKey||h.note)&&this.nudge(arrow[0]*5,arrow[1]*5))return;
      const i=this.hits.indexOf(h),n=this.hits.length;
      if(n)this.select(this.hits[h?(i+arrow[0]+arrow[1]+n)%n:0].key);
    }else if((e.key==='Delete'||e.key==='Backspace')&&!this.options.readOnly){
      const t=h&&this.adapter.tools(this.model,h.key,this.source,this).find(t=>t.remove);
      if(t){stop();this.run(t);this.focus()}
      else if(!h&&e.target===this.element&&this.options.onRemove){stop();this.options.onRemove(this)}
    }else if(e.key==='Enter'&&h&&e.target===this.element&&!this.options.readOnly){stop();this.rename()}
    else if(e.key==='Escape'){
      if(this.wanted){stop();this.unaim()}
      else if(this.selection){stop();this.select(null)}
      else if(this.options.onLeave){stop();this.blur();this.options.onLeave(this)}
    }
  }
  destroy() {
    if(this.dead)return;
    this.endRename?.(false);this.blur();this.dead=true;clearTimeout(this.hover);menu.close();
    for(const stop of this.stops)stop();
    this.element.remove();
  }
}
// White added until a color reads well on a dark page.
function lighten(hex) {
  const v=[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16));
  for(let k=0;k<.9;k+=.05){const c=v.map(x=>x+(255-x)*k);if(c[0]*.299+c[1]*.587+c[2]*.114>150)return 'rgb('+c.map(Math.round).join(',')+')'}
  return '#eee';
}
// The first picture among pasted or dropped files. Some systems do not name the
// type of a rare picture, and then the end of its name tells.
const pictureIn=list=>[...(list??[])].find(f=>/^image\//.test(f.type)||!f.type&&/\.(heic|heif|avif|tiff?|bmp|gif|svg|png|jpe?g|webp)$/i.test(f.name));
// Hosts read pictures up to 13 MB. A larger one is made smaller.
async function lighter(asset,most=12_000_000) {
  if(asset.url.length*.75<=most)return asset;
  const img=new Image();img.src=asset.url;await img.decode();
  for(let k=Math.min(1,5000/Math.max(asset.w,asset.h));;k*=.8){
    const c=document.createElement('canvas'),g=c.getContext('2d');c.width=Math.max(1,Math.round(asset.w*k));c.height=Math.max(1,Math.round(asset.h*k));
    g.fillStyle='#fff';g.fillRect(0,0,c.width,c.height);g.drawImage(img,0,0,c.width,c.height);
    const url=c.toDataURL('image/jpeg',.92);
    if(url.length*.75<=most)return {url,w:c.width,h:c.height};
  }
}
function toast(doc,text) {
  let t=doc.querySelector('.orbfin-toast');
  if(!t){t=doc.createElement('div');t.className='orbfin-toast';t.setAttribute('role','status');doc.body.append(t)}
  t.textContent=text;t.hidden=false;clearTimeout(toast.timer);toast.timer=setTimeout(()=>{t.hidden=true},Math.max(3200,text.length*90));
}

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

// The name to show above a code block, from the words after its fence.
const codeNames=Object.fromEntries(Object.entries({
  Python:'python py python3',JavaScript:'javascript js mjs cjs node',TypeScript:'typescript ts mts cts',JSX:'jsx',TSX:'tsx',Java:'java',Kotlin:'kotlin kt',Swift:'swift',C:'c h','C++':'cpp c++ cc cxx hpp','C#':'csharp cs c#','F#':'fsharp fs f#','Visual Basic':'vb vbnet','Objective-C':'objc objectivec objective-c',
  Go:'go golang',Rust:'rust rs',Ruby:'ruby rb',PHP:'php',Perl:'perl pl',R:'r',Julia:'julia jl',MATLAB:'matlab',Scala:'scala',Haskell:'haskell hs',Lua:'lua',Dart:'dart',Elixir:'elixir ex exs',Clojure:'clojure clj',
  Shell:'shell sh shellscript zsh',Bash:'bash',Console:'console shellsession',PowerShell:'powershell ps1 pwsh',Batch:'bat batch cmd',HTML:'html htm',CSS:'css',Sass:'sass scss',Less:'less',XML:'xml svg',Vue:'vue',Svelte:'svelte',
  JSON:'json json5 jsonc',YAML:'yaml yml',TOML:'toml',INI:'ini properties',CSV:'csv',SQL:'sql mysql postgresql postgres sqlite plsql',GraphQL:'graphql gql',Markdown:'markdown md',LaTeX:'latex tex',Diff:'diff patch',Dockerfile:'dockerfile docker',Makefile:'makefile make',CMake:'cmake',Terraform:'terraform hcl tf',Mermaid:'mermaid',Orbfin:'orbfin',Text:'text txt plaintext plain'
}).flatMap(([name,words])=>words.split(' ').map(w=>[w,name])));
/** '```py title="a"' has the info 'py title="a"' and the name Python. Unknown words stay as they are. */
function codeName(info) {
  const word=info.trim().match(/^\{?\.?([^\s{},:]+)/)?.[1]??'';
  return Object.hasOwn(codeNames,word.toLowerCase())?codeNames[word.toLowerCase()]:word;
}

// The tree of figures to insert, and the tools that put one into a note.
const samples=[{"id":"flowchart","language":"mermaid","group":"connections","title":{"ja":"フローチャート","en":"Flowchart"},"source":"flowchart LR\n  order[注文] --> check{在庫あり?}\n  check -->|はい| ship[発送]\n  check -->|いいえ| buy[仕入れ]\n  buy --> ship\n  ship --> done[完了通知]","en":"flowchart LR\n  order[Order] --> check{In stock?}\n  check -->|Yes| ship[Ship]\n  check -->|No| buy[Restock]\n  buy --> ship\n  ship --> done[Notify customer]"},{"id":"swimlane","language":"mermaid","group":"connections","title":{"ja":"スイムレーン","en":"Swimlanes"},"source":"swimlane-beta LR\n  subgraph お客様\n    browse[商品を選ぶ]\n    pay[支払う]\n  end\n  subgraph 倉庫\n    pick[棚から集める]\n    ship[発送する]\n  end\n  subgraph 経理\n    bill[請求を立てる]\n  end\n  browse --> pay\n  pay --> pick\n  pick --> ship\n  pay --> bill","en":"swimlane-beta LR\n  subgraph Customer\n    browse[Choose items]\n    pay[Pay]\n  end\n  subgraph Warehouse\n    pick[Pick items]\n    ship[Ship]\n  end\n  subgraph Accounting\n    bill[Send invoice]\n  end\n  browse --> pay\n  pay --> pick\n  pick --> ship\n  pay --> bill"},{"id":"agentflow","language":"mermaid","group":"connections","title":{"ja":"AIエージェント","en":"AI agent"},"source":"agentflow TB\n  brief[\"リリース概要\"]@{ shape: input }\n  flow writer[\"下書き担当\"]\n    draft[\"告知文を書く\"]@{ shape: task }\n    lookup[\"変更履歴を検索\"]@{ shape: tool }\n    draft --> lookup\n  end\n  flow reviewer[\"確認担当\"]\n    check[\"事実を確かめる\"]@{ shape: task }\n    ok[\"正しい?\"]@{ shape: decision }\n    check --> ok\n  end\n  publish[\"公開する\"]@{ shape: action }\n  brief --> writer\n  writer --> reviewer\n  ok --> publish","en":"agentflow TB\n  brief[\"Release brief\"]@{ shape: input }\n  flow writer[\"Writer\"]\n    draft[\"Draft the post\"]@{ shape: task }\n    lookup[\"Search changelog\"]@{ shape: tool }\n    draft --> lookup\n  end\n  flow reviewer[\"Reviewer\"]\n    check[\"Check the facts\"]@{ shape: task }\n    ok[\"Correct?\"]@{ shape: decision }\n    check --> ok\n  end\n  publish[\"Publish\"]@{ shape: action }\n  brief --> writer\n  writer --> reviewer\n  ok --> publish"},{"id":"sequence","language":"mermaid","group":"design","title":{"ja":"シーケンス図","en":"Sequence diagram"},"source":"sequenceDiagram\n  actor user as 利用者\n  participant web as 画面\n  participant api as API\n  participant db as データベース\n  user->>web: ログインを押す\n  web->>api: IDとパスワード\n  api->>db: 利用者を探す\n  db-->>api: 利用者の情報\n  api->>api: パスワードを照合\n  api-->>web: 通行証を発行\n  web-->>user: ホーム画面を表示","en":"sequenceDiagram\n  actor user as User\n  participant web as Web app\n  participant api as API\n  participant db as Database\n  user->>web: Press log in\n  web->>api: ID and password\n  api->>db: Find the user\n  db-->>api: User record\n  api->>api: Check the password\n  api-->>web: Issue a token\n  web-->>user: Show the home page"},{"id":"class","language":"mermaid","group":"design","title":{"ja":"クラス図","en":"Class diagram"},"source":"classDiagram\n  class Order[\"注文\"] {\n    +int 番号\n    +Date 注文日\n    +合計を計算()\n  }\n  class Customer[\"顧客\"] {\n    +string 名前\n    +string メール\n  }\n  class Item[\"明細\"] {\n    +int 個数\n    +int 単価\n  }\n  class Payment[\"支払い\"] {\n    <<interface>>\n    +支払う()\n  }\n  class Card[\"カード払い\"]\n  class Bank[\"銀行振込\"]\n  Customer \"1\" --> \"*\" Order : 注文する\n  Order \"1\" *-- \"*\" Item : 含む\n  Order --> Payment\n  Payment <|.. Card\n  Payment <|.. Bank","en":"classDiagram\n  class Order {\n    +int number\n    +Date placedOn\n    +total()\n  }\n  class Customer {\n    +string name\n    +string email\n  }\n  class Item {\n    +int quantity\n    +int price\n  }\n  class Payment {\n    <<interface>>\n    +pay()\n  }\n  class Card[\"Card payment\"]\n  class Bank[\"Bank transfer\"]\n  Customer \"1\" --> \"*\" Order : places\n  Order \"1\" *-- \"*\" Item : contains\n  Order --> Payment\n  Payment <|.. Card\n  Payment <|.. Bank"},{"id":"state","language":"mermaid","group":"design","title":{"ja":"状態遷移図","en":"State diagram"},"source":"stateDiagram-v2\n  s1: 待機中\n  s2: 撮影中\n  s3: 判定中\n  s4: 異常停止\n  [*] --> s1\n  s1 --> s2: ワーク検知\n  s2 --> s3: 画像取得\n  s3 --> s1: 判定完了\n  s2 --> s4: 撮影失敗\n  s4 --> s1: 復帰ボタン","en":"stateDiagram-v2\n  s1: Idle\n  s2: Capturing\n  s3: Judging\n  s4: Stopped\n  [*] --> s1\n  s1 --> s2: Part detected\n  s2 --> s3: Image ready\n  s3 --> s1: Judged\n  s2 --> s4: Capture failed\n  s4 --> s1: Reset pressed"},{"id":"er","language":"mermaid","group":"design","title":{"ja":"ER図","en":"ER diagram"},"source":"erDiagram\n  CUSTOMER ||--o{ ORDERS : \"注文する\"\n  ORDERS ||--|{ LINE : \"含む\"\n  PRODUCT ||--o{ LINE : \"売れる\"\n  CUSTOMER[\"顧客\"] {\n    int id PK\n    string name\n    string email\n  }\n  ORDERS[\"注文\"] {\n    int id PK\n    int customer_id FK\n    date ordered_at\n  }\n  LINE[\"注文明細\"] {\n    int order_id FK\n    int product_id FK\n    int quantity\n  }\n  PRODUCT[\"商品\"] {\n    int id PK\n    string name\n    int price\n  }","en":"erDiagram\n  CUSTOMER ||--o{ ORDERS : places\n  ORDERS ||--|{ LINE : contains\n  PRODUCT ||--o{ LINE : \"sold as\"\n  CUSTOMER {\n    int id PK\n    string name\n    string email\n  }\n  ORDERS {\n    int id PK\n    int customer_id FK\n    date ordered_at\n  }\n  LINE {\n    int order_id FK\n    int product_id FK\n    int quantity\n  }\n  PRODUCT {\n    int id PK\n    string name\n    int price\n  }"},{"id":"usecase","language":"mermaid","group":"design","title":{"ja":"ユースケース図","en":"Use case diagram"},"source":"usecase-beta\ndirection LR\nactor Customer(\"お客様\")\nactor Support(\"サポート\")\nsystemBoundary \"ネットショップ\"\n  Browse(\"商品を見る\")\n  Checkout(\"購入する\")\n  Track(\"配送を確認する\")\nend\nCustomer --> Browse\nCustomer --> Checkout\nCustomer --> Track\nSupport --> Track","en":"usecase-beta\ndirection LR\nactor Customer(\"Customer\")\nactor Support(\"Support\")\nsystemBoundary \"Online shop\"\n  Browse(\"Browse items\")\n  Checkout(\"Check out\")\n  Track(\"Track delivery\")\nend\nCustomer --> Browse\nCustomer --> Checkout\nCustomer --> Track\nSupport --> Track"},{"id":"requirement","language":"mermaid","group":"design","title":{"ja":"要求図","en":"Requirement diagram"},"source":"requirementDiagram\n  requirement speed {\n    id: R1\n    text: \"1個 0.5秒以内に判定\"\n    risk: high\n    verifymethod: test\n  }\n  requirement miss {\n    id: R2\n    text: \"不良の見逃しをゼロに近づける\"\n    risk: high\n    verifymethod: analysis\n  }\n  element camera {\n    type: \"カメラ\"\n  }\n  element model {\n    type: \"判定ソフト\"\n  }\n  camera - satisfies -> speed\n  model - satisfies -> speed\n  model - satisfies -> miss","en":"requirementDiagram\n  requirement speed {\n    id: R1\n    text: \"Judge each part within 0.5 s\"\n    risk: high\n    verifymethod: test\n  }\n  requirement miss {\n    id: R2\n    text: \"Miss almost no defects\"\n    risk: high\n    verifymethod: analysis\n  }\n  element camera {\n    type: \"Camera\"\n  }\n  element model {\n    type: \"Inspection software\"\n  }\n  camera - satisfies -> speed\n  model - satisfies -> speed\n  model - satisfies -> miss"},{"id":"c4","language":"mermaid","group":"design","title":{"ja":"C4図","en":"C4 diagram"},"source":"C4Context\n  title 通販システムの全体像\n  Person(customer, \"お客様\", \"商品を買う\")\n  System(shop, \"通販サイト\", \"注文を受け付ける\")\n  System_Ext(pay, \"決済サービス\", \"カード決済を行う\")\n  SystemDb(stock, \"在庫システム\", \"在庫数を管理する\")\n  Rel(customer, shop, \"注文する\")\n  Rel(shop, pay, \"決済を依頼\")\n  Rel(shop, stock, \"在庫を確認\")\n  UpdateLayoutConfig($c4ShapeInRow=\"2\", $c4BoundaryInRow=\"1\")","en":"C4Context\n  title Online shop overview\n  Person(customer, \"Customer\", \"Buys items\")\n  System(shop, \"Shop\", \"Takes orders\")\n  System_Ext(pay, \"Payments\", \"Charges cards\")\n  SystemDb(stock, \"Inventory\", \"Tracks stock levels\")\n  Rel(customer, shop, \"Orders\")\n  Rel(shop, pay, \"Requests payment\")\n  Rel(shop, stock, \"Checks stock\")\n  UpdateLayoutConfig($c4ShapeInRow=\"2\", $c4BoundaryInRow=\"1\")"},{"id":"architecture","language":"mermaid","group":"design","title":{"ja":"アーキテクチャ図","en":"Architecture diagram"},"source":"architecture-beta\n  group cloud(cloud)[クラウド]\n  service gateway(internet)[入口]\n  service server(server)[サーバー] in cloud\n  service db(database)[データベース] in cloud\n  service disk(disk)[ストレージ] in cloud\n  gateway:R --> L:server\n  server:R --> L:db\n  disk:T --> B:server","en":"architecture-beta\n  group cloud(cloud)[Cloud]\n  service gateway(internet)[Gateway]\n  service server(server)[Server] in cloud\n  service db(database)[Database] in cloud\n  service disk(disk)[Storage] in cloud\n  gateway:R --> L:server\n  server:R --> L:db\n  disk:T --> B:server"},{"id":"block","language":"mermaid","group":"design","title":{"ja":"ブロック図","en":"Block diagram"},"source":"block\ncolumns 3\n  front[\"画面\"] space back[\"サーバー\"]\n  space space space\n  cache[\"キャッシュ\"] space db[(\"データベース\")]\n  front --> back\n  back --> db\n  back --> cache","en":"block\ncolumns 3\n  front[\"Front end\"] space back[\"Server\"]\n  space space space\n  cache[\"Cache\"] space db[(\"Database\")]\n  front --> back\n  back --> db\n  back --> cache"},{"id":"eventmodeling","language":"mermaid","group":"design","title":{"ja":"イベントモデリング","en":"Event modeling"},"source":"eventmodeling\n\ntf 01 ui CartScreen\ntf 02 cmd AddItem\ntf 03 evt ItemAdded\ntf 04 ui OrderScreen\ntf 05 cmd PlaceOrder\ntf 06 evt OrderPlaced"},{"id":"packet","language":"mermaid","group":"design","title":{"ja":"パケット図","en":"Packet diagram"},"source":"packet\n0-7: \"種別\"\n8-15: \"長さ\"\n16-31: \"送信元\"\n32-47: \"宛先\"\n48-63: \"検査値\"\n64-95: \"本文\"","en":"packet\n0-7: \"Type\"\n8-15: \"Length\"\n16-31: \"Source\"\n32-47: \"Destination\"\n48-63: \"Checksum\"\n64-95: \"Payload\""},{"id":"railroad","language":"mermaid","group":"design","title":{"ja":"構文図","en":"Railroad diagram"},"source":"railroad-ebnf-beta\ntitle \"注文番号の書き方\"\norder = \"A\" , \"-\" , digit , { digit } ;\ndigit = \"0\" | \"1\" | \"2\" | \"3\" ;","en":"railroad-ebnf-beta\ntitle \"Order number format\"\norder = \"A\" , \"-\" , digit , { digit } ;\ndigit = \"0\" | \"1\" | \"2\" | \"3\" ;"},{"id":"treeview","language":"mermaid","group":"design","title":{"ja":"ファイルツリー","en":"File tree"},"source":"treeView-beta\n├── src/\n│   ├── core.js\n│   ├── gui.js\n│   └── routing.js\n├── docs/\n│   └── Manual.html\n├── package.json\n└── README.md"},{"id":"zenuml","language":"mermaid","group":"design","title":{"ja":"ZenUML","en":"ZenUML"},"source":"zenuml\n  客->店: 注文する\n  店->倉庫: 在庫を確認\n  倉庫->店: 在庫あり\n  店->客: 発送を知らせる","en":"zenuml\n  Customer->Shop: Place an order\n  Shop->Warehouse: Check stock\n  Warehouse->Shop: In stock\n  Shop->Customer: Confirm shipment"},{"id":"json","language":"mermaid","group":"design","title":{"ja":"JSON","en":"JSON"},"source":"json\n{\n  \"name\": \"検査カメラ\",\n  \"exposure\": 1200,\n  \"network\": {\n    \"ip\": \"192.0.2.10\",\n    \"port\": 5000\n  }\n}","en":"json\n{\n  \"name\": \"Inspection camera\",\n  \"exposure\": 1200,\n  \"network\": {\n    \"ip\": \"192.0.2.10\",\n    \"port\": 5000\n  }\n}"},{"id":"yaml","language":"mermaid","group":"design","title":{"ja":"YAML","en":"YAML"},"source":"yaml\nname: 検査ライン\ncameras:\n  - 上面\n  - 側面\nretry: 3","en":"yaml\nname: Inspection line\ncameras:\n  - Top\n  - Side\nretry: 3"},{"id":"gantt","language":"mermaid","group":"plan","title":{"ja":"ガントチャート","en":"Gantt chart"},"source":"gantt\n  title 新機能の公開まで\n  dateFormat YYYY-MM-DD\n  axisFormat %m/%d\n  section 設計\n  画面の設計 :a1, 2027-01-11, 5d\n  データの設計 :a2, 2027-01-13, 5d\n  section 開発\n  実装 :b1, after a2, 10d\n  テスト :b2, after b1, 5d\n  section 公開\n  社内で試す :c1, after b2, 4d\n  公開 :milestone, c2, after c1, 0d","en":"gantt\n  title Road to release\n  dateFormat YYYY-MM-DD\n  axisFormat %m/%d\n  section Design\n  Screens :a1, 2027-01-11, 5d\n  Data model :a2, 2027-01-13, 5d\n  section Build\n  Implement :b1, after a2, 10d\n  Test :b2, after b1, 5d\n  section Release\n  Internal trial :c1, after b2, 4d\n  Release :milestone, c2, after c1, 0d"},{"id":"timeline","language":"mermaid","group":"plan","title":{"ja":"年表","en":"Timeline"},"source":"timeline\n  title サービスの歩み\n  2022 : 試作を開始\n  2023 : 社内公開 : 利用者 50人\n  2024 : 一般公開\n  2025 : 英語版 : API公開","en":"timeline\n  title Product history\n  2022 : First prototype\n  2023 : Internal release : 50 users\n  2024 : Public release\n  2025 : New languages : Public API"},{"id":"kanban","language":"mermaid","group":"plan","title":{"ja":"カンバン","en":"Kanban"},"source":"kanban\n  todo[未着手]\n    t1[注釈の書き方を決める]\n    t2[PDF書き出し]\n  doing[作業中]\n    t3[アイコンの追加]\n  done[完了]\n    t4[Mermaidの読み込み]\n    t5[指での操作]","en":"kanban\n  todo[To do]\n    t1[Define the annotation syntax]\n    t2[Export to PDF]\n  doing[In progress]\n    t3[Add icons]\n  done[Done]\n    t4[Import Mermaid]\n    t5[Touch controls]"},{"id":"journey","language":"mermaid","group":"plan","title":{"ja":"ユーザージャーニー","en":"User journey"},"source":"journey\n  title 初めての注文\n  section 探す\n    検索する: 4: お客様\n    比べる: 2: お客様\n  section 買う\n    住所を入力: 1: お客様\n    支払う: 3: お客様\n  section 届く\n    受け取る: 5: お客様, 配送","en":"journey\n  title First order\n  section Find\n    Search: 4: Customer\n    Compare: 2: Customer\n  section Buy\n    Enter address: 1: Customer\n    Pay: 3: Customer\n  section Receive\n    Get the parcel: 5: Customer, Courier"},{"id":"gitgraph","language":"mermaid","group":"plan","title":{"ja":"Gitの履歴","en":"Git graph"},"source":"gitGraph\n  commit id: \"初版\"\n  branch develop\n  commit id: \"画面を追加\"\n  commit id: \"注釈を追加\"\n  checkout main\n  commit id: \"緊急修正\"\n  merge develop id: \"公開 v1.0\"\n  commit id: \"文言修正\"","en":"gitGraph\n  commit id: \"First version\"\n  branch develop\n  commit id: \"Add screens\"\n  commit id: \"Add notes\"\n  checkout main\n  commit id: \"Hotfix\"\n  merge develop id: \"Release v1.0\"\n  commit id: \"Fix wording\""},{"id":"mindmap","language":"mermaid","group":"think","title":{"ja":"マインドマップ","en":"Mind map"},"source":"mindmap\n  root((orbfin))\n    図の種類\n      構成図\n      ポンチ絵\n      写真注釈\n    使う人\n      開発者\n      現場の担当\n    出し方\n      Markdown\n      スライド","en":"mindmap\n  root((orbfin))\n    Figures\n      Architecture\n      Sketches\n      Annotated photos\n    Users\n      Developers\n      Shop floor\n    Output\n      Markdown\n      Slides"},{"id":"quadrant","language":"mermaid","group":"think","title":{"ja":"4象限図","en":"Quadrant chart"},"source":"quadrantChart\n  title やることの優先順位\n  x-axis 手間が小さい --> 手間が大きい\n  y-axis 効果が小さい --> 効果が大きい\n  quadrant-1 計画して進める\n  quadrant-2 すぐやる\n  quadrant-3 あとで\n  quadrant-4 やらない\n  注釈: [0.3, 0.85]\n  アイコン: [0.2, 0.6]\n  自動配置: [0.8, 0.75]\n  3D表示: [0.85, 0.2]","en":"quadrantChart\n  title Priorities\n  x-axis Low effort --> High effort\n  y-axis Low impact --> High impact\n  quadrant-1 Plan it\n  quadrant-2 Do it now\n  quadrant-3 Later\n  quadrant-4 Drop it\n  Annotations: [0.3, 0.85]\n  Icons: [0.2, 0.6]\n  Auto layout: [0.8, 0.75]\n  3D view: [0.85, 0.2]"},{"id":"ishikawa","language":"mermaid","group":"think","title":{"ja":"特性要因図","en":"Cause and effect"},"source":"ishikawa-beta\n  写真がぼける\n    カメラ\n      レンズの汚れ\n      ピントのずれ\n    照明\n      明るさ不足\n    ワーク\n      動きが速い\n    作業\n      固定ねじのゆるみ","en":"ishikawa-beta\n  Blurry photos\n    Camera\n      Dirty lens\n      Out of focus\n    Lighting\n      Too dark\n    Part\n      Moves too fast\n    Setup\n      Loose screws"},{"id":"venn","language":"mermaid","group":"think","title":{"ja":"ベン図","en":"Venn diagram"},"source":"venn-beta\n  title 良い機能の条件\n  set Want[\"欲しい\"]\n  set Can[\"作れる\"]\n  set Pay[\"続けられる\"]\n  union Want,Can[\"試作向き\"]\n  union Can,Pay[\"堅実\"]\n  union Want,Pay[\"将来\"]\n  union Want,Can,Pay[\"本命\"]","en":"venn-beta\n  title What makes a good feature\n  set Want[\"Wanted\"]\n  set Can[\"Feasible\"]\n  set Pay[\"Viable\"]\n  union Want,Can[\"Prototype\"]\n  union Can,Pay[\"Safe bet\"]\n  union Want,Pay[\"Someday\"]\n  union Want,Can,Pay[\"Build it\"]"},{"id":"wardley","language":"mermaid","group":"think","title":{"ja":"ウォードリーマップ","en":"Wardley map"},"source":"wardley-beta\ntitle ネット通販の部品\nanchor \"お客様\" [0.95, 0.60]\ncomponent \"通販サイト\" [0.79, 0.55]\ncomponent \"商品検索\" [0.62, 0.35]\ncomponent \"決済\" [0.58, 0.80]\ncomponent \"サーバー\" [0.25, 0.75]\n\"お客様\" -> \"通販サイト\"\n\"通販サイト\" -> \"商品検索\"\n\"通販サイト\" -> \"決済\"\n\"商品検索\" -> \"サーバー\"\nevolve \"商品検索\" 0.60","en":"wardley-beta\ntitle Parts of an online shop\nanchor \"Customer\" [0.95, 0.60]\ncomponent \"Shop\" [0.79, 0.55]\ncomponent \"Search\" [0.62, 0.35]\ncomponent \"Payment\" [0.58, 0.80]\ncomponent \"Servers\" [0.25, 0.75]\n\"Customer\" -> \"Shop\"\n\"Shop\" -> \"Search\"\n\"Shop\" -> \"Payment\"\n\"Search\" -> \"Servers\"\nevolve \"Search\" 0.60"},{"id":"cynefin","language":"mermaid","group":"think","title":{"ja":"クネビン","en":"Cynefin"},"source":"cynefin-beta\n  title 障害対応の分け方\n\n  complex\n    \"原因を探る\"\n    \"小さく試す\"\n\n  complicated\n    \"性能を分析する\"\n    \"専門家に聞く\"\n\n  clear\n    \"再起動する\"\n    \"手順書どおり直す\"\n\n  chaotic\n    \"まず止血する\"","en":"cynefin-beta\n  title Sorting incidents\n\n  complex\n    \"Look for the cause\"\n    \"Try small changes\"\n\n  complicated\n    \"Profile performance\"\n    \"Ask an expert\"\n\n  clear\n    \"Restart\"\n    \"Follow the runbook\"\n\n  chaotic\n    \"Stop the bleeding\""},{"id":"pie","language":"mermaid","group":"data","title":{"ja":"円グラフ","en":"Pie chart"},"source":"pie showData\n  title 不良の内訳\n  \"キズ\" : 45\n  \"汚れ\" : 28\n  \"欠け\" : 17\n  \"その他\" : 10","en":"pie showData\n  title Defects by type\n  \"Scratch\" : 45\n  \"Dirt\" : 28\n  \"Chip\" : 17\n  \"Other\" : 10"},{"id":"xychart","language":"mermaid","group":"data","title":{"ja":"棒・折れ線グラフ","en":"Bar and line chart"},"source":"xychart\n  title \"月ごとの不良件数\"\n  x-axis [\"4月\", \"5月\", \"6月\", \"7月\", \"8月\", \"9月\"]\n  y-axis \"件数\" 0 --> 60\n  bar [42, 45, 51, 30, 22, 18]\n  line [42, 45, 51, 30, 22, 18]","en":"xychart\n  title \"Defects per month\"\n  x-axis [\"Apr\", \"May\", \"Jun\", \"Jul\", \"Aug\", \"Sep\"]\n  y-axis \"Count\" 0 --> 60\n  bar [42, 45, 51, 30, 22, 18]\n  line [42, 45, 51, 30, 22, 18]"},{"id":"radar","language":"mermaid","group":"data","title":{"ja":"レーダーチャート","en":"Radar chart"},"source":"radar-beta\n  title 記法の比較\n  axis a[\"手軽さ\"], b[\"見た目\"], c[\"注釈\"]\n  axis d[\"図の種類\"], e[\"共同編集\"]\n  curve m[\"案A\"]{90, 50, 20, 95, 70}\n  curve o[\"案B\"]{70, 80, 95, 60, 50}\n  max 100\n  min 0","en":"radar-beta\n  title Comparing notations\n  axis a[\"Ease\"], b[\"Looks\"], c[\"Annotations\"]\n  axis d[\"Diagram types\"], e[\"Teamwork\"]\n  curve m[\"Plan A\"]{90, 50, 20, 95, 70}\n  curve o[\"Plan B\"]{70, 80, 95, 60, 50}\n  max 100\n  min 0"},{"id":"sankey","language":"mermaid","group":"data","title":{"ja":"サンキー図","en":"Sankey diagram"},"source":"sankey\n\nVisit,View item,700\nVisit,Bounce,300\nView item,Add to cart,250\nView item,Leave,450\nAdd to cart,Buy,150\nAdd to cart,Abandon,100"},{"id":"treemap","language":"mermaid","group":"data","title":{"ja":"ツリーマップ","en":"Treemap"},"source":"treemap-beta\n\"サーバー費\"\n  \"計算\": 40\n  \"保存\": 25\n\"人件費\"\n  \"開発\": 80\n  \"サポート\": 30\n\"外部サービス\"\n  \"決済\": 15","en":"treemap-beta\n\"Servers\"\n  \"Compute\": 40\n  \"Storage\": 25\n\"People\"\n  \"Development\": 80\n  \"Support\": 30\n\"Services\"\n  \"Payments\": 15"},{"id":"blank","language":"orbfin","group":"shapes","title":{"ja":"白紙から描く","en":"Blank page"},"source":"figure annotation \"新しい図\"\nslide size=[900,480]\ns1: box \"箱\" at=[300,240] size=[160,80] color=blue\ns2: circle \"丸\" at=[600,240] size=110 color=mint\ns1 -> s2","en":"figure annotation \"New figure\"\nslide size=[900,480]\ns1: box \"Box\" at=[300,240] size=[160,80] color=blue\ns2: circle \"Circle\" at=[600,240] size=110 color=mint\ns1 -> s2"},{"id":"sketch","language":"orbfin","group":"shapes","title":{"ja":"検査装置のポンチ絵","en":"Sketch of a machine"},"source":"figure annotation \"コンベア上のワークを上から撮るポンチ絵\"\nslide size=[900,520]\nview: polygon at=[400,275] size=[240,230] points=[[42,0],[58,0],[100,100],[0,100]] fill=#FFF3B0 border=#E0A800 alpha=60 dashed\ncam: box \"カメラ\" at=[400,80] size=[120,70] color=navy solid bold\nlens: trapezoid at=[400,138] size=[60,34] color=gray solid\nlight1: box \"照明\" at=[215,250] size=[90,34] color=amber solid rotate=-35\nlight2: box \"照明\" at=[585,250] size=[90,34] color=amber solid rotate=35\nwork: box \"ワーク\" at=[400,380] size=[150,40] color=mint solid bold\nbelt: box at=[400,416] size=[640,28] color=gray solid\nr1: circle at=[100,416] size=52 color=gray\nr2: circle at=[700,416] size=52 color=gray\nflow: arrow \"搬送\" at=[400,480] size=[180,44] color=blue\npc: box \"判定用PC\" at=[770,130] size=[140,64] color=blue\ncam -> pc \"画像\"","en":"figure annotation \"Photographing parts on a conveyor from above\"\nslide size=[900,520]\nview: polygon at=[400,275] size=[240,230] points=[[42,0],[58,0],[100,100],[0,100]] fill=#FFF3B0 border=#E0A800 alpha=60 dashed\ncam: box \"Camera\" at=[400,80] size=[120,70] color=navy solid bold\nlens: trapezoid at=[400,138] size=[60,34] color=gray solid\nlight1: box \"Light\" at=[215,250] size=[90,34] color=amber solid rotate=-35\nlight2: box \"Light\" at=[585,250] size=[90,34] color=amber solid rotate=35\nwork: box \"Part\" at=[400,380] size=[150,40] color=mint solid bold\nbelt: box at=[400,416] size=[640,28] color=gray solid\nr1: circle at=[100,416] size=52 color=gray\nr2: circle at=[700,416] size=52 color=gray\nflow: arrow \"Travel\" at=[400,480] size=[180,44] color=blue\npc: box \"Vision PC\" at=[770,130] size=[140,64] color=blue\ncam -> pc \"Images\""},{"id":"force","language":"orbfin","group":"shapes","title":{"ja":"力の図","en":"Forces"},"source":"figure annotation \"斜面で静止する物体に働く三つの力\"\nslide size=[720,460]\nslope: polygon at=[340,250] size=[520,300] points=[[0,100],[100,100],[100,0]] color=gray\nblock: box at=[303,227] size=[110,76] rotate=-30 color=blue\no: circle at=[303,227] size=8 color=navy solid\ng: circle at=[303,347] size=2 color=red\nk: circle at=[238,115] size=2 color=blue\nr: circle at=[407,167] size=2 color=mint\no -> g color=red stroke=4 route=direct\no -> k color=blue stroke=4 route=direct\no -> r color=mint stroke=4 route=direct\ntg: text \"重力 W\" at=[350,350] ink=#cc2f26 bold font=18\ntk: text \"垂直抗力 N\" at=[238,92] ink=#1f5fd6 bold font=18\ntr: text \"摩擦力 f\" at=[440,140] ink=#0b8a6a bold font=18","en":"figure annotation \"Three forces on a block resting on a slope\"\nslide size=[720,460]\nslope: polygon at=[340,250] size=[520,300] points=[[0,100],[100,100],[100,0]] color=gray\nblock: box at=[303,227] size=[110,76] rotate=-30 color=blue\no: circle at=[303,227] size=8 color=navy solid\ng: circle at=[303,347] size=2 color=red\nk: circle at=[238,115] size=2 color=blue\nr: circle at=[407,167] size=2 color=mint\no -> g color=red stroke=4 route=direct\no -> k color=blue stroke=4 route=direct\no -> r color=mint stroke=4 route=direct\ntg: text \"Weight W\" at=[355,350] ink=#cc2f26 bold font=18\ntk: text \"Normal force N\" at=[238,92] ink=#1f5fd6 bold font=18\ntr: text \"Friction f\" at=[445,140] ink=#0b8a6a bold font=18"},{"id":"layout","language":"orbfin","group":"shapes","title":{"ja":"机の配置図","en":"Floor plan"},"source":"figure annotation \"作業場の配置\"\nslide size=[900,500]\nroom: box at=[450,250] size=[840,440] border=#59637a stroke=4 outline\nd1: box \"受付\" at=[170,130] size=[180,90] color=blue\nd2: box \"組み立て\" at=[450,130] size=[220,90] color=mint\nd3: box \"検査\" at=[740,130] size=[180,90] color=amber\nstock: cylinder \"部品棚\" at=[170,360] size=[120,120] color=purple\nexit: box \"出荷口\" at=[740,390] size=[180,70] color=navy solid\nd1 -> d2\nd2 -> d3\nstock -> d2\nd3 -> exit","en":"figure annotation \"Workshop layout\"\nslide size=[900,500]\nroom: box at=[450,250] size=[840,440] border=#59637a stroke=4 outline\nd1: box \"Intake\" at=[170,130] size=[180,90] color=blue\nd2: box \"Assembly\" at=[450,130] size=[220,90] color=mint\nd3: box \"Inspection\" at=[740,130] size=[180,90] color=amber\nstock: cylinder \"Parts\" at=[170,360] size=[120,120] color=purple\nexit: box \"Shipping\" at=[740,390] size=[180,70] color=navy solid\nd1 -> d2\nd2 -> d3\nstock -> d2\nd3 -> exit"}];
const groupNames={connections:'Connections',design:'Design',plan:'Planning',think:'Thinking',data:'Numbers',shapes:'Shapes and sketches'};
const titleIn=s=>s.title[currentLanguage]??s.title.en;
// Samples without words have a single source for every language.
const sourceIn=s=>currentLanguage==='ja'?s.source:s.en??s.source;
const titleOf=kind=>{const s=samples.find(s=>s.id===kind);return s?titleIn(s):T('Mermaid diagram')};
// A new figure around a picture, ready for annotations.
function pictureFigure(name,asset,alt=T('Picture')) {
  const w=Math.min(900,Math.round(900*asset.w/asset.h)),h=Math.round(w*asset.h/asset.w);
  return 'figure annotation '+JSON.stringify(alt)+'\nslide size='+list([w,h])+'\nphoto: image src='+JSON.stringify(name)+' at='+list([w/2,h/2].map(v=>Math.round(v*2)/2))+' size='+list([w,h])+' alt='+JSON.stringify(alt);
}
const previews=new Map();
async function preview(card,s,options) {
  const source=sourceIn(s),key=s.id+'-'+currentLanguage+(isDark(card.ownerDocument.body)?'-dark':'');
  if(!previews.has(key))previews.set(key,(async()=>s.language==='orbfin'?(options.engine??Orbfin).render(source,options.assets??{}):(await inTurn(()=>options.mermaid.render('orbfin-preview-'+(++serialNumber),source))).svg)());
  let svg;
  try{svg=await previews.get(key)}catch(e){previews.delete(key);throw e}
  if(!card.isConnected)return;
  const box=card.ownerDocument.createElement('div'),name=card.ownerDocument.createElement('p');
  box.innerHTML=svg;name.textContent=titleIn(s);card.replaceChildren(box,name);
  const el=box.querySelector('svg');el.style.maxWidth='100%';el.style.width='100%';el.style.height='170px';el.removeAttribute('height');
}
/** Items for a host's own menu, or for openInsertMenu. */
function insertItems(options) {
  setLanguage(options.locale);
  const insert=(language,source)=>options.onInsert({language,source});
  // Offer only what the host's version of Mermaid can draw.
  const drawn=s=>{try{return !options.mermaid.detectType||!!options.mermaid.detectType(s.source)}catch{return false}};
  const of=group=>samples.filter(s=>s.group===group&&(!options.only||s.language===options.only)&&(s.language==='orbfin'||options.mermaid&&drawn(s))).map(s=>({label:titleIn(s),icon:s.id==='sketch'?'shapes':s.id,run:()=>insert(s.language,sourceIn(s)),...(options.previews===false?{}:{preview:card=>preview(card,s,options)})}));
  const groups=Object.keys(groupNames).map(group=>({label:T(groupNames[group]),icon:group,items:of(group)})).filter(g=>g.items.length);
  if(options.only==='mermaid')return groups;
  return [...groups.slice(0,-1),...(groups.length>1?[{divider:true}]:[]),groups.at(-1),{label:T('Annotated picture…'),icon:'photo',run:async()=>{
    const helper=pictureHelper(options),file=await helper.pickImage(),got=file&&await helper.importImage(file);
    if(got)insert('orbfin',pictureFigure(...got));
  }}];
}
// importImage and pickImage of the editor, without a figure on the page.
function pictureHelper(options) {
  const h=Object.create(FigureEditor.prototype);
  return Object.assign(h,{options,doc:options.document??document,language:'orbfin',assets:{},pictures:new Map(),stops:[]});
}
/** Read a pasted or dropped picture and return the source of a new figure. */
async function figureFromImage(file,options={}) {
  setLanguage(options.locale);
  const got=await pictureHelper(options).importImage(file);
  return got&&{language:'orbfin',source:pictureFigure(...got)};
}
function openInsertMenu(options) {
  const doc=options.document??document;
  menu.open(doc,[...insertItems(options),...(options.items??[])],options.x,options.y,{back:options.onClose,dark:options.theme==='dark'||options.theme!=='light'&&isDark(doc.elementFromPoint(options.x,options.y)??doc.body)});
}
/** The same menu for the host's own things, such as a table. */
function openMenu(items,options) {
  setLanguage(options.locale);
  const doc=options.document??document;
  menu.open(doc,items,options.x,options.y,{back:options.onClose,dark:options.theme==='dark'||options.theme!=='light'&&isDark(doc.elementFromPoint(options.x,options.y)??doc.body)});
}

// ---- Figures in a Markdown text ----
/** Every mermaid and orbfin code block with its offsets in the text. */
function findFigures(markdown) {
  const out=[];let open=null,offset=0;
  for(const line of markdown.split('\n')){
    const end=offset+line.length,text=line.replace(/\r$/,'');
    if(open){
      if(new RegExp('^\\s{0,3}'+open.mark[0]+'{'+open.mark.length+',}\\s*$').test(text.slice(text.startsWith(open.indent)?open.indent.length:0))){
        if(open.language){
          open.to=Math.max(open.from,offset-1);open.end=end;
          const raw=markdown.slice(open.from,open.to);
          open.source=(raw.endsWith('\r')?raw.slice(0,-1):raw).split(/\r?\n/).map(l=>l.startsWith(open.indent)?l.slice(open.indent.length):l.trimStart()).join('\n');
          open.empty=offset===open.from;out.push(open);
        }
        open=null;
      }
    }else{
      const m=text.match(/^(\s*)(`{3,}|~{3,})\s*([^\s`{]*)/);
      if(m)open={language:/^(mermaid|orbfin)$/i.test(m[3])?m[3].toLowerCase():null,start:offset,from:end+1,indent:m[1],mark:m[2]};
    }
    offset=end+1;
  }
  return out;
}
const blankFigure=f=>!(f.language==='mermaid'?OrbfinMermaid.strip(f.source):f.source).trim();
/** The edit that puts a new source into a code block: {from, to, insert}. */
function figureChange(markdown,f,source,language=f.language) {
  const eol=/\r\n/.test(markdown)?'\r\n':'\n',text=source.replace(/\n$/,'').split('\n').map(l=>l?f.indent+l:l).join(eol);
  const head=language===f.language?'':markdown.slice(f.start,f.from).replace(/mermaid|orbfin/i,language);
  return {from:head?f.start:f.from,to:f.empty?f.from:f.to,insert:head+text+(f.empty?eol:markdown[f.to-1]==='\r'&&f.to>f.from?'\r':'')};
}
/** The edit that inserts a new code block at an offset, on lines of its own. */
function insertChange(markdown,offset,{language,source}) {
  const inside=findFigures(markdown).find(f=>offset>=f.start&&offset<=f.end),eol=/\r\n/.test(markdown)?'\r\n':'\n';
  // An empty block is a place for the figure, not a neighbor.
  if(inside&&blankFigure(inside))return {...figureChange(markdown,inside,source,language),start:inside.start};
  let from=inside?inside.end:offset,to=from;
  const start=from?markdown.lastIndexOf('\n',from-1)+1:0,stop=markdown.indexOf('\n',from)<0?markdown.length:markdown.indexOf('\n',from);
  const blank=!inside&&!markdown.slice(start,stop).trim();
  if(blank){from=start;to=stop}else from=to=stop;
  const before=markdown.slice(0,from),after=markdown.slice(to);
  const lead=!before?'':blank?(/\n\s*\n$/.test(before)?'':eol):eol+eol,tail=!after?eol:!after.trim()?'':/^\r?\n\s*\n/.test(after)?'':/^\r?\n/.test(after)?eol:eol+eol;
  const block='```'+language+eol+source.split('\n').join(eol)+eol+'```';
  return {from,to,insert:lead+block+tail,start:from+lead.length};
}

// ---- A rendered note ----
/** Replace the code blocks under root by editors. Changes come back as Markdown. */
async function editNote(root,options) {
  let text=options.markdown;const all=[];
  const free=findFigures(text).map((f,i)=>({...f,i}));
  for(const el of root.querySelectorAll('pre.mermaid,pre.orbfin,pre>code.language-mermaid,pre>code.language-orbfin')){
    const pre=el.tagName==='PRE'?el:el.parentElement,language=/mermaid/.test(el.className)?'mermaid':'orbfin',source=pre.textContent.replace(/\n$/,'');
    const k=free.findIndex(f=>f.language===language&&f.source.trim()===source.trim());
    if(k<0||language==='mermaid'&&!options.mermaid)continue;
    const [{i}]=free.splice(k,1),host=pre.ownerDocument.createElement('div');
    pre.replaceWith(host);
    const slot={i,host};
    const put=change=>{text=text.slice(0,change.from)+change.insert+text.slice(change.to);options.onChange?.(text)};
    const open=(language,source)=>createEditor(host,{...options,language,source,
      onReplace:f=>{
        put(figureChange(text,findFigures(text)[slot.i],f.source,f.language));
        slot.editor.destroy();slot.editor=open(f.language,f.source);
      },
      onChange:s=>put(figureChange(text,findFigures(text)[slot.i],s)),
      onRemove:()=>{
        const f=findFigures(text)[slot.i],rest=text.slice(f.end).match(/^\r?\n(\r?\n)?/)?.[0].length??0;
        slot.editor.destroy();host.remove();all.splice(all.indexOf(slot),1);
        for(const s of all)if(s.i>slot.i)s.i--;
        put({from:f.start,to:f.end+rest,insert:''});
      }});
    slot.editor=open(language,source);
    all.push(slot);
  }
  await Promise.all(all.map(s=>s.editor.ready));
  return {get markdown(){return text},get editors(){return all.map(s=>s.editor)},destroy(){for(const s of all)s.editor.destroy()}};
}
function createEditor(parent,options={}) {
  setLanguage(options.locale);
  return new FigureEditor(parent,options);
}

// An extension for CodeMirror 6. The host passes its own modules, because a
// second copy of CodeMirror in the page would not work with the first.
//   extensions: [codeMirror({state, view, commands}, {mermaid, resolve})]
const editorFields=new WeakMap();
function codeMirror(modules,options={}) {
  const {StateField,StateEffect,EditorState,Prec}=modules.state,{EditorView,Decoration,WidgetType,ViewPlugin,keymap}=modules.view,isolate=modules.commands?.isolateHistory;
  setLanguage(options.locale);
  const refresh=StateEffect.define(),full=isolate?[isolate.of('full')]:[];
  // One extension can serve many notes, so the callbacks also get the view.
  const inView=(view,more)=>({...options,...Object.fromEntries(['resolve','saveImage','saveFigure','pickImage','onAsset'].filter(k=>options[k]).map(k=>[k,(...a)=>options[k](...a,view)])),...more});
  // One editor per code block. It moves with its block and outlives redraws.
  class Slot {
    constructor(){this.box=null;this.editor=null;this.open=false;this.height=0}
    mount(view) {
      if(!this.box){
        this.box=view.dom.ownerDocument.createElement('div');this.box.className='orbfin-block';this.box.contentEditable='false';
        const at=()=>this.block;
        this.source=this.block.source;
        this.editor=createEditor(this.box,inView(view,{readOnly:!!options.readOnly||view.state.readOnly||!view.state.facet(EditorView.editable),language:this.block.language,source:this.source,
          onChange:s=>{this.source=s;const f=at();view.dispatch({changes:figureChange(view.state.doc.toString(),f,s),annotations:full,userEvent:'input.figure'})},
          onReplace:f=>{const b=at();view.dispatch({changes:figureChange(view.state.doc.toString(),b,f.source,f.language),annotations:full,userEvent:'input.figure'});pick(view,b.start)},
          onInsert:f=>insertFigure(view,f,at().end),
          onUndo:modules.commands&&(()=>modules.commands.undo(view)),onRedo:modules.commands&&(()=>modules.commands.redo(view)),
          onRemove:()=>{
            const f=at(),n=view.state.doc.length,gap=view.state.sliceDoc(f.end,f.end+2)==='\n\n'?2:1;
            view.dispatch({changes:{from:f.start,to:Math.min(n,f.end+gap)},annotations:full,userEvent:'delete.figure'});view.focus();
          },
          ...(options.sourceInNote===false?{}:{onToggleSource:()=>{this.open=!this.open;view.dispatch({effects:refresh.of(null)})},sourceShown:()=>this.open}),
          onLeave:()=>{const f=at();view.focus();view.dispatch({selection:{anchor:Math.min(view.state.doc.length,f.end+1)}})},
          onDraw:e=>{this.height=this.box.offsetHeight||this.height;view.requestMeasure();options.onDraw?.(e,view)}}));
        this.stop=new ResizeObserver(()=>view.requestMeasure());this.stop.observe(this.box);
      }
      return this.box;
    }
    destroy(){this.stop?.disconnect();this.editor?.destroy();this.box=null;this.editor=null}
  }
  class Figure_ extends WidgetType {
    constructor(slot){super();this.slot=slot}
    eq(o){return o.slot===this.slot}
    toDOM(view){const box=this.slot.mount(view);queueMicrotask(()=>this.slot.editor?.shade());return box}
    ignoreEvent(){return true}
    get estimatedHeight(){return this.slot.height||320}
  }
  // Blocks with the same text keep their editor. The rest pair up in order.
  function pairUp(state,old) {
    const blocks=options.showSource?.(state)?[]:findFigures(state.doc.toString()).filter(f=>f.language==='orbfin'||options.mermaid),left=[...old],slots=[];
    blocks.forEach((f,i)=>{const k=left.findIndex(s=>s&&s.block.language===f.language&&s.block.source===f.source);if(k>=0){slots[i]=left[k];left[k]=null}});
    blocks.forEach((f,i)=>{
      if(slots[i])return;
      const k=blocks.length===old.length&&left[i]?.block.language===f.language?i:left.findIndex(s=>s&&s.block.language===f.language&&blocks.length===old.length);
      slots[i]=k>=0?left[k]:new Slot();if(k>=0)left[k]=null;
    });
    blocks.forEach((f,i)=>{slots[i].block=f});
    const covers=s=>s.open?Decoration.widget({widget:new Figure_(s),block:true,side:1}).range(s.block.end):Decoration.replace({widget:new Figure_(s),block:true}).range(s.block.start,s.block.end);
    return {slots,gone:left.filter(Boolean),deco:Decoration.set(slots.map(covers)),closed:Decoration.set(slots.filter(s=>!s.open).map(s=>Decoration.mark({}).range(s.block.start,s.block.end)))};
  }
  const field=StateField.define({
    create:s=>pairUp(s,[]),
    update:(v,t)=>t.docChanged||t.effects.some(e=>e.is(refresh))||options.showSource&&options.showSource(t.state)!==options.showSource(t.startState)?pairUp(t.state,v.slots):v,
    provide:f=>[EditorView.decorations.from(f,v=>v.deco),EditorView.atomicRanges.of(w=>w.state.field(f).closed)]
  });
  const keeper=ViewPlugin.fromClass(class {
    constructor(view){this.view=view;this.slots=view.state.field(field).slots;editorFields.set(view,field)}
    update(u) {
      const now=u.state.field(field),was=u.startState.field(field,false);
      const locked=s=>!!options.readOnly||s.readOnly||!s.facet(EditorView.editable);
      if(locked(u.state)!==locked(u.startState))for(const s of now.slots)s.editor?.setReadOnly(locked(u.state));
      if(now===was)return;
      this.slots=now.slots;
      // Undo, typing and other editors change the text from outside.
      for(const s of now.slots)if(s.editor&&s.source!==s.block.source){s.source=s.block.source;queueMicrotask(()=>s.editor?.setSource(s.source))}
      for(const s of now.gone)queueMicrotask(()=>{if(!this.slots.includes(s))s.destroy()});
    }
    // The host may have removed the extension, and the field with it.
    destroy(){for(const s of this.slots)s.destroy()}
  });
  // Text typed at the edge of a closed block would break its fence, so the
  // cursor passes to the line before or after.
  const guard=EditorState.transactionFilter.of(t=>{
    if(!t.selection||t.docChanged)return t;
    const r=t.newSelection.main,s=r.empty&&t.startState.field(field).slots.find(s=>!s.open&&r.head>=s.block.start&&r.head<=s.block.end);
    if(!s)return t;
    const n=t.startState.doc.length,{start,end}=s.block,up=t.startState.selection.main.head>end;
    if(start===0&&end>=n)return t;
    return [t,{selection:{anchor:up&&start>0||end>=n?Math.max(0,start-1):end+1},sequential:true}];
  });
  // Delete next to a figure selects it first. A second press deletes it.
  const beside=back=>view=>{
    const r=view.state.selection.main,s=r.empty&&view.state.field(field).slots.find(s=>!s.open&&(back?r.head===s.block.end+1:r.head===s.block.start-1));
    if(!s?.editor)return false;
    s.editor.select(null);s.editor.focus();s.editor.say(T('The figure is selected. Press again to delete it.'));return true;
  };
  const picture=async(view,file,at)=>{
    const f=await figureFromImage(file,inView(view));
    if(f)insertFigure(view,f,at);
  };
  const events=EditorView.domEventHandlers({
    contextmenu(e,view) {
      if(options.menu===false||e.target.closest?.('.orbfin-editor')||!view.state.facet(EditorView.editable)||view.state.readOnly)return false;
      e.preventDefault();
      const at=view.posAtCoords({x:e.clientX,y:e.clientY},false),r=view.state.selection.main;
      if(r.empty||at<r.from||at>r.to)view.dispatch({selection:{anchor:at}});
      const more=options.menuItems?.(view)??[],items=[{label:T('Insert figure'),icon:'shapes',items:insertItems(inView(view,{onInsert:f=>insertFigure(view,f)}))}];
      menu.open(view.dom.ownerDocument,[...items,...(more.length?[{divider:true},...more]:[])],e.clientX,e.clientY,{back:()=>view.focus(),dark:options.theme==='dark'||options.theme!=='light'&&isDark(view.dom)});
      return true;
    },
    paste(e,view) {
      const f=options.pastePictures!==false&&pictureIn(e.clipboardData?.files);
      if(!f)return false;
      e.preventDefault();picture(view,f);return true;
    },
    drop(e,view) {
      const f=options.pastePictures!==false&&pictureIn(e.dataTransfer?.files);
      if(!f)return false;
      e.preventDefault();picture(view,f,view.posAtCoords({x:e.clientX,y:e.clientY},false));return true;
    }
  });
  return [field,keeper,guard,events,Prec.high(keymap.of([{key:'Backspace',run:beside(true)},{key:'Delete',run:beside(false)}]))];
  function insertFigure(view,f,at=view.state.selection.main.head) {
    const change=insertChange(view.state.doc.toString(),at,f);
    view.dispatch({changes:{from:change.from,to:change.to,insert:change.insert},annotations:full,userEvent:'input.figure'});
    pick(view,change.start);
  }
  // Select the figure that starts here, once it is on the page.
  function pick(view,start) {
    const slot=view.state.field(field).slots.find(s=>s.block.start===start),end=slot?slot.block.end:start;
    view.dispatch({selection:{anchor:Math.min(view.state.doc.length,end+1)},effects:EditorView.scrollIntoView(start,{y:'nearest',yMargin:60})});
    const show=()=>{if(slot?.editor){slot.editor.select(null);slot.editor.focus()}};
    // The widget appears with CodeMirror's next measurement.
    view.dom.ownerDocument.defaultView.requestAnimationFrame(()=>slot?.editor?slot.editor.ready.then(show):setTimeout(show,80));
  }
}
/** The figures of a view that uses codeMirror(): {start, end, language, source, editor}. */
function figuresIn(view){return (view.state.field(editorFields.get(view),false)?.slots??[]).map(s=>({...s.block,editor:s.editor}))}
/** Put a new figure at the cursor of any CodeMirror view. */
function insertInto(view,f,at=view.state.selection.main.head) {
  const {start,...change}=insertChange(view.state.doc.toString(),at,f);
  view.dispatch({changes:change,userEvent:'input.figure'});return start;
}
return Object.freeze({version:Orbfin.version,Orbfin,OrbfinMermaid,createEditor,editNote,codeMirror,insertItems,openInsertMenu,openMenu,insertInto,figuresIn,figureFromImage,pictureFigure,imageAsset,findFigures,figureChange,insertChange,codeName,samples:Object.freeze(samples),setLanguage});

})();
export default OrbfinEditor;
export const {version,Orbfin,OrbfinMermaid,createEditor,editNote,codeMirror,insertItems,openInsertMenu,openMenu,insertInto,figuresIn,figureFromImage,pictureFigure,imageAsset,findFigures,figureChange,insertChange,codeName,samples,setLanguage}=OrbfinEditor;
