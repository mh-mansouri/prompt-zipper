import { LEVELS, zip, type Level } from '../../core';
import { rulesCompressor } from '../../methods/rules';

const LEVEL_KEY = 'prompt-zipper:level';

function el<T extends HTMLElement>(id: string): T {
  const node = document.getElementById(id);
  if (!node) throw new Error(`Missing #${id}`);
  return node as T;
}

const input = el<HTMLTextAreaElement>('input');
const output = el<HTMLTextAreaElement>('output');
const level = el<HTMLSelectElement>('level');
const zipButton = el<HTMLButtonElement>('zip');
const copyButton = el<HTMLButtonElement>('copy');
const result = el<HTMLElement>('result');
const stats = el<HTMLElement>('stats');
const warning = el<HTMLElement>('warning');

// Only the strength setting is saved. Prompts are never stored.
const saved = localStorage.getItem(LEVEL_KEY);
if (saved && (LEVELS as readonly string[]).includes(saved)) level.value = saved;
level.addEventListener('change', () => localStorage.setItem(LEVEL_KEY, level.value));

async function run(): Promise<void> {
  const text = input.value;
  if (!text.trim()) return;

  const r = await zip(text, rulesCompressor, { level: level.value as Level });
  const saved = r.tokensBefore - r.tokensAfter;
  const percent = r.tokensBefore ? Math.round((saved / r.tokensBefore) * 100) : 0;

  output.value = r.output;
  stats.textContent =
    `Tokens (approx.): ${r.tokensBefore} → ${r.tokensAfter} · ` +
    `saved ${saved} (${percent}%) · ${r.changes.length} edits`;
  warning.hidden = r.intact;
  warning.textContent = r.intact
    ? ''
    : 'A rule touched protected text (code, a URL, a quote or a number), so the prompt was left unchanged. Please report this as a bug.';
  result.hidden = false;
}

/** Never fail silently: show what went wrong instead of a stale result. */
function start(): void {
  run().catch((error: unknown) => {
    output.value = '';
    stats.textContent = '';
    warning.hidden = false;
    warning.textContent = `Could not shorten this prompt: ${String(error)}`;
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
  await navigator.clipboard.writeText(output.value);
  copyButton.textContent = 'Copied';
  setTimeout(() => (copyButton.textContent = 'Copy'), 1200);
});
