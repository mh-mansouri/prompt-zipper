/**
 * Benchmark: runs every method at every level on bench/prompts/*.txt and prints token savings.
 * Exits with code 1 if any result damaged a protected span, or lost a phrase listed for that prompt in
 * bench/keep.json.
 *
 * Usage:
 *   npm run bench                    savings table
 *   npm run bench -- --show=normal   also print each output at that level, to check meaning
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { LEVELS, zip, type Level } from '../src/core';
import { METHODS } from '../src/methods';

const PROMPTS_DIR = join(import.meta.dirname, 'prompts');
const TARGET_MEDIAN = 15; // Beta goal for the Normal level, in percent.
const SHOW = process.argv.find((a) => a.startsWith('--show='))?.slice('--show='.length) as
  Level | undefined;

function median(values: number[]): number {
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? (s[mid] ?? 0) : ((s[mid - 1] ?? 0) + (s[mid] ?? 0)) / 2;
}

function pct(before: number, after: number): number {
  return before ? ((before - after) / before) * 100 : 0;
}

const files = readdirSync(PROMPTS_DIR)
  .filter((f) => f.endsWith('.txt'))
  .sort();
// Normalize Windows line endings so counts match on every OS.
const prompts = files.map((f) => ({
  name: f.replace(/\.txt$/, ''),
  text: readFileSync(join(PROMPTS_DIR, f), 'utf8').replace(/\r\n/g, '\n'),
}));

/** What must survive: a phrase, or a list of wordings where any one will do. */
type Keep = string | string[];
const keep = JSON.parse(readFileSync(join(import.meta.dirname, 'keep.json'), 'utf8')) as Record<
  string,
  Keep[]
>;

function has(text: string, phrase: Keep): boolean {
  return [phrase].flat().some((p) => text.toLowerCase().includes(p.toLowerCase()));
}

const problems: string[] = [];
for (const p of prompts) {
  if (!keep[p.name]?.length) problems.push(`${p.name}: no phrases listed in bench/keep.json`);
  for (const phrase of keep[p.name] ?? []) {
    // The prompt's own wording comes first.
    if (!has(p.text, [phrase].flat()[0] ?? ''))
      problems.push(`${p.name}: ${JSON.stringify(phrase)} is not in the prompt`);
  }
}

for (const method of METHODS) {
  console.log(`\nMethod: ${method.name} (${prompts.length} prompts, tokens are approx.)\n`);
  const rows: Record<string, string | number>[] = [];
  let total = 0;
  const totals: Record<Level, number> = { light: 0, normal: 0, aggressive: 0 };
  const savings: Record<Level, number[]> = { light: [], normal: [], aggressive: [] };

  for (const p of prompts) {
    const row: Record<string, string | number> = { prompt: p.name };
    for (const level of LEVELS) {
      const r = await zip(p.text, method, { level });
      if (!r.intact) {
        problems.push(`${p.name} (${level}): damaged protected text`);
        row[level] = 'BROKEN';
        continue;
      }
      for (const phrase of keep[p.name] ?? []) {
        if (!has(r.output, phrase))
          problems.push(`${method.name}, ${p.name} (${level}): lost ${JSON.stringify(phrase)}`);
      }
      if (level === SHOW) console.log(`---- ${p.name} (${level}) ----\n${r.output}\n`);
      const s = pct(r.tokensBefore, r.tokensAfter);
      savings[level].push(s);
      totals[level] += r.tokensAfter;
      if (level === 'normal') total += r.tokensBefore;
      row.tokens = r.tokensBefore;
      row[level] = `${s.toFixed(1)}%`;
    }
    rows.push(row);
  }

  rows.push({
    prompt: 'MEDIAN',
    tokens: '',
    ...Object.fromEntries(LEVELS.map((l) => [l, `${median(savings[l]).toFixed(1)}%`])),
  });
  rows.push({
    prompt: 'ALL TOKENS',
    tokens: total,
    ...Object.fromEntries(LEVELS.map((l) => [l, `${pct(total, totals[l]).toFixed(1)}%`])),
  });
  console.table(rows, ['prompt', 'tokens', ...LEVELS]);

  const normal = median(savings.normal);
  const status = normal >= TARGET_MEDIAN ? 'met' : 'not met yet';
  console.log(`Beta target (Normal median >= ${TARGET_MEDIAN}%): ${status}`);
}

if (problems.length > 0) {
  console.error(`\n${problems.length} problem(s):\n- ${problems.join('\n- ')}`);
  process.exit(1);
}
