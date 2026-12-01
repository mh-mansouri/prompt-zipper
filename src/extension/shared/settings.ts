import { LEVELS, type Level } from '../../core/types';
import { SITES } from './sites';

/** Kept in chrome.storage.local: in this browser only. Prompts are never stored. */
export interface Settings {
  /** How much to shorten. Picking a strength in the popup or the Zip panel changes it too. */
  level: Level;
  /** The id of the method that shortens prompts (see src/methods). */
  method: string;
  /** Sites where the Zip button is turned off, by host. */
  offSites: string[];
}

export const DEFAULTS: Readonly<Settings> = {
  level: 'normal',
  method: 'rules+structure',
  offSites: [],
};

/** Fills in the default for anything missing or not valid. */
export function normalize(stored: Record<string, unknown>): Settings {
  const hosts = new Set(SITES.map((s) => s.host));
  const offSites = Array.isArray(stored.offSites) ? (stored.offSites as unknown[]) : [];
  return {
    level: LEVELS.includes(stored.level as Level) ? (stored.level as Level) : DEFAULTS.level,
    method: typeof stored.method === 'string' ? stored.method : DEFAULTS.method,
    offSites: offSites.filter((h): h is string => typeof h === 'string' && hosts.has(h)),
  };
}

export async function loadSettings(): Promise<Settings> {
  return normalize(await chrome.storage.local.get(Object.keys(DEFAULTS)));
}

/** Async, so any error is a rejected promise, never a throw. */
export async function saveSettings(change: Partial<Settings>): Promise<void> {
  await chrome.storage.local.set(change);
}

/** Calls back with all settings whenever one changes, in any tab or page of the extension. */
export function onSettingsChange(listener: (settings: Settings) => void): void {
  chrome.storage.onChanged.addListener((_changes, area) => {
    if (area === 'local') loadSettings().then(listener, () => {});
  });
}
