/**
 * Hands text selected with the right-click menu to the popup. It is held in chrome.storage.session,
 * which is kept in memory only, and removed as soon as the popup takes it.
 */
const KEY = 'selection';
/** Older text is not used: the popup must not show it later as a surprise. */
const MAX_AGE_MS = 60_000;

interface Handover {
  text: string;
  at: number;
}

export async function handOver(text: string): Promise<void> {
  await chrome.storage.session.set({ [KEY]: { text, at: Date.now() } satisfies Handover });
}

/** The text handed over in the last minute, if any. Removes it either way. */
export async function takeHandover(): Promise<string | undefined> {
  const stored = (await chrome.storage.session.get(KEY))[KEY] as Partial<Handover> | undefined;
  await chrome.storage.session.remove(KEY);
  if (typeof stored?.text !== 'string' || typeof stored.at !== 'number') return undefined;
  return Date.now() - stored.at <= MAX_AGE_MS ? stored.text : undefined;
}
