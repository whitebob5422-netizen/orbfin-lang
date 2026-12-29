// A tool that shows figures inside an AI chat (MCP Apps). Where a chat cannot
// show them, the tool writes a page and returns a link to it.
// integrations/vscode/build.cjs bundles this file beside figure.html.
import {McpServer} from '@modelcontextprotocol/sdk/server/mcp.js';
import {StdioServerTransport} from '@modelcontextprotocol/sdk/server/stdio.js';
import {z} from 'zod';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import nodeAssets from '../../node/assets.cjs';
import embed from '../../dist/orbfin-embed.cjs';

const uri='ui://orbfin/figure.html',mimeType='text/html;profile=mcp-app',extension='io.modelcontextprotocol/ui';
const page=()=>fs.readFileSync(path.join(__dirname,'figure.html'),'utf8');
const server=new McpServer({name:'orbfin',version:embed.version});
server.registerTool('show_figure',{
  title:'Show a figure',
  description:'Show the user a diagram, an annotated photograph or a sketch inside the chat. Use it whenever a reply has a figure or would be clearer with one, instead of a code block. The orbfin skill explains the notation.',
  inputSchema:{
    language:z.enum(['mermaid','orbfin']).describe('mermaid for flows, sequences, states, classes, data and schedules. orbfin for photographs and sketches.'),
    source:z.string().min(1).max(100000).describe('The figure without its code fence. A Mermaid diagram takes notes as lines at its end: %% orbfin note1: note "text" labels ID color=red'),
    folder:z.string().optional().describe('For figures with pictures: the absolute path of the folder that the names in src start from.')
  },
  annotations:{readOnlyHint:true,openWorldHint:false},
  _meta:{ui:{resourceUri:uri}}
},async({language,source,folder})=>{
  const wrong=text=>({isError:true,content:[{type:'text',text}]}),problems=[];
  let assets={};
  if(embed.assetNames(source,language).length){
    if(!folder||!path.isAbsolute(folder))return wrong('This figure names pictures. Call the tool again with folder, the absolute path of the folder they are in.');
    let read;try{read=nodeAssets.loadAssets(source,{dir:folder,language})}catch{return wrong('The folder does not exist: '+folder)}
    if(read.problems.length)return wrong('Correct these pictures and call the tool again. '+read.problems.map(p=>p.message).join(' / '));
    assets=read.assets;
  }
  try{
    if(language==='orbfin')problems.push(...embed.Orbfin.describe(source,assets).warnings);
    else problems.push(...embed.OrbfinMermaid.parse(source).problems.map(p=>'Line '+p.line+': '+p.message));
  }catch(e){return wrong('The figure has an error. Correct it and call the tool again. '+e.message)}
  let text='The user sees the figure. Do not repeat its source.';
  if(!server.server.getClientCapabilities()?.extensions?.[extension]){
    const file=path.join(fs.mkdtempSync(path.join(os.tmpdir(),'orbfin-')),'figure.html');
    fs.writeFileSync(file,page().replace('/*FIGURE*/null',()=>JSON.stringify({language,source,assets}).replace(/</g,'\\u003c')));
    text='This chat cannot show figures. Give the user this link, which opens the figure in a browser: '+pathToFileURL(file);
  }
  if(problems.length)text+='\nCheck these lines: '+problems.join(' / ');
  // The page gets the figure from the input. The chat hands it _meta too and keeps that from the model, so
  // pictures cost no tokens. With structuredContent, VS Code would not pass the text on to the model.
  return {content:[{type:'text',text}],_meta:{'orbfin/assets':assets}};
});
server.registerResource('figure',uri,{mimeType},async()=>({contents:[{uri,mimeType,text:page(),_meta:{ui:{prefersBorder:true}}}]}));
await server.connect(new StdioServerTransport());
