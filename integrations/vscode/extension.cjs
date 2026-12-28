// VS Code draws Mermaid by itself since 1.121. This extension adds orbfin
// blocks, and hands the preview the images that %% orbfin lines name.
'use strict';
const path=require('node:path');
const vscode=require('vscode');
const {markdownIt,assetNames,annotated}=require('./lib/dist/orbfin-embed.cjs');
const {loadAssets}=require('./lib/node/assets.cjs');

// A document may use the images of its workspace, or of its own folder when
// it is opened on its own.
function load(source,env,language) {
  const uri=env?.currentDocument;
  if(uri?.scheme!=='file')return {};
  const folder=vscode.workspace.getWorkspaceFolder(uri);
  const dir=path.dirname(uri.fsPath);
  try{return loadAssets(source,{dir,root:folder?.uri.scheme==='file'?folder.uri.fsPath:dir,language}).assets}
  catch{return {}}
}
// VS Code names the document only while rendering, not while parsing. Leave a
// token for the sources, and read their images when it is rendered.
function mermaidAssets(md) {
  md.core.ruler.push('orbfin_assets',state=>{
    const sources=state.tokens.filter(t=>t.type==='fence'&&/^mermaid\b/i.test(t.info.trim())&&annotated(t.content)&&assetNames(t.content,'mermaid').length).map(t=>t.content);
    if(!sources.length)return;
    const token=new state.Token('orbfin_assets','',0);
    token.meta={sources};
    state.tokens.push(token);
  });
  md.renderer.rules.orbfin_assets=(tokens,i,options,env)=>{
    const assets=Object.assign({},...tokens[i].meta.sources.map(s=>load(s,env,'mermaid')));
    return '<div id="orbfin-assets" hidden data-assets="'+md.utils.escapeHtml(JSON.stringify(assets))+'"></div>\n';
  };
}
exports.activate=()=>({
  extendMarkdownIt:md=>md.use(markdownIt,{assets:(source,env)=>load(source,env,'orbfin')}).use(mermaidAssets)
});
