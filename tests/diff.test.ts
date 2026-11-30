import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { applyDiff, diffTexts, hunkText, LEVELS, protect, zip, type Compressor } from '../src/core';
import { rulesCompressor } from '../src/methods/rules';

const changes = (d: ReturnType<typeof diffTexts>) =>
  d.hunks.flatMap((h, i) => (h.kind === 'change' ? [{ ...h, i }] : []));

const none = new Set<number>();
const PROMPTS = join(import.meta.dirname, '../bench/prompts');
const prompts = readdirSync(PROMPTS).map((f) => readFileSync(join(PROMPTS, f), 'utf8'));

describe('diffTexts', () => {
  it('finds no changes in equal text', () => {
    expect(changes(diffTexts('Same text.', 'Same text.'))).toEqual([]);
    expect(diffTexts('', '').hunks).toEqual([]);
  });

  it('shows a removed phrase as one change', () => {
    const d = diffTexts('Run tests in order to find bugs.', 'Run tests to find bugs.');
    expect(changes(d)).toHaveLength(1);
    expect(changes(d)[0]).toMatchObject({ before: 'in order ', after: '' });
  });

  it('keeps separate changes separate', () => {
    const d = diffTexts('Please add it, then stop, please.', 'Add it, then stop.');
    expect(changes(d)).toHaveLength(2);
    expect(applyDiff(d, new Set([changes(d)[1]!.i]))).toEqual({
      ok: true,
      text: 'Add it, then stop, please.',
    });
  });

  it('handles insertions, full replacement and empty sides', () => {
    for (const [a, b] of [
      ['a c', 'a b c'],
      ['one two', 'three'],
      ['', 'new'],
      ['old', ''],
    ] as const) {
      const d = diffTexts(a, b);
      expect(applyDiff(d, none)).toEqual({ ok: true, text: b });
      expect(applyDiff(d, new Set(changes(d).map((c) => c.i)))).toEqual({ ok: true, text: a });
    }
  });

  it('never splits a protected span', () => {
    const input = 'Please run `the a the` now.';
    const { masked, spans } = protect(input);
    const d = diffTexts(masked, masked.replace('Please run', 'Run'), spans);
    expect(changes(d).some((c) => hunkText(d, c.before).includes('`'))).toBe(false);
  });

  it('refuses to undo half of a moved protected span', async () => {
    const swap: Compressor = {
      id: 'swap',
      name: 'Swap',
      compress: async (t) => {
        const [x, y] = t.split(' then ') as [string, string];
        return { output: `${y} then ${x}`, changes: [] };
      },
    };
    const r = await zip('alpha `one` then beta `two`', swap, { level: 'light' });
    expect(r.output).toBe('beta `two` then alpha `one`');
    for (const c of changes(r.diff)) {
      const half = applyDiff(r.diff, new Set([c.i]));
      if (half.ok) expect(half.text.match(/`one`|`two`/g)).toHaveLength(2);
    }
    expect(changes(r.diff).some((c) => !applyDiff(r.diff, new Set([c.i])).ok)).toBe(true);
  });

  it('is fast, and still correct, on long and very different text', () => {
    const a = Array.from({ length: 20_000 }, (_, i) => `a${i}`).join(' ');
    const b = Array.from({ length: 20_000 }, (_, i) => `b${i}`).join(' ');
    const start = performance.now();
    const d = diffTexts(a, b);
    expect(performance.now() - start).toBeLessThan(5_000);
    expect(applyDiff(d, none)).toEqual({ ok: true, text: b });
  });
});

describe('diff of real results', () => {
  it.each(LEVELS)('can undo any mix of changes on every benchmark prompt (%s)', async (level) => {
    let seed = 1;
    const coin = () => (seed = (seed * 48271) % 2147483647) % 2 === 0;
    for (const text of prompts) {
      const r = await zip(text, rulesCompressor, { level });
      const all = changes(r.diff).map((c) => c.i);
      expect(applyDiff(r.diff, none)).toEqual({ ok: true, text: r.output });
      expect(applyDiff(r.diff, new Set(all))).toEqual({ ok: true, text });
      for (let n = 0; n < 20; n++) {
        const mix = applyDiff(r.diff, new Set(all.filter(coin)));
        expect(mix.ok).toBe(true);
        for (const s of protect(text).spans.filter((s) => s.kind === 'code-block')) {
          expect(mix.ok && mix.text).toContain(s.text);
        }
      }
    }
  });
});
