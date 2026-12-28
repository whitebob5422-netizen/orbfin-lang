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
