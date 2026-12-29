// The language of everything that this extension shows itself. The menus and
// command names in package.json belong to VS Code and follow its own language.
'use strict';
const vscode=require('vscode');
const words=require('../l10n/bundle.l10n.ja.json');

function japanese() {
  const chosen=vscode.workspace.getConfiguration('orbfin').get('language');
  return chosen==='ja'||chosen!=='en'&&/^ja\b/i.test(vscode.env.language);
}
const t=(text,...values)=>(japanese()?words[text]??text:text).replace(/\{(\d)\}/g,(_,i)=>values[i]);
module.exports={japanese,t};
