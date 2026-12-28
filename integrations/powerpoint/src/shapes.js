// Turn a scene into the shapes of a slide (DrawingML). Lines that join two
// parts become connectors that stay attached when a part is moved.
import {flatten,turn} from './scene.js';
const EMU=12700; // for one point
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'})[c]).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g,'');
export {esc};
const int=v=>Math.round(v);
const srgb=({hex,alpha=1},theme)=>{
  const named=theme?.get(hex),inner=(named?.change??'')+(alpha<.995?'<a:alpha val="'+int(alpha*100000)+'"/>':''),[tag,val]=named?['schemeClr',named.name]:['srgbClr',hex];
  return '<a:'+tag+' val="'+val+'"'+(inner?'>'+inner+'</a:'+tag+'>':'/>');
};
const xfrm=(tag,b,angle=0,h=false,v=false,more='')=>'<'+tag+(angle?' rot="'+int(((angle%360)+360)%360*60000)+'"':'')+(h?' flipH="1"':'')+(v?' flipV="1"':'')+'><a:off x="'+int(b.x)+'" y="'+int(b.y)+'"/><a:ext cx="'+Math.max(0,int(b.w))+'" cy="'+Math.max(0,int(b.h))+'"/>'+more+'</'+tag+'>';

function geometry(path,b,extra=[]) {
  const p=([x,y])=>'<a:pt x="'+int(x-b.x)+'" y="'+int(y-b.y)+'"/>',tag={M:'moveTo',L:'lnTo',C:'cubicBezTo'};
  // The sites are in the order of a rectangle: top, left, bottom, right.
  // Others follow as shares of the size, so they stay in place in a resize.
  const side=([x,y])=>{const d=[y,x,1-y,1-x];return ['16200000','10800000','5400000','0'][d.indexOf(Math.min(...d))]};
  const guides=extra.map(([x,y],i)=>'<a:gd name="sx'+i+'" fmla="*/ w '+int(x*100000)+' 100000"/><a:gd name="sy'+i+'" fmla="*/ h '+int(y*100000)+' 100000"/>').join('');
  const sites=[['16200000','hc','t'],['10800000','l','vc'],['5400000','hc','b'],['0','r','vc'],...extra.map((e,i)=>[side(e),'sx'+i,'sy'+i])].map(([a,x,y])=>'<a:cxn ang="'+a+'"><a:pos x="'+x+'" y="'+y+'"/></a:cxn>').join('');
  return '<a:custGeom><a:avLst/>'+(guides?'<a:gdLst>'+guides+'</a:gdLst>':'<a:gdLst/>')+'<a:ahLst/><a:cxnLst>'+sites+'</a:cxnLst><a:rect l="0" t="0" r="r" b="b"/><a:pathLst><a:path w="'+Math.max(0,int(b.w))+'" h="'+Math.max(0,int(b.h))+'">'+
    path.map(([op,...q])=>op==='Z'?'<a:close/>':'<a:'+tag[op]+'>'+q.map(p).join('')+'</a:'+tag[op]+'>').join('')+'</a:path></a:pathLst></a:custGeom>';
}
const preset=(name,values={})=>{const g=Object.entries(values).map(([k,v])=>'<a:gd name="'+k+'" fmla="val '+int(v)+'"/>').join('');return '<a:prstGeom prst="'+name+'">'+(g?'<a:avLst>'+g+'</a:avLst>':'<a:avLst/>')+'</a:prstGeom>'};

// ---- Connectors ----
const gapTo=(p,line)=>{
  let best=Infinity;
  for(let i=1;i<line.length;i++){
    const [a,b]=[line[i-1],line[i]],l=(b[0]-a[0])**2+(b[1]-a[1])**2,t=l?Math.max(0,Math.min(1,((p[0]-a[0])*(b[0]-a[0])+(p[1]-a[1])*(b[1]-a[1]))/l)):0;
    best=Math.min(best,Math.hypot(p[0]-a[0]-t*(b[0]-a[0]),p[1]-a[1]-t*(b[1]-a[1])));
  }
  return best;
};
const apart=(a,b)=>Math.max(...a.map(p=>gapTo(p,b)),...b.map(p=>gapTo(p,a)));
/** The connector of a slide that follows a path, or null when none does. */
export function connectorFor(path,tolerance=3.5) {
  const points=flatten(path),a=points[0],b=points.at(-1),dx=b[0]-a[0],dy=b[1]-a[1];
  if(apart(points,[a,b])<Math.min(1.2,tolerance))return {name:'straightConnector1',box:{x:Math.min(a[0],b[0]),y:Math.min(a[1],b[1]),w:Math.abs(dx),h:Math.abs(dy)},angle:0,h:dx<0,v:dy<0};
  const center=[(a[0]+b[0])/2,(a[1]+b[1])/2];let best=null;
  for(const angle of [0,90]){
    // Turned by 90 degrees, x of the connector runs down and y runs left.
    const [w,h,H,V]=angle?[Math.abs(dy),Math.abs(dx),dy<0,dx>0]:[Math.abs(dx),Math.abs(dy),dx<0,dy<0];
    if(w<1||h<1)continue;
    const local=points.map(p=>{const [x,y]=turn(p,-angle,center);return [(x-center[0])*(H?-1:1)+w/2,(y-center[1])*(V?-1:1)+h/2]});
    const box={x:center[0]-w/2,y:center[1]-h/2,w,h},half=local.findIndex(p=>p[1]>=h/2),q=local[Math.max(1,half)],o=local[Math.max(0,half-1)];
    const m=o[0]+(q[0]-o[0])*((h/2-o[1])/((q[1]-o[1])||1)),bend=[[0,0],[m,0],[m,h],[w,h]];
    const curve=flatten([['M',[0,0]],['C',[m/2,0],[m,h/4],[m,h/2]],['C',[m,h*3/4],[(w+m)/2,h],[w,h]]],16);
    for(const [name,line,adj,limit] of [['bentConnector2',[[0,0],[w,0],[w,h]],null,tolerance],['bentConnector3',bend,m/w,tolerance],['curvedConnector3',curve,m/w,tolerance*1.6]]){
      if(adj!==null&&Math.abs(adj)>20)continue;
      const d=apart(local,line)/limit;
      if(d<=1&&(!best||d<best.d-.05))best={d,name,box,angle,h:H,v:V,adj};
    }
  }
  return best;
}
// An ellipse has eight sites, and the four middles are every second one.
const site=(shape,i)=>shape.preset==='ellipse'&&!shape.sites?i*2:i;

/**
 * The figure as one group.
 *   at      {x, y, scale} in points on the slide
 *   id      the id of the group
 *   first   the first free id for its pieces
 *   image   gives the relationship id for a picture item
 *   data    XML that goes into the properties of the group
 */
export function groupXML(scene,{at,id,first=id+1,name,alt='',image,data='',theme=null,tolerance}) {
  const k=at.scale*EMU,ids=new Map();let next=first;
  const X=x=>(x-scene.box.x)*k+at.x*EMU,Y=y=>(y-scene.box.y)*k+at.y*EMU,place=b=>({x:X(b.x),y:Y(b.y),w:b.w*k,h:b.h*k});
  const outer={x:at.x*EMU,y:at.y*EMU,w:scene.box.w*k,h:scene.box.h*k};
  for(const t of scene.items)ids.set(t,next++);
  const paint=f=>!f?'<a:noFill/>':f.gradient?'<a:gradFill rotWithShape="1"><a:gsLst>'+f.gradient.stops.map(s=>'<a:gs pos="'+int(s.at*100000)+'">'+srgb(s.color,theme)+'</a:gs>').join('')+'</a:gsLst><a:lin ang="'+int(f.gradient.angle*60000)+'" scaled="0"/></a:gradFill>':'<a:solidFill>'+srgb(f,theme)+'</a:solidFill>';
  const line=t=>{
    if(!t.stroke)return '<a:ln><a:noFill/></a:ln>';
    const on=t.dash?t.dash[0]/t.width:0,dash=!t.dash?'':'<a:prstDash val="'+(on<1.3?'sysDot':on<3.5?'sysDash':'dash')+'"/>';
    // Heads grow with the line, but not below that of a line of 2 points.
    const size=v=>(v=v*at.scale/Math.max(2,t.width*at.scale))<2.6?'sm':v<4?'med':'lg',head=(tag,h)=>h?'<a:'+tag+' type="'+h.kind+'" w="'+size(h.wide)+'" len="'+size(h.long)+'"/>':'';
    return '<a:ln w="'+int(t.width*k)+'"'+(t.round&&!t.dash?' cap="rnd"':'')+'>'+paint(t.stroke)+dash+'<a:round/>'+head('headEnd',t.start)+head('tailEnd',t.end)+'</a:ln>';
  };
  // The typeface is left out, so the words take the one of the presentation.
  const words=(t,center=true)=>{
    const same=t.gap?'<a:lnSpc><a:spcPts val="'+int(t.gap*at.scale*100)+'"/></a:lnSpc>':'';
    return t.lines.map(runs=>'<a:p><a:pPr algn="'+({left:'l',right:'r',center:'ctr'})[center?'center':t.align]+'">'+(t.lines.length>1?same:'')+'</a:pPr>'+runs.map(r=>
      '<a:r><a:rPr lang="'+(/[\u3040-\u30ff\u3400-\u9fff]/.test(r.text)?'ja-JP':'en-US')+'" sz="'+Math.max(100,int(r.size*at.scale*100))+'"'+(r.bold?' b="1"':' b="0"')+(r.italic?' i="1"':'')+(r.underline?' u="sng"':'')+(r.strike?' strike="sngStrike"':'')+' dirty="0"><a:solidFill>'+srgb(r.color,theme)+'</a:solidFill>'+(r.mono?'<a:latin typeface="Consolas"/>':'')+'</a:rPr><a:t>'+esc(r.text)+'</a:t></a:r>').join('')+'</a:p>').join('');
  };
  const body=(t,shift=0)=>'<p:txBody><a:bodyPr wrap="none" lIns="0" tIns="'+int(Math.max(0,2*shift*k))+'" rIns="0" bIns="'+int(Math.max(0,-2*shift*k))+'" rtlCol="0" anchor="ctr"><a:noAutofit/></a:bodyPr><a:lstStyle/>'+t+'</p:txBody>';
  const label=t=>t.text?t.text.lines.map(l=>l.map(r=>r.text).join('')).join(' '):'';
  const draw=t=>{
    const n=ids.get(t),named=(word,more='')=>'<p:cNvPr id="'+n+'" name="'+esc(word+' '+n)+'"'+more+'/>';
    if(t.type==='text'){
      const b=place(t.box),slack=t.size*k*.3;
      // Room for another typeface, on the side where the words can grow.
      b.w+=slack;if(t.align==='center')b.x-=slack/2;else if(t.align==='right')b.x-=slack;
      return '<p:sp><p:nvSpPr>'+named('Text')+'<p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr><p:spPr>'+xfrm('a:xfrm',b,t.angle)+preset('rect')+'<a:noFill/></p:spPr>'+body(words(t,false))+'</p:sp>';
    }
    if(t.type==='picture'){
      const c=t.crop?.map(v=>int(v*100000));
      return '<p:pic><p:nvPicPr>'+named('Picture')+'<p:cNvPicPr><a:picLocks noChangeAspect="1"/></p:cNvPicPr><p:nvPr/></p:nvPicPr><p:blipFill><a:blip r:embed="'+image(t)+'">'+(t.alpha<.995?'<a:alphaModFix amt="'+int(t.alpha*100000)+'"/>':'')+'</a:blip>'+(c?'<a:srcRect l="'+c[0]+'" t="'+c[1]+'" r="'+c[2]+'" b="'+c[3]+'"/>':'')+'<a:stretch><a:fillRect/></a:stretch></p:blipFill><p:spPr>'+
        xfrm('a:xfrm',place(t.box),t.angle)+(t.preset==='roundRect'?preset('roundRect',{adj:Math.min(.5,t.radius/Math.min(t.box.w,t.box.h))*100000}):preset(t.preset??'rect'))+'</p:spPr></p:pic>';
    }
    if(t.type==='line'){
      const c=t.width>16?null:connectorFor(t.path,tolerance);
      if(c){
        const ends=[[t.from,'stCxn',t.fromSite],[t.to,'endCxn',t.toSite]].map(([s,tag,i])=>s?'<a:'+tag+' id="'+ids.get(s)+'" idx="'+site(s,i)+'"/>':'').join('');
        return '<p:cxnSp><p:nvCxnSpPr>'+named('Connector')+(ends?'<p:cNvCxnSpPr>'+ends+'</p:cNvCxnSpPr>':'<p:cNvCxnSpPr/>')+'<p:nvPr/></p:nvCxnSpPr><p:spPr>'+xfrm('a:xfrm',place(c.box),c.angle,c.h,c.v)+
          preset(c.name,c.adj==null?{}:{adj1:c.adj*100000})+line(t)+'</p:spPr></p:cxnSp>';
      }
      const p=flatten(t.path),x=p.map(q=>q[0]),y=p.map(q=>q[1]),b={x:Math.min(...x),y:Math.min(...y)};
      b.w=Math.max(...x)-b.x;b.h=Math.max(...y)-b.y;
      return '<p:sp><p:nvSpPr>'+named('Line')+'<p:cNvSpPr/><p:nvPr/></p:nvSpPr><p:spPr>'+xfrm('a:xfrm',place(b))+geometry(t.path.map(([op,...q])=>[op,...q.map(v=>[X(v[0]),Y(v[1])])]),place(b))+'<a:noFill/>'+line(t)+'</p:spPr></p:sp>';
    }
    const b=place(t.box),shape=t.sites?geometry(t.path.map(([op,...q])=>[op,...q.map(v=>[X(v[0]),Y(v[1])])]),b,t.sites):t.preset==='roundRect'?preset('roundRect',{adj:Math.min(.5,t.radius/Math.min(t.box.w,t.box.h))*100000}):t.preset?preset(t.preset):geometry(t.path.map(([op,...q])=>[op,...q.map(v=>[X(v[0]),Y(v[1])])]),b);
    return '<p:sp><p:nvSpPr>'+named(label(t).slice(0,60)||'Shape')+'<p:cNvSpPr/><p:nvPr/></p:nvSpPr><p:spPr>'+xfrm('a:xfrm',b,t.angle)+shape+paint(t.fill)+line(t)+'</p:spPr>'+body(t.text?words(t.text):'<a:p><a:endParaRPr lang="ja-JP" dirty="0"/></a:p>',t.text?.shift)+'</p:sp>';
  };
  const group=(n,title,more,b,inner,own='')=>'<p:grpSp><p:nvGrpSpPr><p:cNvPr id="'+n+'" name="'+esc(title)+'"'+more+'/><p:cNvGrpSpPr/>'+(own?'<p:nvPr>'+own+'</p:nvPr>':'<p:nvPr/>')+'</p:nvGrpSpPr><p:grpSpPr>'+
    xfrm('a:xfrm',b,0,false,false,'<a:chOff x="'+int(b.x)+'" y="'+int(b.y)+'"/><a:chExt cx="'+int(b.w)+'" cy="'+int(b.h)+'"/>')+'</p:grpSpPr>'+inner+'</p:grpSp>';
  // The pieces of one part move together: a class with its rows, for example.
  let xml='';
  for(let i=0;i<scene.items.length;){
    const t=scene.items[i];let j=i+1;
    while(t.part&&scene.items[j]?.part===t.part)j++;
    if(j-i<2){xml+=draw(t);i=j;continue}
    const own=scene.items.slice(i,j),p=own.flatMap(q=>q.type==='line'?flatten(q.path):[[q.box.x,q.box.y],[q.box.x+q.box.w,q.box.y+q.box.h]]),x=p.map(v=>v[0]),y=p.map(v=>v[1]),l=Math.min(...x),u=Math.min(...y);
    const n=next++;
    xml+=group(n,'Part '+n,'',place({x:l,y:u,w:Math.max(...x)-l,h:Math.max(...y)-u}),own.map(draw).join(''));i=j;
  }
  return {xml:group(id,name,alt?' descr="'+esc(alt)+'"':'',outer,xml,data),next};
}

/** The same scene as plain SVG, which every version of PowerPoint can read. */
export function flatSVG(scene,images) {
  const f=v=>+v.toFixed(2),{box}=scene,pad=2,v=[box.x-pad,box.y-pad,box.w+2*pad,box.h+2*pad].map(f);let defs='',n=0;
  const paint=(name,p)=>{
    if(!p)return ' '+name+'="none"';
    if(p.gradient){
      const id='g'+n++,a=p.gradient.angle*Math.PI/180,c=Math.cos(a)/2,s=Math.sin(a)/2;
      defs+='<linearGradient id="'+id+'" x1="'+f(.5-c)+'" y1="'+f(.5-s)+'" x2="'+f(.5+c)+'" y2="'+f(.5+s)+'">'+p.gradient.stops.map(q=>'<stop offset="'+q.at+'" stop-color="#'+q.color.hex+'" stop-opacity="'+f(q.color.alpha)+'"/>').join('')+'</linearGradient>';
      return ' '+name+'="url(#'+id+')"';
    }
    return ' '+name+'="#'+p.hex+'"'+(p.alpha<.995?' '+name+'-opacity="'+f(p.alpha)+'"':'');
  };
  const d=path=>path.map(([op,...q])=>op+q.map(p=>p.map(f).join(' ')).join(' ')).join('');
  const spin=t=>t.angle?' transform="rotate('+t.angle+' '+f(t.box.x+t.box.w/2)+' '+f(t.box.y+t.box.h/2)+')"':'';
  const head=(l,end)=>{
    const h=l[end];
    if(!h)return '';
    const p=flatten(l.path),all=end==='end'?p.reverse():p,q=all.find(v=>Math.hypot(v[0]-all[0][0],v[1]-all[0][1])>1)??all[0],a=Math.atan2(all[0][1]-q[1],all[0][0]-q[0]),L=h.long,W=h.wide/2;
    const at=(x,y)=>f(all[0][0]+x*Math.cos(a)-y*Math.sin(a))+','+f(all[0][1]+x*Math.sin(a)+y*Math.cos(a));
    if(h.kind==='arrow')return '<polyline fill="none"'+paint('stroke',l.stroke)+' stroke-width="'+f(l.width)+'" points="'+[at(-L,W),at(0,0),at(-L,-W)].join(' ')+'"/>';
    return '<polygon'+paint('fill',l.stroke)+' points="'+[at(0,0),at(-L,W),...(h.kind==='stealth'?[at(-L*.6,0)]:[]),at(-L,-W)].join(' ')+'"/>';
  };
  // The line stops under its arrowhead, or its round end would show.
  const shorten=l=>{
    const path=l.path.map(c=>[...c]);
    for(const [end,i] of [['start',0],['end',path.length-1]])if(l[end]&&l[end].kind!=='arrow'){
      const c=path[i],k=c.length-1,p=c[k],o=end==='end'?path[i][0]==='C'?path[i][2]:path[i-1].at(-1):path[1][1],len=Math.hypot(p[0]-o[0],p[1]-o[1]),cut=Math.min(l[end].long*.6,len*.9);
      if(len)c[k]=[p[0]+(o[0]-p[0])*cut/len,p[1]+(o[1]-p[1])*cut/len];
    }
    return path;
  };
  const words=(t,box=t.box)=>{
    const x=t.align==='left'?box.x:t.align==='right'?box.x+box.w:box.x+box.w/2,cy=t.box.y+t.box.h/2;
    return '<g'+spin({angle:t.angle,box:t.box})+' font-family="Yu Gothic, Hiragino Sans, Noto Sans CJK JP, Arial, sans-serif" text-anchor="'+({left:'start',right:'end',center:'middle'})[t.align]+'">'+t.lines.map((runs,i)=>'<text xml:space="preserve" x="'+f(x)+'" y="'+f(cy+(i-(t.lines.length-1)/2)*t.gap+t.size*.35)+'">'+runs.map(r=>
      '<tspan font-size="'+f(r.size)+'"'+(r.bold?' font-weight="bold"':'')+(r.italic?' font-style="italic"':'')+(r.underline?' text-decoration="underline"':r.strike?' text-decoration="line-through"':'')+paint('fill',r.color)+'>'+esc(r.text)+'</tspan>').join('')+'</text>').join('')+'</g>';
  };
  const out=scene.items.map(t=>{
    const stroke=()=>paint('stroke',t.stroke)+(t.stroke?' stroke-width="'+f(t.width)+'"'+(t.dash?' stroke-dasharray="'+t.dash.map(f).join(' ')+'"':'')+' stroke-linejoin="round"'+(t.round&&!t.dash?' stroke-linecap="round"':''):'');
    if(t.type==='text')return words(t);
    if(t.type==='line')return '<path d="'+d(shorten(t))+'" fill="none"'+stroke()+'/>'+head(t,'start')+head(t,'end');
    if(t.type==='picture'){
      const b=t.box,id='c'+n++,whole=t.whole?(()=>{const [l,u]=t.crop,w=t.whole.w,h=t.whole.h;return {x:b.x-l*w,y:b.y-u*h,w,h}})():b;
      if(t.preset)defs+='<clipPath id="'+id+'">'+(t.preset==='ellipse'?'<ellipse cx="'+f(b.x+b.w/2)+'" cy="'+f(b.y+b.h/2)+'" rx="'+f(b.w/2)+'" ry="'+f(b.h/2)+'"/>':'<rect x="'+f(b.x)+'" y="'+f(b.y)+'" width="'+f(b.w)+'" height="'+f(b.h)+'" rx="'+f(t.radius??0)+'"/>')+'</clipPath>';
      return '<g'+spin(t)+(t.preset?' clip-path="url(#'+id+')"':'')+(t.alpha<.995?' opacity="'+f(t.alpha)+'"':'')+'><image x="'+f(whole.x)+'" y="'+f(whole.y)+'" width="'+f(whole.w)+'" height="'+f(whole.h)+'" preserveAspectRatio="none" xlink:href="'+images.get(t.url).url+'"/></g>';
    }
    return '<path d="'+d(t.path)+'"'+paint('fill',t.fill)+stroke()+spin(t)+'/>'+(t.text?words(t.text):'');
  }).join('');
  return {svg:'<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="'+v.join(' ')+'" width="'+v[2]+'" height="'+v[3]+'">'+(defs?'<defs>'+defs+'</defs>':'')+out+'</svg>',w:v[2],h:v[3]};
}
