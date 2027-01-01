import type { Extension, EditorState } from '@codemirror/state';
import type { EditorView } from '@codemirror/view';
import type { LookOptions, MenuItem } from './editor.js';

export interface VideoLinkOptions extends Pick<LookOptions, 'theme' | 'locale'> {
  /** false while the editor shows its plain source. */
  active?: (state: EditorState) => boolean;
  /** The video was clicked. Default: a new window. */
  onOpenLink?: (href: string) => void;
}
/** How a link to a video is written. from and to are offsets in the text. */
export interface VideoLink { from: number; to: number; mode: 'both' | 'thumbnail' | 'link'; url: string; words: string | null; picture: string; width: number | null }
/** Thumbnails for links to YouTube in any editor made with CodeMirror 6. orbfin/note has them already. */
export declare function videoLinks(options?: VideoLinkOptions): Extension;
/** The link to a video at an offset, or the only one on its line. */
export declare function videoAt(state: EditorState, at: number): VideoLink | null;
/** Menu entries that change how the link looks. */
export declare function videoItems(view: EditorView, video: VideoLink): MenuItem[];
/** Insert an address with its thumbnail. false if it is no video, or the cursor is not on an empty line. */
export declare function pasteVideo(view: EditorView, text: string): boolean;
