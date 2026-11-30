import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { LEVELS, zip } from '../src/core';
import { applyEdits, diffEdits, invertEdits } from '../src/extension/content/edits';
import { rulesAndStructure } from '../src/methods';

const PROMPTS = join(import.meta.dirname, '../bench/prompts');
const prompts = readdirSync(PROMPTS).map((f) => readFileSync(join(PROMPTS, f), 'utf8'));

describe('edits', () => {
  it.each(LEVELS)('give the same result as the diff, and can be reversed (%s)', async (level) => {
    for (const text of prompts) {
      const r = await zip(text, rulesAndStructure, { level });
      const edits = diffEdits(r.diff);
      expect(applyEdits(text, edits)).toBe(r.output);
      expect(applyEdits(r.output, invertEdits(text, edits))).toBe(text);

      const some = edits.filter((_, i) => i % 2 === 0);
      const partial = applyEdits(text, some);
      expect(applyEdits(partial, invertEdits(text, some))).toBe(text);
    }
  });

  it('change as little as possible', async () => {
    const r = await zip('Please run it.', rulesAndStructure, { level: 'normal' });
    for (const e of diffEdits(r.diff)) expect(e.end).toBeLessThanOrEqual('Please r'.length);
  });
});
