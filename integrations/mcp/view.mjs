// The page that draws the figure of show_figure, inside a chat or on its own.
import {App} from '@modelcontextprotocol/ext-apps';
const main=document.querySelector('main'),alone=window.orbfinFigure;
let figure=null,theme='light',work=Promise.resolve();
const app=alone?null:new App({name:'orbfin',version:OrbfinEmbed.version});
async function draw() {
  if(!figure)return;
  mermaid.initialize({startOnLoad:false,theme:theme==='dark'?'dark':'default'});
  document.documentElement.dataset.theme=theme;
  const pre=document.createElement('pre'),code=pre.appendChild(document.createElement('code'));
  code.className='language-'+figure.language;code.textContent=figure.source;main.replaceChildren(pre);
  const [drawn]=await OrbfinEmbed.embed(main,{mermaid,assets:figure.assets});
  // A chat is narrow. A click shows the figure at its own size, to scroll.
  const svg=main.querySelector('svg'),wide=svg?.viewBox.baseVal?.width;
  main.classList.remove('large');
  if(wide)svg.addEventListener('click',()=>{svg.style.minWidth=main.classList.toggle('large')?Math.round(wide)+'px':''});
  main.dataset.drawn=drawn.error?'error':'yes';
  // Tell the model what only shows once the diagram is drawn, such as a note to a part that is not there.
  if(drawn.problems.length)await app?.updateModelContext({content:[{type:'text',text:'Problems in the figure: '+drawn.problems.map(p=>(p.line?'Line '+p.line+': ':'')+p.message).join(' / ')}]}).catch(()=>{});
}
const show=()=>{work=work.then(draw).catch(e=>{main.textContent=e.message})};
if(alone){figure=alone;show()}
else{
  // The chat makes the frame as high as the figure.
  document.documentElement.style.overflowY='hidden';
  let input={};
  app.ontoolinput=p=>{input=p.arguments??{}};
  app.ontoolresult=r=>{if(input.source&&!r.isError){figure={...input,assets:r._meta?.['orbfin/assets']};show()}};
  const look=c=>{if(c?.theme&&c.theme!==theme){theme=c.theme;show()}};
  app.onhostcontextchanged=look;
  await app.connect();look(app.getHostContext());
}
