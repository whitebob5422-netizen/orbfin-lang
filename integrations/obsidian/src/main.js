// Orbfin for Obsidian. In Live Preview the code blocks become figures that the
// mouse can edit. Reading view and PDF export show the same figures.
import * as state from '@codemirror/state';
import * as view from '@codemirror/view';
import * as commands from '@codemirror/commands';
import {Plugin,PluginSettingTab,Setting,Notice,MarkdownRenderChild,editorInfoField,editorLivePreviewField,addIcon,getLanguage,normalizePath} from 'obsidian';
import {codeMirror,createEditor,figureFromImage,figuresIn,imageAsset,insertChange,insertItems,openInsertMenu} from '../../../dist/orbfin-editor.mjs';
import {videoAt,videoItems,videoLinks} from '../../../note/video.mjs';

const words={
  ja:{insert:'図を挿入',annotate:'この画像に注釈を付ける',saved:'{0} に保存しました。',video:'動画の表示',mermaid:'Mermaid の図も Orbfin で表示する',mermaidMore:'オンにすると、Mermaid の図もマウスで編集でき、注釈や画像を付けられます。オフにすると、Obsidian 標準の表示に戻ります。'},
  en:{insert:'Insert figure',annotate:'Annotate this picture',saved:'Saved as {0}.',video:'Look of the video',mermaid:'Show Mermaid diagrams with Orbfin',mermaidMore:'When on, Mermaid diagrams can be edited with the mouse and take annotations and pictures. When off, Obsidian draws them.'}
};
const isPicture=f=>/^(png|jpe?g|webp)$/i.test(f?.extension??'');
const isDark=(doc=activeDocument)=>doc.body.classList.contains('theme-dark');

// The Orbfin icon in one color, in the 100 x 100 box that Obsidian gives an icon.
const logo='<path fill="currentColor" stroke="none" d="M71.2 45.6L72.9 41.1L75.0 36.9L77.2 33.4L79.4 30.5L82.1 28.1L84.4 26.9L86.5 26.6L88.9 27.1L89.1 26.8L88.5 26.0L84.1 21.9L78.6 17.9L72.5 14.7L66.2 12.1L59.2 10.1L53.5 9.1L47.3 8.9L41.7 9.6L38.1 10.5L34.0 11.9L30.6 13.5L27.4 15.4L24.4 17.6L21.1 20.5L18.6 23.2L16.0 26.7L14.0 29.8L12.2 33.8L10.9 37.3L10.0 40.9L9.3 45.2L9.1 48.9L9.2 52.6L9.8 56.9L11.3 62.3L14.4 65.0L17.7 67.2L21.1 69.1L24.6 70.5L27.6 71.5L30.6 72.2L36.6 72.8L42.6 72.5L48.9 71.3L45.1 70.9L41.2 69.7L37.6 67.9L34.3 65.4L31.6 62.3L29.5 58.9L28.1 55.1L27.4 51.1L27.4 47.0L28.1 43.3L29.5 39.5L31.6 36.0L34.3 33.0L37.6 30.5L41.2 28.7L45.1 27.5L49.4 27.1L53.7 27.5L57.8 28.8L61.7 30.8L64.8 33.4L67.6 36.7L68.9 38.8L69.9 41.0L70.7 43.3ZM89.7 48.2L89.4 44.2L88.7 40.3L87.6 36.5L86.3 33.0L84.9 34.0L83.3 35.8L81.8 37.9L80.3 40.5L78.0 45.7L76.7 49.4L75.3 54.1L74.5 55.8L73.2 57.1L71.5 58.0L69.7 58.3L68.4 58.3L67.2 60.5L65.7 62.6L66.3 63.8L66.6 65.0L66.7 66.8L66.4 68.1L65.2 70.2L64.3 71.1L62.7 72.1L57.3 75.0L52.1 77.0L46.2 78.4L40.6 79.1L35.0 79.1L29.4 78.4L23.8 77.0L18.2 74.8L20.5 77.3L22.7 79.4L25.4 81.5L27.8 83.2L33.1 86.0L35.8 87.1L39.1 88.1L44.9 89.2L48.4 89.5L51.4 89.4L57.2 88.7L60.6 87.9L63.4 87.0L68.8 84.5L71.8 82.7L74.2 80.9L76.4 79.0L78.9 76.6L82.6 72.0L84.4 69.0L85.8 66.4L87.9 60.9L88.8 57.5L89.3 54.6L89.6 51.2Z"/>';

export default class OrbfinPlugin extends Plugin {
  async onload() {
    this.locale=getLanguage().startsWith('ja')?'ja':'en';this.words=words[this.locale];
    this.settings={mermaid:true,...await this.loadData()};
    this.shown=new Set();this.pictures=new Map();this.extension=[];
    this.mermaid=lazyMermaid();
    this.configure();
    this.registerEditorExtension(this.extension);
    this.registerMarkdownCodeBlockProcessor('orbfin',(source,el,ctx)=>this.show('orbfin',source,el,ctx));
    // Before Obsidian's own processor, which would draw the block itself.
    this.registerMarkdownPostProcessor((el,ctx)=>{
      if(!this.settings.mermaid)return;
      return Promise.all([...el.querySelectorAll('pre>code.language-mermaid')].map(code=>{
        const box=createDiv('block-language-mermaid');code.parentElement.replaceWith(box);
        return this.show('mermaid',code.textContent.replace(/\n$/,''),box,ctx);
      }));
    },-100);
    this.registerEvent(this.app.workspace.on('editor-menu',(menu,editor)=>this.fillMenu(menu,editor)));
    // A right click on a shown picture opens Obsidian's menu for files instead.
    const watch=doc=>this.registerDomEvent(doc,'contextmenu',e=>{this.clicked=e.target},true);
    watch(activeDocument);this.registerEvent(this.app.workspace.on('window-open',w=>watch(w.doc)));
    this.registerEvent(this.app.workspace.on('file-menu',(menu,file,source)=>{
      const cm=source==='link-context-menu'&&isPicture(file)&&this.app.workspace.activeEditor?.editor?.cm;
      if(!cm||!cm.state.field(editorLivePreviewField,false)||!cm.contentDOM.contains(this.clicked))return;
      const found=this.pictureAt(cm,cm.posAtDOM(this.clicked));
      if(found?.file===file)this.offerAnnotation(menu,cm,found);
    }));
    let dark=isDark();
    this.registerEvent(this.app.workspace.on('css-change',()=>{if(dark!==isDark()){dark=isDark();this.redraw()}}));
    addIcon('orbfin',logo);
    this.addCommand({id:'insert-figure',name:this.words.insert,icon:'orbfin',editorCallback:editor=>{
      const cm=editor.cm,at=cm.coordsAtPos(cm.state.selection.main.head)??cm.dom.getBoundingClientRect();
      openInsertMenu({...this.insertOptions(cm),document:cm.dom.ownerDocument,x:at.left,y:at.bottom??at.top,onClose:()=>cm.focus()});
    }});
    this.addCommand({id:'annotate-picture',name:this.words.annotate,icon:'image',editorCheckCallback:(checking,editor)=>{
      const found=this.pictureAt(editor.cm);
      if(found&&!checking)this.annotate(editor.cm,found);
      return !!found;
    }});
    this.addSettingTab(new OrbfinSettings(this.app,this));
  }
  onunload(){for(const e of this.shown)e.destroy()}

  // ---- Options shared by every figure ----
  get common(){return {mermaid:this.settings.mermaid?this.mermaid:undefined,locale:this.locale,onMessage:t=>new Notice(t)}}
  configure() {
    const path=v=>v.state.field(editorInfoField,false)?.file?.path??'';
    this.extension.length=0;
    this.extension.push(state.Prec.highest(codeMirror({state,view,commands},{...this.common,
      menu:false,pastePictures:false,sourceInNote:false,
      showSource:s=>!s.field(editorLivePreviewField,false),
      resolve:(name,v)=>this.picture(name,path(v)),
      saveImage:(file,asset,v)=>this.savePicture(file,asset,path(v)),
      saveFigure:(file,v)=>this.saveFigure(file,path(v))
    })),state.Prec.highest(videoLinks({locale:this.locale,active:s=>!!s.field(editorLivePreviewField,false)})));
  }
  async setMermaid(on) {
    this.settings.mermaid=on;await this.saveData(this.settings);
    this.configure();this.app.workspace.updateOptions();
    this.app.workspace.iterateAllLeaves(l=>l.view.previewMode?.rerender?.(true));
  }
  redraw() {
    for(const e of this.shown)e.refresh();
    this.app.workspace.iterateAllLeaves(l=>{
      const cm=l.view.editor?.cm;
      if(cm)for(const f of figuresIn(cm))f.editor?.refresh();
    });
  }

  // ---- Reading view and PDF export ----
  async show(language,source,el,ctx) {
    // Figures are measured, so they need a place on the page before they enter the note.
    el.addClass('orbfin-shown');
    // PDF export is a separate page, light even when Obsidian is dark.
    const page=ctx.containerEl?.ownerDocument??activeDocument,place=page.body.createDiv('orbfin-measure'),child=new MarkdownRenderChild(el);
    const editor=createEditor(place,{...this.common,...(this.settings.mermaid&&{mermaid:this.mermaid.on(page)}),language,source,readOnly:true,document:page,resolve:name=>this.picture(name,ctx.sourcePath)});
    this.shown.add(editor);
    child.register(()=>{this.shown.delete(editor);editor.destroy();place.remove()});
    ctx.addChild(child);
    try{await editor.ready}finally{el.append(...place.childNodes);place.remove()}
    child.registerDomEvent(el,'click',e=>{
      const link=e.target.closest('.internal-link');
      if(link)this.app.workspace.openLinkText(link.textContent.trim(),ctx.sourcePath,e.ctrlKey||e.metaKey);
    });
  }

  // ---- Pictures in the vault ----
  find(name,from) {
    const {metadataCache,vault}=this.app,folder=from.split('/').slice(0,-1);
    const found=metadataCache.getFirstLinkpathDest(name,from);
    if(found)return found;
    for(const part of name.split('/'))if(part==='..')folder.pop();else if(part!=='.')folder.push(part);
    return vault.getFileByPath(normalizePath(folder.join('/')));
  }
  async picture(name,from) {
    const file=this.find(name,from);
    if(!isPicture(file))return null;
    const old=this.pictures.get(file.path);
    if(old?.time===file.stat.mtime)return old.asset;
    const asset=await imageAsset(new Blob([await this.app.vault.readBinary(file)]));
    this.pictures.set(file.path,{time:file.stat.mtime,asset});
    return asset;
  }
  async savePicture(file,asset,from) {
    const type=asset.url.match(/^data:image\/(\w+)/)[1],name=(file.name??'').replace(/\.\w+$/,'').replace(/[\\/:*?"<>|#^[\]]/g,' ').trim()||'figure';
    const path=await this.app.fileManager.getAvailablePathForAttachment(name+'.'+(type==='jpeg'?'jpg':type),from);
    const saved=await this.app.vault.createBinary(path,await file.arrayBuffer());
    return {name:this.app.metadataCache.fileToLinktext(saved,from),asset};
  }
  /** Keep a figure as a picture file beside the other attachments. */
  async saveFigure({name,url},from) {
    const [,stem,type]=name.match(/^(.*)\.(\w+)$/),note=from.split('/').pop().replace(/\.md$/,'');
    const path=await this.app.fileManager.getAvailablePathForAttachment((note?note+'-':'')+stem+'.'+type,from),bytes=Uint8Array.from(atob(url.split(',')[1]),c=>c.charCodeAt(0));
    await this.app.vault.createBinary(path,bytes.buffer);
    new Notice(this.words.saved.replace('{0}',path));
  }
  /** The embedded picture at the cursor, or the only one on its line. */
  pictureAt(cm,head=cm.state.selection.main.head) {
    const line=cm.state.doc.lineAt(head),from=cm.state.field(editorInfoField,false)?.file?.path??'';
    const all=[...line.text.matchAll(/!\[\[([^\]|#]+)[^\]]*\]\]|!\[[^\]]*\]\((?:<([^>]+)>|([^)\s]+))[^)]*\)/g)].map(m=>{
      let name=m[1]??m[2]??m[3];
      if(!m[1])try{name=decodeURIComponent(name)}catch{/* The name holds a plain % sign. */}
      return {start:line.from+m.index,end:line.from+m.index+m[0].length,file:this.find(name.trim(),from)};
    }).filter(p=>isPicture(p.file));
    const found=all.find(p=>head>=p.start&&head<=p.end)??(all.length===1?all[0]:null);
    return found&&{...found,from};
  }
  async annotate(cm,{start,end,file,from}) {
    const before=cm.state.doc,figure=await figureFromImage(new Blob([await this.app.vault.readBinary(file)]),{...this.common,saveImage:()=>this.app.metadataCache.fileToLinktext(file,from)});
    if(!figure||cm.state.doc!==before)return;
    // The figure takes the place of the picture. Other text on the line stays.
    const line=before.lineAt(start),alone=!before.sliceString(line.from,start).trim()&&!before.sliceString(end,line.to).trim();
    this.insert(cm,figure,alone?line.from:line.to,alone?{from:line.from,to:line.to}:null);
  }
  offerAnnotation(menu,cm,found) {
    menu.addItem(i=>i.setTitle(this.words.annotate).setIcon('image').setSection('insert').onClick(()=>this.annotate(cm,found)));
  }

  // ---- Inserting ----
  insert(cm,figure,at=cm.state.selection.main.head,old=null) {
    const text=cm.state.doc.toString(),{start,...change}=insertChange(old?text.slice(0,old.from)+text.slice(old.to):text,at,figure),window=cm.dom.ownerDocument.defaultView;
    cm.dispatch(...(old?[{changes:old}]:[]),{changes:change,sequential:true,annotations:commands.isolateHistory.of('full'),userEvent:'input.figure'});
    cm.dispatch({effects:view.EditorView.scrollIntoView(start,{y:'nearest',yMargin:60})});
    let left=20;
    const select=()=>{
      const editor=figuresIn(cm).find(f=>f.start===start)?.editor;
      if(editor)editor.ready.then(()=>editor.focus());else if(left--)window.setTimeout(select,50);
    };
    select();
  }
  insertOptions(cm) {
    const from=cm.state.field(editorInfoField,false)?.file?.path??'';
    return {...this.common,saveImage:(file,asset)=>this.savePicture(file,asset,from),onInsert:f=>this.insert(cm,f)};
  }
  fillMenu(menu,editor) {
    const cm=editor.cm;
    if(!cm)return;
    const found=this.pictureAt(cm);
    if(found)this.offerAnnotation(menu,cm,found);
    const video=videoAt(cm.state,cm.state.selection.main.head);
    const fill=(menu,items)=>{
      for(const it of items)if(it.divider)menu.addSeparator();else menu.addItem(i=>{
        i.setTitle(it.label);if(it.on)i.setChecked(true);
        if(it.items)fill(i.setSubmenu(),it.items);else i.onClick(it.run);
      });
    };
    // Submenus are not in the published interface of Obsidian.
    if(video)menu.addItem(i=>{
      i.setTitle(this.words.video).setIcon('video').setSection('insert');
      if(i.setSubmenu)fill(i.setSubmenu(),videoItems(cm,video));
    });
    menu.addItem(i=>{
      i.setTitle(this.words.insert).setIcon('orbfin').setSection('insert');
      if(i.setSubmenu)fill(i.setSubmenu(),insertItems({...this.insertOptions(cm),previews:false}));
      else i.onClick(()=>this.app.commands.executeCommandById(this.manifest.id+':insert-figure'));
    });
  }
}

class OrbfinSettings extends PluginSettingTab {
  constructor(app,plugin){super(app,plugin);this.plugin=plugin}
  // Obsidian 1.13 and later draw the settings from this list, and find them in
  // their search. Older ones call display().
  getSettingDefinitions() {
    const {mermaid:name,mermaidMore:desc}=this.plugin.words;
    return [{name,desc,control:{type:'toggle',key:'mermaid',defaultValue:true}}];
  }
  setControlValue(key,value){return key==='mermaid'?this.plugin.setMermaid(value):undefined}
  display() {
    this.containerEl.empty();
    new Setting(this.containerEl).setName(this.plugin.words.mermaid).setDesc(this.plugin.words.mermaidMore)
      .addToggle(t=>t.setValue(this.plugin.settings.mermaid).onChange(on=>this.plugin.setMermaid(on)));
  }
}

// Mermaid is large, so it starts with the first diagram. Obsidian's own
// window.mermaid is a different renderer and stays as it is.
function lazyMermaid() {
  let loaded=null,was=null;
  const on=page=>({on,async render(id,source) {
    const mermaid=(await (loaded??=import('mermaid'))).default,dark=isDark(page);
    if(dark!==was){was=dark;mermaid.initialize({startOnLoad:false,suppressErrorRendering:true,theme:dark?'dark':'default'})}
    return mermaid.render(id,source);
  }});
  return on(activeDocument);
}
