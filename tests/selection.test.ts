// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MENU_ID, selectedText, zipSelection } from '../src/extension/background/selection';
import { handOver, takeHandover } from '../src/extension/shared/handover';

/** Stand-ins for the chrome APIs the right-click menu uses. */
function fakeChrome(page: { selection?: string | Error; popup?: Error } = {}) {
  const session: Record<string, unknown> = {};
  const calls: string[] = [];
  const chrome = {
    storage: {
      session: {
        get: async (key: string) => (key in session ? { [key]: session[key] } : {}),
        set: async (items: Record<string, unknown>) => void Object.assign(session, items),
        remove: async (key: string) => void delete session[key],
      },
    },
    scripting: {
      executeScript: async ({ target }: { target: { tabId: number; frameIds: number[] } }) => {
        calls.push(`read tab ${target.tabId} frame ${target.frameIds.join()}`);
        if (page.selection instanceof Error) throw page.selection;
        return [{ result: page.selection ?? '' }];
      },
    },
    action: {
      openPopup: async () => {
        if (page.popup) throw page.popup;
        calls.push('popup');
      },
    },
    windows: {
      create: async ({ url }: { url: string }) => void calls.push(`window ${url}`),
    },
    runtime: { getURL: (path: string) => `chrome-extension://abc/${path}` },
  };
  vi.stubGlobal('chrome', chrome);
  return { session, calls };
}

const click = (selectionText: string, menuItemId = MENU_ID) =>
  zipSelection({ menuItemId, selectionText, frameId: 3, editable: false, pageUrl: '' }, {
    id: 7,
  } as chrome.tabs.Tab);

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('the right-click menu', () => {
  it('opens the popup with the selection as the page has it, line breaks included', async () => {
    const { calls } = fakeChrome({ selection: 'Please run it.\n- Do not push.' });
    await click('Please run it. - Do not push.');
    expect(calls).toEqual(['read tab 7 frame 3', 'popup']);
    expect(await takeHandover()).toBe('Please run it.\n- Do not push.');
  });

  it("uses Chrome's copy of the selection on pages it may not read", async () => {
    fakeChrome({ selection: new Error('Cannot access a chrome:// URL') });
    await click('Please run it.');
    expect(await takeHandover()).toBe('Please run it.');
  });

  it('opens a small window when Chrome does not open the popup', async () => {
    const { calls } = fakeChrome({ selection: 'Hi', popup: new Error('No active window') });
    await click('Hi');
    expect(calls.at(-1)).toBe('window chrome-extension://abc/popup/index.html');
  });

  it('does nothing without text, or for another menu item', async () => {
    const { calls, session } = fakeChrome({ selection: '  ' });
    await click(' ');
    await click('Hi', 'other');
    expect(calls).toEqual(['read tab 7 frame 3']);
    expect(session).toEqual({});
  });
});

describe('the handover to the popup', () => {
  beforeEach(() => vi.useFakeTimers());

  it('gives the text once', async () => {
    fakeChrome();
    await handOver('Hi');
    expect(await takeHandover()).toBe('Hi');
    expect(await takeHandover()).toBeUndefined();
  });

  it('forgets text older than a minute', async () => {
    const { session } = fakeChrome();
    await handOver('Hi');
    vi.advanceTimersByTime(61_000);
    expect(await takeHandover()).toBeUndefined();
    expect(session).toEqual({});
  });
});

describe('selectedText', () => {
  it('reads the selection in a text box', () => {
    const box = document.createElement('textarea');
    box.value = 'One\nTwo three';
    document.body.replaceChildren(box);
    box.focus();
    box.setSelectionRange(2, 7);
    expect(selectedText()).toBe('e\nTwo');
  });
});
