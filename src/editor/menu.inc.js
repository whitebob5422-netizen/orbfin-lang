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
