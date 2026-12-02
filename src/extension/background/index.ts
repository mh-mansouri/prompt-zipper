import { countTokens, LEVELS, zip, type Level } from '../../core';
import { DEFAULT_METHOD, getMethod } from '../../methods';
import type { PageRequest, Reply, Request } from '../shared/messages';
import { DEFAULTS, loadSettings } from '../shared/settings';
import { addMenu, zipSelection } from './selection';

/**
 * Compresses text for the in-page button. Doing it here keeps the 1 MB tokenizer out of web pages.
 * Nothing is stored or sent anywhere else.
 */
async function handle(request: Request): Promise<unknown> {
  if (typeof request.text !== 'string') throw new Error('Bad request');
  switch (request.type) {
    case 'zip': {
      if (!LEVELS.includes(request.level as Level)) throw new Error('Bad request');
      // Settings are only preferences: shorten anyway if they can't be read.
      const { method } = await loadSettings().catch(() => DEFAULTS);
      return zip(request.text, getMethod(method) ?? DEFAULT_METHOD, { level: request.level });
    }
    case 'count':
      return countTokens(request.text);
    default:
      throw new Error('Bad request');
  }
}

chrome.runtime.onMessage.addListener((request: Request, sender, sendResponse) => {
  // Only this extension's own scripts.
  if (sender.id !== chrome.runtime.id) return;
  handle(request).then(
    (value) => sendResponse({ ok: true, value } satisfies Reply<unknown>),
    (error: unknown) => sendResponse({ ok: false, error: String(error) } satisfies Reply<unknown>),
  );
  return true; // The reply is sent later.
});

chrome.runtime.onInstalled.addListener(addMenu);
chrome.contextMenus.onClicked.addListener((info, tab) => {
  zipSelection(info, tab).catch(() => {
    // Nothing to show it in: the popup did not open.
  });
});

/** The keyboard shortcut. Chrome handles the keys, so no page has to be watched for them. */
chrome.commands.onCommand.addListener((command, tab) => {
  if (command !== 'zip' || tab?.id === undefined) return;
  chrome.tabs.sendMessage<PageRequest>(tab.id, { type: 'toggle' }).catch(() => {
    // Not a supported site, or the page was open before the extension was installed.
  });
});
