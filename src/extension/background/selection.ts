import { handOver } from '../shared/handover';

/**
 * The right-click menu: "Zip selected text" opens the popup with the selection, already zipped.
 * The page is only read when the menu item is clicked, and only that tab (activeTab).
 */
export const MENU_ID = 'zip-selection';

export function addMenu(): void {
  // Menus outlive the worker, so remove the old one first. A second item with the same id fails.
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({
      id: MENU_ID,
      title: 'Zip selected text',
      contexts: ['selection'],
    });
  });
}

/**
 * Runs in the page, so it must not use anything from outside the function. In a text box the page
 * selection is empty, so the box's own selection is read.
 */
export function selectedText(): string {
  const box = document.activeElement;
  if (
    box instanceof HTMLTextAreaElement ||
    (box instanceof HTMLInputElement && /^(?:text|search|url|email)$/.test(box.type))
  ) {
    const start = box.selectionStart ?? 0;
    const end = box.selectionEnd ?? 0;
    if (end > start) return box.value.slice(start, end);
  }
  return getSelection()?.toString() ?? '';
}

/** Chrome's own copy of the selection loses line breaks, so read it from the page if possible. */
async function readSelection(
  info: chrome.contextMenus.OnClickData,
  tab: chrome.tabs.Tab | undefined,
): Promise<string> {
  if (tab?.id !== undefined) {
    try {
      const [first] = await chrome.scripting.executeScript({
        target: { tabId: tab.id, frameIds: [info.frameId ?? 0] },
        func: selectedText,
      });
      if (typeof first?.result === 'string' && first.result.trim() !== '') return first.result;
    } catch {
      // Pages that extensions may not read, such as chrome:// pages and PDFs.
    }
  }
  return info.selectionText ?? '';
}

export async function zipSelection(
  info: chrome.contextMenus.OnClickData,
  tab: chrome.tabs.Tab | undefined,
): Promise<void> {
  if (info.menuItemId !== MENU_ID) return;
  const text = await readSelection(info, tab);
  if (text.trim() === '') return;
  await handOver(text);
  try {
    await chrome.action.openPopup();
  } catch {
    // Chrome may refuse, for example when the window is not focused. A small window works too.
    await chrome.windows.create({
      url: chrome.runtime.getURL('popup/index.html'),
      type: 'popup',
      width: 480,
      height: 660,
    });
  }
}
