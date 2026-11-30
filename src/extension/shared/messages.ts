import type { CompressResult, Level } from '../../core/types';

/** Messages from the in-page button to the extension's background worker. */
export type Request = { type: 'zip'; text: string; level: Level } | { type: 'count'; text: string };

export interface Replies {
  zip: CompressResult;
  count: number;
}

/** From the popup to the page: is the in-page button working there? */
export interface StatusRequest {
  type: 'status';
}

export interface Status {
  messageBox: boolean;
}

export type Reply<T> = { ok: true; value: T } | { ok: false; error: string };
