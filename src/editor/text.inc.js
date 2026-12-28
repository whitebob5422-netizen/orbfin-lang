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
