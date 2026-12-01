import type { Diff } from './diff';

/** How hard a method should compress. Each level includes everything in the levels below it. */
export type Level = 'light' | 'normal' | 'aggressive';

export const LEVELS: readonly Level[] = ['light', 'normal', 'aggressive'];

export interface CompressOptions {
  level: Level;
}

/** One edit a method made, used to show the diff and explain the result. */
export interface Change {
  /** Which rule or step made the edit, e.g. "wordy/in-order-to". */
  source: string;
  before: string;
  after: string;
  /**
   * Must be undone as a whole. Set it when half of the change would mean something else, such as
   * merged rules. `after` must then appear as it is in the method's output.
   */
  atomic?: boolean;
}

/** What a method returns. Methods only ever see text with protected spans masked. */
export interface MethodResult {
  output: string;
  changes: Change[];
}

/** A compression method (plugin). Add new methods in src/methods/ and register them there. */
export interface Compressor {
  /** Stable id, e.g. "rules". */
  id: string;
  /** Name shown in the UI. */
  name: string;
  /** One sentence for the settings page: what it changes. */
  description?: string;
  compress(input: string, opts: CompressOptions): Promise<MethodResult>;
}

/** What the pipeline returns to the UI or the benchmark. */
export interface CompressResult {
  method: string;
  output: string;
  tokensBefore: number;
  tokensAfter: number;
  changes: Change[];
  /** Word-level diff. Any change in it can be undone with applyDiff(). */
  diff: Diff;
  /**
   * False when the method damaged a protected span. The pipeline then returns the original
   * text unchanged, so the user never gets a broken prompt.
   */
  intact: boolean;
}
