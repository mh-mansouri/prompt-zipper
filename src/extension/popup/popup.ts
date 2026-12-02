import { countTokens, zip, type Compressor, type CompressResult, type Level } from '../../core';
import { DEFAULT_METHOD, getMethod, METHODS } from '../../methods';
import { DiffView, savingText, tokenSummary } from '../shared/diff-view';
import type { PageRequest, Status } from '../shared/messages';
import { takeHandover } from '../shared/handover';
import { DEFAULTS, loadSettings, saveSettings } from '../shared/settings';
import { siteFor } from '../shared/sites';

function el<T extends HTMLElement>(id: string): T {
  const node = document.getElementById(id);
  if (!node) throw new Error(`Missing #${id}`);
  return node as T;
}

const input = el<HTMLTextAreaElement>('input');
const output = el<HTMLTextAreaElement>('output');
const diffElement = el<HTMLElement>('diff');
const level = el<HTMLSelectElement>('level');
const zipButton = el<HTMLButtonElement>('zip');
const copyButton = el<HTMLButtonElement>('copy');
const undoAllButton = el<HTMLButtonElement>('undo-all');
const showChanges = el<HTMLButtonElement>('show-changes');
const showResult = el<HTMLButtonElement>('show-result');
const result = el<HTMLElement>('result');
const stats = el<HTMLElement>('stats');
const warning = el<HTMLElement>('warning');
const methodsElement = el<HTMLElement>('methods');
const makeDefault = el<HTMLButtonElement>('make-default');

let tokensBefore = 0;

// Settings are saved, in this browser only. Prompts are never stored.
const settings = loadSettings().catch(() => ({ ...DEFAULTS }));
/** The method picked in the settings. */
let defaultMethod: Compressor = DEFAULT_METHOD;
void settings.then((s) => {
  level.value = s.level;
  defaultMethod = getMethod(s.method) ?? DEFAULT_METHOD;
});
level.addEventListener('change', () => {
  void saveSettings({ level: level.value as Level }).catch(() => {});
});
// Alpha kept the strength here. It is in the settings now.
localStorage.removeItem('prompt-zipper:level');
el('open-settings').addEventListener('click', (e) => {
  e.preventDefault();
  void chrome.runtime.openOptionsPage();
});

function warn(message: string): void {
  warning.hidden = message === '';
  warning.textContent = message;
}

const view = new DiffView(diffElement, { onChange: render, onWarning: warn });

/** Shows the current result with the undone changes applied. */
function render(): void {
  output.value = view.text ?? '';
  const { counts } = view;
  stats.textContent = tokenSummary(tokensBefore, countTokens(output.value), counts);
  undoAllButton.hidden = counts.all === 0;
  undoAllButton.textContent = counts.allUndone ? 'Redo all' : 'Undo all';
  result.hidden = false;
}

undoAllButton.addEventListener('click', () => view.toggleAll());

function showView(name: 'changes' | 'result'): void {
  diffElement.hidden = name !== 'changes';
  output.hidden = name !== 'result';
  showChanges.setAttribute('aria-pressed', String(name === 'changes'));
  showResult.setAttribute('aria-pressed', String(name === 'result'));
}
showChanges.addEventListener('click', () => showView('changes'));
showResult.addEventListener('click', () => showView('result'));

/** One result per method, to compare them. The picked one is shown, copied and can be undone. */
let results: { method: Compressor; result: CompressResult; button: HTMLButtonElement }[] = [];
let picked: Compressor = DEFAULT_METHOD;

async function run(): Promise<void> {
  const text = input.value;
  if (!text.trim()) return;
  await settings;
  const opts = { level: level.value as Level };
  results = [];
  for (const method of METHODS) {
    const r = await zip(text, method, opts);
    const saving = document.createElement('small');
    saving.textContent = savingText(r.tokensBefore, r.tokensAfter);
    const button = Object.assign(document.createElement('button'), { type: 'button' });
    button.append(method.name, saving);
    button.addEventListener('click', () => pick(method));
    results.push({ method, result: r, button });
  }
  methodsElement.replaceChildren(...results.map((r) => r.button));
  pick(defaultMethod);
}

/** Shows one method's result. Changes undone in the one shown before are forgotten. */
function pick(method: Compressor): void {
  const found = results.find((r) => r.method === method);
  if (!found) return;
  picked = method;
  const r = found.result;
  for (const { method: m, button } of results) {
    button.setAttribute('aria-pressed', String(m === method));
  }
  tokensBefore = r.tokensBefore;
  warn(
    r.intact
      ? ''
      : 'A rule touched protected text (code, a URL, a quote or a number), so the prompt was left unchanged. Please report this as a bug.',
  );
  view.show(r.diff);
  makeDefault.hidden = method === defaultMethod;
  makeDefault.textContent = `Use ${method.name} by default`;
  render();
}

makeDefault.addEventListener('click', () => {
  const method = picked;
  saveSettings({ method: method.id }).then(
    () => {
      defaultMethod = method;
      makeDefault.hidden = picked === defaultMethod;
    },
    (error: unknown) => warn(`Could not save the setting: ${String(error)}`),
  );
});

/** Never fail silently: show what went wrong instead of a stale result. */
function start(): void {
  run().catch((error: unknown) => {
    view.clear();
    results = [];
    methodsElement.replaceChildren();
    makeDefault.hidden = true;
    output.value = '';
    stats.textContent = '';
    undoAllButton.hidden = true;
    warn(`Could not shorten this prompt: ${String(error)}`);
    result.hidden = false;
  });
}

zipButton.addEventListener('click', start);
input.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
    e.preventDefault();
    start();
  }
});

// Opened from the right-click menu: zip the selected text at once.
takeHandover().then(
  (text) => {
    if (text === undefined) return;
    input.value = text;
    start();
  },
  () => {
    // Opened the usual way, or the text could not be read. Paste it instead.
  },
);

copyButton.addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(output.value);
    copyButton.textContent = 'Copied';
  } catch {
    showView('result');
    output.select();
    copyButton.textContent = 'Press Ctrl+C to copy';
  }
  setTimeout(() => (copyButton.textContent = 'Copy'), 1500);
});

/** On a supported chat site, says whether the in-page Zip button works there. */
async function showSiteStatus(): Promise<void> {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  // Chrome only tells us the address of sites the extension may access.
  const site = siteFor(tab?.url);
  if (tab?.id === undefined || !site) return;
  const status = el<HTMLElement>('site-status');
  status.hidden = false;
  if ((await settings).offSites.includes(site.host)) {
    status.textContent = `${site.name} page: the Zip button is turned off in Settings.`;
    return;
  }
  try {
    const reply = await chrome.tabs.sendMessage<PageRequest, Status>(tab.id, { type: 'status' });
    const shortcut = (await chrome.commands.getAll()).find((c) => c.name === 'zip')?.shortcut;
    const hint = shortcut
      ? `Shortcut: ${shortcut}.`
      : 'To set a shortcut, open chrome://extensions/shortcuts.';
    status.textContent = reply.messageBox
      ? `${site.name} page: the Zip button is ready, above the message box. ${hint}`
      : `${site.name} page: no message box found, so there is no Zip button.`;
  } catch {
    status.textContent = `${site.name} page: refresh it (F5) to get the Zip button.`;
  }
}

showSiteStatus().catch(() => {
  // The status is only a hint. The popup works without it.
});
