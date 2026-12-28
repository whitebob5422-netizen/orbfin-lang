import type { Assets, Engine } from './orbfin.js';
import type { Problem } from './mermaid.js';
/** Read the images that a figure names from the folder of its document. */
export declare function loadAssets(source: string, options: {
  /** Folder that names such as photos/part.jpg start from. */
  dir: string;
  /** Nothing outside this folder is read. Default dir. */
  root?: string;
  language?: 'orbfin' | 'mermaid';
  engine?: Engine;
}): { assets: Assets; problems: (Problem & { name: string })[] };
