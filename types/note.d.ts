import type { EditorView } from '@codemirror/view';
import type { EditorSelection, Extension } from '@codemirror/state';
import type { LookOptions, MenuItem, MermaidLike, PictureOptions } from './editor.js';

export interface NoteEditorOptions extends Pick<PictureOptions, 'resolve' | 'saveImage' | 'saveFigure'>, Pick<LookOptions, 'theme' | 'locale' | 'onMessage'> {
  markdown?: string;
  /** The host's own Mermaid. Without it, Mermaid blocks stay text. */
  mermaid?: MermaidLike;
  /** Called after each change with the whole text. */
  onChange?: (markdown: string) => void;
  /** The address of a picture that the text names, for ![](name). */
  imageURL?: (name: string) => string;
  /** A link was clicked. Links to headings of the same note are followed without the host. */
  onOpenLink?: (href: string) => void;
  /** More entries at the end of the menu of the text. */
  menuItems?: (view: EditorView) => MenuItem[];
  /** Default: navigator.clipboard. Used by the menu and by the button of code blocks. */
  clipboard?: { readText(): Promise<string>; writeText(text: string): unknown };
  selection?: EditorSelection | { anchor: number; head?: number };
  /** More extensions for CodeMirror. */
  extensions?: Extension;
}
export interface NoteEditor {
  readonly view: EditorView;
  readonly markdown: string;
  /** Another text from the host. Undo covers it. onChange is called. */
  setMarkdown(markdown: string): void;
  /** Paste the clipboard at the cursor: text, or a picture as a figure to annotate. at moves the cursor first. */
  paste(at?: number): Promise<void>;
  /** Open the menu of figures at the cursor. */
  openInsertMenu(): void;
  /** Draw the figures again, after the host has changed Mermaid's theme. */
  refresh(): void;
  focus(): void;
  destroy(): void;
}
/** An editor for a whole Markdown note. To only show a note, use orbfin/embed. */
export declare function createNoteEditor(parent: HTMLElement, options?: NoteEditorOptions): NoteEditor;
