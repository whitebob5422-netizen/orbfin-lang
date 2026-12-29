// An extension for CodeMirror 6. The host passes its own modules, because a
// second copy of CodeMirror in the page would not work with the first.
//   extensions: [codeMirror({state, view, commands}, {mermaid, resolve})]
const editorFields=new WeakMap();
function codeMirror(modules,options={}) {
  const {StateField,StateEffect,EditorState,Prec}=modules.state,{EditorView,Decoration,WidgetType,ViewPlugin,keymap}=modules.view,isolate=modules.commands?.isolateHistory;
  setLanguage(options.locale);
  const refresh=StateEffect.define(),full=isolate?[isolate.of('full')]:[];
  // One extension can serve many notes, so the callbacks also get the view.
  const inView=(view,more)=>({...options,...Object.fromEntries(['resolve','saveImage','pickImage','onAsset'].filter(k=>options[k]).map(k=>[k,(...a)=>options[k](...a,view)])),...more});
  // One editor per code block. It moves with its block and outlives redraws.
  class Slot {
    constructor(){this.box=null;this.editor=null;this.open=false;this.height=0}
    mount(view) {
      if(!this.box){
        this.box=view.dom.ownerDocument.createElement('div');this.box.className='orbfin-block';this.box.contentEditable='false';
        const at=()=>this.block;
        this.source=this.block.source;
        this.editor=createEditor(this.box,inView(view,{readOnly:!!options.readOnly||view.state.readOnly||!view.state.facet(EditorView.editable),language:this.block.language,source:this.source,
          onChange:s=>{this.source=s;const f=at();view.dispatch({changes:figureChange(view.state.doc.toString(),f,s),annotations:full,userEvent:'input.figure'})},
          onReplace:f=>{const b=at();view.dispatch({changes:figureChange(view.state.doc.toString(),b,f.source,f.language),annotations:full,userEvent:'input.figure'});pick(view,b.start)},
          onInsert:f=>insertFigure(view,f,at().end),
          onUndo:modules.commands&&(()=>modules.commands.undo(view)),onRedo:modules.commands&&(()=>modules.commands.redo(view)),
          onRemove:()=>{
            const f=at(),n=view.state.doc.length,gap=view.state.sliceDoc(f.end,f.end+2)==='\n\n'?2:1;
            view.dispatch({changes:{from:f.start,to:Math.min(n,f.end+gap)},annotations:full,userEvent:'delete.figure'});view.focus();
          },
          ...(options.sourceInNote===false?{}:{onToggleSource:()=>{this.open=!this.open;view.dispatch({effects:refresh.of(null)})},sourceShown:()=>this.open}),
          onLeave:()=>{const f=at();view.focus();view.dispatch({selection:{anchor:Math.min(view.state.doc.length,f.end+1)}})},
          onDraw:e=>{this.height=this.box.offsetHeight||this.height;view.requestMeasure();options.onDraw?.(e,view)}}));
        this.stop=new ResizeObserver(()=>view.requestMeasure());this.stop.observe(this.box);
      }
      return this.box;
    }
    destroy(){this.stop?.disconnect();this.editor?.destroy();this.box=null;this.editor=null}
  }
  class Figure_ extends WidgetType {
    constructor(slot){super();this.slot=slot}
    eq(o){return o.slot===this.slot}
    toDOM(view){const box=this.slot.mount(view);queueMicrotask(()=>this.slot.editor?.shade());return box}
    ignoreEvent(){return true}
    get estimatedHeight(){return this.slot.height||320}
  }
  // Blocks with the same text keep their editor. The rest pair up in order.
  function pairUp(state,old) {
    const blocks=options.showSource?.(state)?[]:findFigures(state.doc.toString()).filter(f=>f.language==='orbfin'||options.mermaid),left=[...old],slots=[];
    blocks.forEach((f,i)=>{const k=left.findIndex(s=>s&&s.block.language===f.language&&s.block.source===f.source);if(k>=0){slots[i]=left[k];left[k]=null}});
    blocks.forEach((f,i)=>{
      if(slots[i])return;
      const k=blocks.length===old.length&&left[i]?.block.language===f.language?i:left.findIndex(s=>s&&s.block.language===f.language&&blocks.length===old.length);
      slots[i]=k>=0?left[k]:new Slot();if(k>=0)left[k]=null;
    });
    blocks.forEach((f,i)=>{slots[i].block=f});
    const covers=s=>s.open?Decoration.widget({widget:new Figure_(s),block:true,side:1}).range(s.block.end):Decoration.replace({widget:new Figure_(s),block:true}).range(s.block.start,s.block.end);
    return {slots,gone:left.filter(Boolean),deco:Decoration.set(slots.map(covers)),closed:Decoration.set(slots.filter(s=>!s.open).map(s=>Decoration.mark({}).range(s.block.start,s.block.end)))};
  }
  const field=StateField.define({
    create:s=>pairUp(s,[]),
    update:(v,t)=>t.docChanged||t.effects.some(e=>e.is(refresh))||options.showSource&&options.showSource(t.state)!==options.showSource(t.startState)?pairUp(t.state,v.slots):v,
    provide:f=>[EditorView.decorations.from(f,v=>v.deco),EditorView.atomicRanges.of(w=>w.state.field(f).closed)]
  });
  const keeper=ViewPlugin.fromClass(class {
    constructor(view){this.view=view;this.slots=view.state.field(field).slots;editorFields.set(view,field)}
    update(u) {
      const now=u.state.field(field),was=u.startState.field(field,false);
      const locked=s=>!!options.readOnly||s.readOnly||!s.facet(EditorView.editable);
      if(locked(u.state)!==locked(u.startState))for(const s of now.slots)s.editor?.setReadOnly(locked(u.state));
      if(now===was)return;
      this.slots=now.slots;
      // Undo, typing and other editors change the text from outside.
      for(const s of now.slots)if(s.editor&&s.source!==s.block.source){s.source=s.block.source;queueMicrotask(()=>s.editor?.setSource(s.source))}
      for(const s of now.gone)queueMicrotask(()=>{if(!this.slots.includes(s))s.destroy()});
    }
    // The host may have removed the extension, and the field with it.
    destroy(){for(const s of this.slots)s.destroy()}
  });
  // Text typed at the edge of a closed block would break its fence, so the
  // cursor passes to the line before or after.
  const guard=EditorState.transactionFilter.of(t=>{
    if(!t.selection||t.docChanged)return t;
    const r=t.newSelection.main,s=r.empty&&t.startState.field(field).slots.find(s=>!s.open&&r.head>=s.block.start&&r.head<=s.block.end);
    if(!s)return t;
    const n=t.startState.doc.length,{start,end}=s.block,up=t.startState.selection.main.head>end;
    if(start===0&&end>=n)return t;
    return [t,{selection:{anchor:up&&start>0||end>=n?Math.max(0,start-1):end+1},sequential:true}];
  });
  // Delete next to a figure selects it first. A second press deletes it.
  const beside=back=>view=>{
    const r=view.state.selection.main,s=r.empty&&view.state.field(field).slots.find(s=>!s.open&&(back?r.head===s.block.end+1:r.head===s.block.start-1));
    if(!s?.editor)return false;
    s.editor.select(null);s.editor.focus();s.editor.say(T('The figure is selected. Press again to delete it.'));return true;
  };
  const picture=async(view,file,at)=>{
    const f=await figureFromImage(file,inView(view));
    if(f)insertFigure(view,f,at);
  };
  const pictureIn=list=>[...(list??[])].find(f=>/^image\/(png|jpeg|webp)$/.test(f.type));
  const events=EditorView.domEventHandlers({
    contextmenu(e,view) {
      if(options.menu===false||e.target.closest?.('.orbfin-editor')||!view.state.facet(EditorView.editable)||view.state.readOnly)return false;
      e.preventDefault();
      const at=view.posAtCoords({x:e.clientX,y:e.clientY},false),r=view.state.selection.main;
      if(r.empty||at<r.from||at>r.to)view.dispatch({selection:{anchor:at}});
      const more=options.menuItems?.(view)??[],items=[{label:T('Insert figure'),icon:'shapes',items:insertItems(inView(view,{onInsert:f=>insertFigure(view,f)}))}];
      menu.open(view.dom.ownerDocument,[...items,...(more.length?[{divider:true},...more]:[])],e.clientX,e.clientY,{back:()=>view.focus(),dark:options.theme==='dark'||options.theme!=='light'&&isDark(view.dom)});
      return true;
    },
    paste(e,view) {
      const f=options.pastePictures!==false&&pictureIn(e.clipboardData?.files);
      if(!f)return false;
      e.preventDefault();picture(view,f);return true;
    },
    drop(e,view) {
      const f=options.pastePictures!==false&&pictureIn(e.dataTransfer?.files);
      if(!f)return false;
      e.preventDefault();picture(view,f,view.posAtCoords({x:e.clientX,y:e.clientY},false));return true;
    }
  });
  return [field,keeper,guard,events,Prec.high(keymap.of([{key:'Backspace',run:beside(true)},{key:'Delete',run:beside(false)}]))];
  function insertFigure(view,f,at=view.state.selection.main.head) {
    const change=insertChange(view.state.doc.toString(),at,f);
    view.dispatch({changes:{from:change.from,to:change.to,insert:change.insert},annotations:full,userEvent:'input.figure'});
    pick(view,change.start);
  }
  // Select the figure that starts here, once it is on the page.
  function pick(view,start) {
    const slot=view.state.field(field).slots.find(s=>s.block.start===start),end=slot?slot.block.end:start;
    view.dispatch({selection:{anchor:Math.min(view.state.doc.length,end+1)},effects:EditorView.scrollIntoView(start,{y:'nearest',yMargin:60})});
    const show=()=>{if(slot?.editor){slot.editor.select(null);slot.editor.focus()}};
    // The widget appears with CodeMirror's next measurement.
    view.dom.ownerDocument.defaultView.requestAnimationFrame(()=>slot?.editor?slot.editor.ready.then(show):setTimeout(show,80));
  }
}
/** The figures of a view that uses codeMirror(): {start, end, language, source, editor}. */
function figuresIn(view){return (view.state.field(editorFields.get(view),false)?.slots??[]).map(s=>({...s.block,editor:s.editor}))}
/** Put a new figure at the cursor of any CodeMirror view. */
function insertInto(view,f,at=view.state.selection.main.head) {
  const {start,...change}=insertChange(view.state.doc.toString(),at,f);
  view.dispatch({changes:change,userEvent:'input.figure'});return start;
}
return Object.freeze({version:Orbfin.version,Orbfin,OrbfinMermaid,createEditor,editNote,codeMirror,insertItems,openInsertMenu,openMenu,insertInto,figuresIn,figureFromImage,pictureFigure,imageAsset,findFigures,figureChange,insertChange,codeName,samples:Object.freeze(samples),setLanguage});
