// The colors of the presentation as a Mermaid theme. The map lets a slide keep
// the link to its theme, so the figure follows when the design is changed.
const rgb=h=>[0,2,4].map(i=>parseInt(h.slice(i,i+2),16)/255),hex=c=>c.map(v=>Math.round(Math.max(0,Math.min(1,v))*255).toString(16).padStart(2,'0')).join('').toUpperCase();
export function lighter(color,mod,off) {
  const c=rgb(color),max=Math.max(...c),min=Math.min(...c),l=(max+min)/2,d=max-min,s=d?d/(1-Math.abs(2*l-1)):0;
  const h=!d?0:max===c[0]?((c[1]-c[2])/d+6)%6:max===c[1]?(c[2]-c[0])/d+2:(c[0]-c[1])/d+4;
  const L=Math.min(1,l*mod+off),C=(1-Math.abs(2*L-1))*s,x=C*(1-Math.abs(h%2-1)),m=L-C/2;
  return hex([[C,x,0],[x,C,0],[0,C,x],[0,x,C],[x,0,C],[C,0,x]][Math.floor(h)%6].map(v=>v+m));
}
const dark=h=>{const [r,g,b]=rgb(h);return .2126*r+.7152*g+.0722*b<.4};
/** What a deck looks like, as {mermaid, map}. */
export function lookOf(t) {
  if(!t)return null;
  const night=dark(t.bg1),mix=night?[[.5,0],[.25,0]]:[[.2,.8],[.1,.9]],change=([mod,off])=>'<a:lumMod val="'+mod*100000+'"/>'+(off?'<a:lumOff val="'+off*100000+'"/>':'');
  const [fill,back]=mix.map(([m,o])=>lighter(t.accent1,m,o)),map=new Map([[fill,{name:'accent1',change:change(mix[0])}],[back,{name:'accent1',change:change(mix[1])}],[t.accent1,{name:'accent1'}],[t.bg1,{name:'bg1'}],[t.tx1,{name:'tx1'}]]);
  const c=v=>'#'+v,main=c(fill),line=c(t.accent1),ink=c(t.tx1),under=c(back);
  return {map,night,background:c(t.bg1),mermaid:{theme:'base',themeVariables:{darkMode:night,background:c(t.bg1),mainBkg:main,primaryColor:main,secondaryColor:under,tertiaryColor:under,primaryBorderColor:line,nodeBorder:line,clusterBkg:under,clusterBorder:line,
    lineColor:ink,primaryTextColor:ink,secondaryTextColor:ink,tertiaryTextColor:ink,textColor:ink,titleColor:ink}}};
}
