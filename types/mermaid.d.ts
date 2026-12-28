import type { Annotation, Assets } from './orbfin.js';

export interface Problem {
  code: string;
  message: string;
  line?: number;
  id?: string;
  target?: string;
}
export interface Options {
  /** Pictures for image="name" and src="name". blob: URLs also work here. */
  assets?: Assets;
  /** Trusted SVG markup on a 24 x 24 grid, by name. */
  icons?: Record<string, string>;
}
export interface PartProps { move?: [number, number] | null; icon?: string | null; image?: string | null }
export interface ItemProps {
  text?: string | null;
  labels?: string | null;
  shows?: string | null;
  src?: string | null;
  alt?: string | null;
  at?: [string | number, string | number] | null;
  offset?: [number, number] | null;
  size?: [string | number, string | number] | null;
  color?: string | null;
  dashed?: boolean | null;
}
export interface Box { x: number; y: number; w: number; h: number }
/** A diagram on the page with its annotations. */
export interface View {
  readonly svg: SVGSVGElement;
  readonly source: string;
  readonly problems: Problem[];
  /** The diagram type, such as flowchart, or null if it is not known. */
  readonly kind: string | null;
  /** False where a position stands for an order, a date or a value. */
  readonly movable: boolean;
  /** Apply the lines again. Throws if the diagram itself has changed. */
  update(source: string): this;
  /** A new source in which a part or an annotation is dx, dy further on. */
  move(target: string, dx: number, dy: number, source?: string): string;
  targets(): { target: string; type: string; box: Box; [key: string]: unknown }[];
  targetAt(clientX: number, clientY: number): { target: string; type: string } | null;
  percentAt(target: string, clientX: number, clientY: number): [string, string] | null;
}
export interface MermaidLike {
  render(id: string, source: string): Promise<{ svg: string; bindFunctions?: (element: Element) => void }>;
}
export interface MermaidAnnotations {
  readonly version: string;
  readonly kinds: readonly string[];
  parse(source: string): { parts: object[]; items: object[]; problems: Problem[]; body: string };
  describe(source: string): Annotation[];
  strip(source: string): string;
  add(source: string, item: ItemProps & { type: Annotation['type']; id?: string }): { source: string; id: string };
  setPart(source: string, target: string, props: PartProps): string;
  setItem(source: string, id: string, props: ItemProps): string;
  remove(source: string, id: string): string;
  rename(source: string, from: string, to: string): string;
  apply(svg: SVGSVGElement, source: string, options?: Options): View;
  render(mermaid: MermaidLike, container: Element, source: string, options?: Options & { id?: string }): Promise<View>;
}
declare const OrbfinMermaid: MermaidAnnotations;
export default OrbfinMermaid;
export declare const version: MermaidAnnotations['version'];
export declare const kinds: MermaidAnnotations['kinds'];
export declare const parse: MermaidAnnotations['parse'];
export declare const describe: MermaidAnnotations['describe'];
export declare const strip: MermaidAnnotations['strip'];
export declare const add: MermaidAnnotations['add'];
export declare const setPart: MermaidAnnotations['setPart'];
export declare const setItem: MermaidAnnotations['setItem'];
export declare const remove: MermaidAnnotations['remove'];
export declare const rename: MermaidAnnotations['rename'];
export declare const apply: MermaidAnnotations['apply'];
export declare const render: MermaidAnnotations['render'];
