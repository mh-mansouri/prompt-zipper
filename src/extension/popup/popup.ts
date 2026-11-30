import {
  applyDiff,
  countTokens,
  hunkText,
  LEVELS,
  zip,
  type CompressResult,
  type Level,
} from '../../core';
import { rulesCompressor } from '../../methods/rules';

const LEVEL_KEY = 'prompt-zipper:level';

function el<T extends HTMLElement>(id: string): T {
  const node = document.getElementById(id);
  if (!node) throw new Error(`Missing #${id}`);
  return node as T;
}

const input = el<HTMLTextAreaElement>('input');
const output = el<HTMLTextAreaElement>('output');
const diffView = el<HTMLElement>('diff');
const level = el<HTMLSelectElement>('level');
const zipButton = el<HTMLButtonElement>('zip');
const copyButton = el<HTMLButtonElement>('copy');
const undoAllButton = el<HTMLButtonElement>('undo-all');
const showChanges = el<HTMLButtonElement>('show-changes');
const showResult = el<HTMLButtonElement>('show-result');
const result = el<HTMLElement>('result');
const stats = el<HTMLElement>('stats');
const warning = el<HTMLElement>('warning');

/** The last result, and which of its changes the user has undone (indexes into diff.hunks). */
let current: CompressResult | undefined;
let undone = new Set<number>();

// Only the strength setting is saved. Prompts are never stored.
const savedLevel = localStorage.getItem(LEVEL_KEY);
if (savedLevel && (LEVELS as readonly string[]).includes(savedLevel)) level.value = savedLevel;
level.addEventListener('change', () => localStorage.setItem(LEVEL_KEY, level.value));

function changeIndexes(r: CompressResult): number[] {
  return r.diff.hunks.flatMap((h, i) => (h.kind === 'change' ? [i] : []));
}

function warn(message: string): void {
  warning.hidden = message === '';
  warning.textContent = message;
}

/** Makes removed spaces and line breaks visible. Other text is shown as it is. */
function visible(text: string): string {
  return /\S/.test(text) ? text : text.replace(/[^\S\n]/g, '·').replace(/\n/g, '↵\n');
}

function renderDiff(r: CompressResult): void {
  const nodes: (Node | string)[] = r.diff.hunks.map((h, i) => {
    if (h.kind === 'same') return hunkText(r.diff, h.text);

    const before = hunkText(r.diff, h.before);
    const after = hunkText(r.diff, h.after);
    const isUndone = undone.has(i);
    const node = document.createElement('span');
    node.className = isUndone ? 'change undone' : 'change';
    node.dataset.index = String(i);
    node.tabIndex = 0;
    node.setAttribute('role', 'button');
    node.setAttribute('aria-pressed', String(isUndone));
    const summary = after.trim() ? `"${before}" to "${after}"` : `removed "${before}"`;
    node.setAttribute('aria-label', `Undo change: ${summary}`);
    node.title = isUndone ? 'Undone. Click to apply again.' : 'Click to undo this change.';

    if (isUndone) {
      node.textContent = visible(before);
    } else {
      const del = document.createElement('del');
      del.textContent = visible(before);
      const ins = document.createElement('ins');
      ins.textContent = after;
      node.append(del, ins);
    }
    return node;
  });
  diffView.replaceChildren(...nodes);
}

/** Shows the current result with the undone changes applied. */
function render(): void {
  if (!current) return;
  const applied = applyDiff(current.diff, undone);
  output.value = applied.ok ? applied.text : current.output;

  const { tokensBefore } = current;
  const tokensAfter = countTokens(output.value);
  const saved = tokensBefore - tokensAfter;
  const percent = tokensBefore ? Math.round((saved / tokensBefore) * 100) : 0;
  const all = changeIndexes(current);
  stats.textContent =
    all.length === 0
      ? `Nothing to shorten at this strength. Tokens (approx.): ${tokensBefore}`
      : `Tokens (approx.): ${tokensBefore} → ${tokensAfter} · saved ${saved} (${percent}%) · ` +
        `${all.length - undone.size} of ${all.length} changes kept`;

  undoAllButton.hidden = all.length === 0;
  undoAllButton.textContent = undone.size === all.length ? 'Redo all' : 'Undo all';
  renderDiff(current);
  result.hidden = false;
}

function setUndone(next: Set<number>): void {
  if (!current) return;
  if (!applyDiff(current.diff, next).ok) {
    warn('This change can only be undone together with others. Use "Undo all".');
    return;
  }
  warn('');
  undone = next;
  render();
}

function toggle(index: number): void {
  const next = new Set(undone);
  if (!next.delete(index)) next.add(index);
  setUndone(next);
  // Rendering replaced the element, so keep keyboard users where they were.
  diffView.querySelector<HTMLElement>(`[data-index="${index}"]`)?.focus();
}

function changeAt(event: Event): number | undefined {
  const node = (event.target as HTMLElement).closest<HTMLElement>('.change');
  return node ? Number(node.dataset.index) : undefined;
}

diffView.addEventListener('click', (e) => {
  const index = changeAt(e);
  // Selecting text in the diff is not a click on a change.
  if (index !== undefined && getSelection()?.isCollapsed !== false) toggle(index);
});
diffView.addEventListener('keydown', (e) => {
  const index = changeAt(e);
  if (index === undefined || (e.key !== 'Enter' && e.key !== ' ')) return;
  e.preventDefault();
  toggle(index);
});

undoAllButton.addEventListener('click', () => {
  if (!current) return;
  const all = changeIndexes(current);
  setUndone(undone.size === all.length ? new Set() : new Set(all));
});

function showView(view: 'changes' | 'result'): void {
  diffView.hidden = view !== 'changes';
  output.hidden = view !== 'result';
  showChanges.setAttribute('aria-pressed', String(view === 'changes'));
  showResult.setAttribute('aria-pressed', String(view === 'result'));
}
showChanges.addEventListener('click', () => showView('changes'));
showResult.addEventListener('click', () => showView('result'));

async function run(): Promise<void> {
  const text = input.value;
  if (!text.trim()) return;
  current = await zip(text, rulesCompressor, { level: level.value as Level });
  undone = new Set();
  warn(
    current.intact
      ? ''
      : 'A rule touched protected text (code, a URL, a quote or a number), so the prompt was left unchanged. Please report this as a bug.',
  );
  render();
}

/** Never fail silently: show what went wrong instead of a stale result. */
function start(): void {
  run().catch((error: unknown) => {
    current = undefined;
    output.value = '';
    stats.textContent = '';
    undoAllButton.hidden = true;
    diffView.replaceChildren();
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
