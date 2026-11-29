/**
 * Benchmark: runs every method at every level on bench/prompts/*.txt and prints token savings.
 * Exits with code 1 if any result damaged a protected span.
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
const TARGET_MEDIAN = 15; // Alpha goal for the Normal level, in percent.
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

let broken = 0;

for (const method of METHODS) {
  console.log(`\nMethod: ${method.name} (${prompts.length} prompts, tokens are approx.)\n`);
  const rows: Record<string, string | number>[] = [];
  const savings: Record<Level, number[]> = { light: [], normal: [], aggressive: [] };

  for (const p of prompts) {
    const row: Record<string, string | number> = { prompt: p.name };
    for (const level of LEVELS) {
      const r = await zip(p.text, method, { level });
      if (!r.intact) {
        broken++;
        row[level] = 'BROKEN';
        continue;
      }
      if (level === SHOW) console.log(`---- ${p.name} (${level}) ----\n${r.output}\n`);
      const s = pct(r.tokensBefore, r.tokensAfter);
      savings[level].push(s);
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
  console.table(rows, ['prompt', 'tokens', ...LEVELS]);

  const normal = median(savings.normal);
  const status = normal >= TARGET_MEDIAN ? 'met' : 'not met yet';
  console.log(`Alpha target (Normal median >= ${TARGET_MEDIAN}%): ${status}`);
}

if (broken > 0) {
  console.error(`\n${broken} result(s) damaged protected text. This is a bug.`);
  process.exit(1);
}
