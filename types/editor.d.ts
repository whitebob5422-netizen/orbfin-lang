import type { Asset, Assets, Engine } from './orbfin.js';
import type { MermaidAnnotations, MermaidLike, Options, View } from './mermaid.js';

export type { Asset, Assets, Engine, MermaidAnnotations, MermaidLike, View };
export type Language = 'mermaid' | 'orbfin';
export interface FigureSource { language: Language; source: string }
/** A code block inside a Markdown text, with offsets. */
export interface FigureBlock extends FigureSource {
  /** The whole block, with its fences. */
  start: number; end: number;
  /** The source between the fences. */
  from: number; to: number;
  indent: string; mark: string; empty: boolean;
}
export interface Change { from: number; to: number; insert: string }
/** An entry of a menu. */
export interface MenuItem {
  label?: string; divider?: boolean; icon?: string; items?: MenuItem[]; disabled?: boolean; on?: boolean; remove?: boolean;
  run?: () => void; preview?: (card: HTMLElement) => void | Promise<void>;
}
/** A drawn figure as a file. url is a data URL, and w and h are in pixels. */
export interface FigureFile { name: string; type: 'image/svg+xml' | 'image/png'; url: string; w: number; h: number }
export interface PictureOptions {
  /** Pictures by name. */
  assets?: Assets;
  /** Called for each image name that assets does not hold. */
  resolve?: (name: string) => Asset | null | undefined | Promise<Asset | null | undefined>;
  /** Ask the person for a picture. The default opens the browser's file dialog. */
  pickImage?: () => File | Blob | null | undefined | Promise<File | Blob | null | undefined>;
  /** Store a new picture and return the name to write into the source. Without
   *  it, a smaller copy is kept in memory and onAsset receives it. */
  saveImage?: (file: File | Blob, asset: Asset) => string | { name: string; asset?: Asset } | null | Promise<string | { name: string; asset?: Asset } | null>;
  onAsset?: (name: string, asset: Asset) => void;
  /** Store a figure that the person saves as a picture. The default downloads
   *  it. false takes the command away. */
  saveFigure?: false | ((file: FigureFile & { alt: string }) => unknown);
  /** The longest side of a picture without saveImage. Default 1600. */
  imageLimit?: number;
}
export interface LookOptions {
  /** auto follows the background behind the figure. */
  theme?: 'auto' | 'light' | 'dark';
  /** Default: the language of the page. */
  locale?: 'ja' | 'en';
  document?: Document;
  /** Short messages, such as why an edit was refused. */
  /** problem is true when something that was asked for did not happen. */
  onMessage?: (text: string, problem?: boolean) => void;
}
export interface EditorOptions extends Options, PictureOptions, LookOptions {
  /** The host's own Mermaid. Needed for Mermaid figures. */
  mermaid?: MermaidLike;
  engine?: Engine;
  language?: Language;
  source?: string;
  readOnly?: boolean;
  /** Called once for each finished edit. */
  onChange?: (source: string, editor: FigureEditor) => void;
  /** Adds a button that deletes the figure. */
  onRemove?: (editor: FigureEditor) => void;
  /** An empty figure offers every kind. Without this, only those of its own language. Write the new language and source to the note, then create a new editor. */
  onReplace?: (figure: FigureSource, editor: FigureEditor) => void;
  /** Adds another figure after this one to the right-click menu. */
  onInsert?: (figure: FigureSource, editor: FigureEditor) => void;
  /** Let the host's history undo and redo. */
  onUndo?: () => void;
  onRedo?: () => void;
  /** Show the source in the host instead of below the figure. */
  onToggleSource?: (editor: FigureEditor) => void;
  sourceShown?: () => boolean;
  /** Escape with nothing selected. */
  onLeave?: (editor: FigureEditor) => void;
  onSelect?: (hit: { target: string | null } | null, editor: FigureEditor) => void;
  onDraw?: (editor: FigureEditor) => void;
}
export interface FigureEditor {
  readonly element: HTMLElement;
  readonly source: string;
  readonly language: Language;
  readonly svg: SVGSVGElement | null;
  /** The annotated diagram, for Mermaid. */
  readonly view: View | null;
  /** Resolves after the first drawing. */
  readonly ready: Promise<void>;
  /** Resolves when every edit so far has been drawn. */
  idle(): Promise<void>;
  setSource(source: string): Promise<void>;
  /** Select a part by its name in annotations, such as judge or a->b. */
  selectTarget(target: string): boolean;
  setReadOnly(on: boolean): void;
  /** Draw again, after the host has changed Mermaid's theme. */
  refresh(): Promise<void>;
  /** The figure as a file that looks right without Orbfin: light, on white,
   *  with its pictures inside and its words as SVG text. Default svg. */
  exportImage(type?: 'svg' | 'png'): Promise<FigureFile>;
  undo(): Promise<void>;
  redo(): Promise<void>;
  focus(): void;
  blur(): void;
  destroy(): void;
}
export interface InsertOptions extends PictureOptions, LookOptions {
  mermaid?: MermaidLike;
  engine?: Engine;
  onInsert: (figure: FigureSource) => void;
  /** Draw each figure beside the menu. Default true. */
  previews?: boolean;
}
export interface NoteOptions extends Omit<EditorOptions, 'source' | 'language' | 'onChange' | 'onRemove' | 'onReplace' | 'onInsert'> {
  markdown: string;
  onChange?: (markdown: string) => void;
}
export interface CodeMirrorOptions extends Omit<EditorOptions, 'source' | 'language' | 'onChange' | 'onRemove' | 'onReplace' | 'onInsert' | 'onUndo' | 'onRedo' | 'resolve' | 'saveImage' | 'saveFigure' | 'pickImage' | 'onAsset' | 'onDraw'> {
  /** These get the CodeMirror view last, since one extension can serve many notes. */
  resolve?: (name: string, view: any) => Asset | null | undefined | Promise<Asset | null | undefined>;
  saveImage?: (file: File | Blob, asset: Asset, view: any) => string | { name: string; asset?: Asset } | null | Promise<string | { name: string; asset?: Asset } | null>;
  saveFigure?: false | ((file: FigureFile & { alt: string }, view: any) => unknown);
  pickImage?: (view: any) => File | Blob | null | undefined | Promise<File | Blob | null | undefined>;
  onAsset?: (name: string, asset: Asset, view: any) => void;
  onDraw?: (editor: FigureEditor, view: any) => void;
  /** false leaves the right click to the host. See insertItems. */
  menu?: boolean;
  /** The host's own items, below the figures. */
  menuItems?: (view: any) => MenuItem[];
  previews?: boolean;
  /** false shows the source below the figure instead of in the note. */
  sourceInNote?: boolean;
  /** false leaves pasted and dropped pictures to the host. */
  pastePictures?: boolean;
  /** true while the note shows its plain source. */
  showSource?: (state: any) => boolean;
}
export declare const version: string;
export declare const Orbfin: Engine;
export declare const OrbfinMermaid: MermaidAnnotations;
/** Show a figure that can be edited in place. */
export declare function createEditor(parent: HTMLElement, options?: EditorOptions): FigureEditor;
/** Turn the code blocks of a rendered note into editors. */
export declare function editNote(root: ParentNode, options: NoteOptions): Promise<{ readonly markdown: string; readonly editors: FigureEditor[]; destroy(): void }>;
/** An extension for CodeMirror 6. Pass the host's own modules. */
export declare function codeMirror(modules: { state: any; view: any; commands?: any }, options?: CodeMirrorOptions): any;
/** The tree of figures for a host's own menu. */
export declare function insertItems(options: InsertOptions): MenuItem[];
export declare function openInsertMenu(options: InsertOptions & { x: number; y: number; items?: MenuItem[]; onClose?: () => void }): void;
/** The same menu with the host's own items. */
export declare function openMenu(items: MenuItem[], options: LookOptions & { x: number; y: number; onClose?: () => void }): void;
/** Insert a figure at the cursor of a CodeMirror view. Returns its offset. */
export declare function insertInto(view: any, figure: FigureSource, at?: number): number;
/** The figures of a view that uses codeMirror(). editor is null until one is on screen. */
export declare function figuresIn(view: any): (FigureBlock & { editor: FigureEditor | null })[];
/** A figure around a picture, ready for annotations. */
export declare function figureFromImage(file: File | Blob, options?: PictureOptions & LookOptions): Promise<FigureSource | null>;
/** The source of a figure around a picture whose name and size are known. */
export declare function pictureFigure(name: string, asset: { w: number; h: number }, alt?: string): string;
/** Read a picture for assets or resolve. Other kinds than PNG, JPEG and WebP become PNG, if the browser can show them. */
export declare function imageAsset(from: string | Blob): Promise<Asset>;
export declare function findFigures(markdown: string): FigureBlock[];
/** With another language, the change also renames the code block. */
export declare function figureChange(markdown: string, block: FigureBlock, source: string, language?: Language): Change;
/** start is the offset of the new block after the change. An empty block at the offset takes the figure. */
export declare function insertChange(markdown: string, offset: number, figure: FigureSource): Change & { start: number };
/** The name of the language of a code block, from the words after its fence: 'py' is Python. Unknown words stay as they are. */
export declare function codeName(info: string): string;
export declare const samples: readonly { id: string; language: Language; group: string; title: { ja: string; en: string }; source: string; /** The source with English words, where it has any. */ en?: string }[];
/** Set the language of the interface. Without a tag, use that of the page. */
export declare function setLanguage(tag?: string): void;
declare const OrbfinEditor: {
  version: typeof version; Orbfin: typeof Orbfin; OrbfinMermaid: typeof OrbfinMermaid; createEditor: typeof createEditor; editNote: typeof editNote;
  codeMirror: typeof codeMirror; insertItems: typeof insertItems; openInsertMenu: typeof openInsertMenu; openMenu: typeof openMenu; insertInto: typeof insertInto; figuresIn: typeof figuresIn; figureFromImage: typeof figureFromImage; imageAsset: typeof imageAsset;
  pictureFigure: typeof pictureFigure; findFigures: typeof findFigures; figureChange: typeof figureChange; insertChange: typeof insertChange; codeName: typeof codeName; samples: typeof samples; setLanguage: typeof setLanguage;
};
export default OrbfinEditor;
