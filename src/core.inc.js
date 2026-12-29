// Flat Orbfin model, text reader, placement and SVG renderer.
const Core = (() => {
  'use strict';
  /*@PALETTE@*/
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
  /*@ROUTING@*/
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
