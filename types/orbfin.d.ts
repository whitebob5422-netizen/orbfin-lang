/** PNG, JPEG or WebP as a data URL, with its size in pixels. */
export interface Asset { url: string; w: number; h: number }
export type Assets = Record<string, Asset>;
/** One page of source text, or its JSON form from toJSON. */
export type Page = string | Record<string, unknown>;
export interface Annotation {
  id: string;
  type: 'note' | 'badge' | 'frame' | 'image';
  text?: string;
  kind: 'labels' | 'shows';
  to: string;
  at?: [string | number, string | number];
  offset?: [number, number];
}
export interface Description {
  hierarchy: Record<string, unknown>[];
  relations: { from: string; kind: string; to: string }[];
  warnings: string[];
  annotations?: Annotation[];
  [key: string]: unknown;
}
export interface Engine {
  readonly version: string;
  readonly types: readonly string[];
  readonly packages: readonly { name: string; version: string }[];
  /** Split a document at its --- lines. */
  pages(source: string): string[];
  /** Pages with their shared masters kept apart. pages() returns resolved. */
  readDeck(source: string, numbering?: { page?: number; pages?: number }): { preamble: string; pages: string[]; resolved: string[]; masters: string[]; bindings: unknown[] };
  /** Returns an SVG string. Throws an Error that names the line. */
  render(page: Page, assets?: Assets): string;
  /** How far the drawing reaches, also beyond its page, as [left, top, right,
   *  bottom]. flush holds the pictures and ink everything else. */
  extent(page: Page, assets?: Assets): { flush: number[] | null; ink: number[] | null };
  describe(page: Page, assets?: Assets): Description;
  parse(page: Page, assets?: Assets): Record<string, unknown>;
  toJSON(page: Page): Record<string, any>;
  format(page: Page): string;
  expand(page: Page, assets?: Assets): string;
  run(root?: ParentNode, assets?: Assets): HTMLElement[];
  assetOK(asset: unknown): boolean;
  /** A new engine that also knows the concepts of an extension. */
  use(extension: object): Engine;
}
declare const Orbfin: Engine;
export default Orbfin;
export declare const version: Engine['version'];
export declare const types: Engine['types'];
export declare const packages: Engine['packages'];
export declare const pages: Engine['pages'];
export declare const readDeck: Engine['readDeck'];
export declare const render: Engine['render'];
export declare const describe: Engine['describe'];
export declare const parse: Engine['parse'];
export declare const toJSON: Engine['toJSON'];
export declare const format: Engine['format'];
export declare const expand: Engine['expand'];
export declare const run: Engine['run'];
export declare const assetOK: Engine['assetOK'];
export declare const use: Engine['use'];
