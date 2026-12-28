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
