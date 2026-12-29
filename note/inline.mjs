// The words of a table cell, with their marks turned into looks.
const marks=[
  [/^`([^`]+)`/,'code'],[/^\*\*(.+?)\*\*/,'strong'],[/^__(.+?)__/,'strong'],[/^\*([^*\s][^*]*)\*/,'em'],[/^_([^_\s][^_]*)_(?!\w)/,'em'],[/^~~(.+?)~~/,'s']
];
export function inline(s) {
  const out=document.createDocumentFragment();let text='';
  const add=node=>{if(text)out.append(text);text='';if(node)out.append(node)};
  next:for(let i=0;i<s.length;){
    const rest=s.slice(i);
    if(rest[0]==='\\'&&/[!-/:-@[-`{-~]/.test(rest[1]??'')){text+=rest[1];i+=2;continue}
    let m=rest.match(/^<br\s*\/?>/i);
    if(m){add(document.createElement('br'));i+=m[0].length;continue}
    m=rest.match(/^\[([^\]]+)\]\(\s*(?:<([^>]+)>|([^\s)]+))[^)]*\)/);
    if(m){const a=document.createElement('span');a.className='note-link';a.dataset.href=m[2]??m[3];a.append(inline(m[1]));add(a);i+=m[0].length;continue}
    if(!/\w/.test(s[i-1]??'')||s[i]!=='_')for(const [re,tag] of marks)if(m=rest.match(re)){
      const el=document.createElement(tag);el.append(tag==='code'?m[1].replaceAll('\\|','|'):inline(m[1]));add(el);i+=m[0].length;continue next;
    }
    text+=s[i++];
  }
  add();return out;
}
