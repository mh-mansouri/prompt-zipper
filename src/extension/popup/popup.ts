import { countTokens, LEVELS, zip, type Level } from '../../core';
import { rulesAndStructure } from '../../methods';
import { DiffView, tokenSummary } from '../shared/diff-view';
import type { PageRequest, Status } from '../shared/messages';
import { siteFor } from '../shared/sites';

const LEVEL_KEY = 'prompt-zipper:level';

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

let tokensBefore = 0;

// Only the strength setting is saved. Prompts are never stored.
const savedLevel = localStorage.getItem(LEVEL_KEY);
if (savedLevel && (LEVELS as readonly string[]).includes(savedLevel)) level.value = savedLevel;
level.addEventListener('change', () => localStorage.setItem(LEVEL_KEY, level.value));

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

async function run(): Promise<void> {
  const text = input.value;
  if (!text.trim()) return;
  const r = await zip(text, rulesAndStructure, { level: level.value as Level });
  tokensBefore = r.tokensBefore;
  warn(
    r.intact
      ? ''
      : 'A rule touched protected text (code, a URL, a quote or a number), so the prompt was left unchanged. Please report this as a bug.',
  );
  view.show(r.diff);
  render();
}

/** Never fail silently: show what went wrong instead of a stale result. */
function start(): void {
  run().catch((error: unknown) => {
    view.clear();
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
  status.hidden = false;
}

showSiteStatus().catch(() => {
  // The status is only a hint. The popup works without it.
});
