import type { CompressResult, Level } from '../../core/types';

/** Messages from the in-page button to the extension's background worker. */
export type Request = { type: 'zip'; text: string; level: Level } | { type: 'count'; text: string };

export interface Replies {
  zip: CompressResult;
  count: number;
}

/** To the page: from the popup, is the in-page button working? From the shortcut, open or close it. */
export type PageRequest = { type: 'status' } | { type: 'toggle' };

export interface Status {
  messageBox: boolean;
}

export type Reply<T> = { ok: true; value: T } | { ok: false; error: string };
