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
