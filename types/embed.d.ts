import type { Asset, Assets, Engine } from './orbfin.js';
import type { MermaidAnnotations, MermaidLike, Options, Problem, View } from './mermaid.js';

export type { Asset, Assets, Engine, MermaidAnnotations, MermaidLike, Problem, View };
export interface EmbedOptions extends Options {
  /** The host's own Mermaid. Leave it out to draw only orbfin blocks. */
  mermaid?: MermaidLike;
  /** Called for each image name that assets does not hold. */
  resolve?: (name: string) => Asset | null | undefined | Promise<Asset | null | undefined>;
  /** An engine with extensions, from Orbfin.use(). */
  engine?: Engine;
  /** List the lines that could not be applied under the diagram. Default true. */
  showProblems?: boolean;
}
export interface Figure {
  type: 'orbfin' | 'mermaid';
  source: string;
  element: HTMLElement;
  /** Set for Mermaid diagrams that hold %% orbfin lines. */
  view: View | null;
  problems: Problem[];
  error: Error | null;
}
export declare const Orbfin: Engine;
export declare const OrbfinMermaid: MermaidAnnotations;
export declare const version: string;
/** Line icons that embed() offers to icon=name. */
export declare const icons: Readonly<Record<string, string>>;
/** Draw every orbfin and mermaid code block under root. */
export declare function embed(root?: ParentNode, options?: EmbedOptions): Promise<Figure[]>;
/** A markdown-it plugin for orbfin code blocks: md.use(markdownIt, options). */
export declare function markdownIt(md: any, options?: { assets?: Assets | ((source: string, env: any) => Assets | undefined); engine?: Engine }): void;
/** Read a File, a Blob or a URL into an asset. Browser only. */
export declare function imageAsset(from: Blob | string): Promise<Asset>;
export declare function assetNames(source: string, language?: 'orbfin' | 'mermaid', engine?: Engine): string[];
export declare function annotated(source: string): boolean;
export declare function problemList(document: Document, problems: Problem[]): HTMLUListElement;
declare const OrbfinEmbed: {
  Orbfin: typeof Orbfin; OrbfinMermaid: typeof OrbfinMermaid; version: string; icons: typeof icons; embed: typeof embed;
  markdownIt: typeof markdownIt; imageAsset: typeof imageAsset; assetNames: typeof assetNames; annotated: typeof annotated; problemList: typeof problemList;
};
export default OrbfinEmbed;
