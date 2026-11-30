import { describe, expect, it } from 'vitest';
import { applyDiff, LEVELS, zip, type Compressor, type Level } from '../src/core';
import { rulesAndStructure } from '../src/methods';
import { structureCompressor } from '../src/methods/structure';

async function run(
  text: string,
  level: Level = 'normal',
  method: Compressor = structureCompressor,
) {
  const r = await zip(text, method, { level });
  expect(r.intact).toBe(true);
  return r;
}

const EXAMPLES: [source: string, level: Level, input: string, expected: string][] = [
  [
    'structure/merge-sentences',
    'normal',
    'Do not edit files. Do not run commands. Do not push.\nDo not edit `a`. Do not run `b`.',
    'Do not: edit files; run commands; push.\nDo not: edit `a`; run `b`.',
  ],
  [
    'structure/merge-sentences',
    'normal',
    '- Never log user passwords. Never ask users to share keys. Never store card data. Ask first.',
    '- Never: log user passwords; ask users to share keys; store card data. Ask first.',
  ],
  [
    'structure/merge-list',
    'normal',
    '# Rules\n- Do not edit files.\n- Do not run commands\n- Do not push code',
    '# Rules\nDo not:\n- edit files\n- run commands\n- push code',
  ],
  [
    'structure/repeated-rule',
    'normal',
    '- Never push to main.\n- Write tests\n- never push to main',
    '- Never push to main.\n- Write tests',
  ],
  ['structure/bold', 'aggressive', '**Important:** be **brief**.', 'Important: be brief.'],
  ['structure/divider', 'aggressive', 'One.\n\n---\n\n## Two', 'One.\n\n## Two'],
];

/** These must come back unchanged at every level. */
const UNCHANGED: [name: string, input: string][] = [
  ['repeated steps in a list', '- Save the file\n- Run it\n- Save the file'],
  ['repeated steps in a numbered list', '1. Never mind that\n2. Wait\n3. Never mind that'],
  ['repeated items that are data', '- apple pie\n- apple pie'],
  ['the same rule in two sections', '# Dev\n- Never push to main\n\n# Prod\n- Never push to main'],
  ['the same rule under two intros', 'Admins:\n- Never push code\n\nGuests:\n- Never push code'],
  ['the same rule at two depths', '- Never push to main\n  - Never push to main'],
  ['a rule with nested details', '- Never push to main\n  - except hotfixes\n- Never push to main'],
  ['a repeated rule with protected text', '- Never run `rm`\n- Never run `rm`'],
  ['rules that differ by a word', '- Never push to main\n- Never push to dev'],
  ['rules that differ by case', '- Never call it IT\n- Never call it it'],
  ['different openings', 'Do not edit files. Never run commands. Always ask first.'],
  ['a comma that could change scope', 'Do not edit files, just read. Do not run commands.'],
  ['an exception', 'Do not edit files unless asked. Do not run any commands.'],
  ['a correction', 'Do not use tabs but spaces. Do not use any semicolons.'],
  ['a colon scope', 'In dev: Do not edit files. In prod: Do not run commands.'],
  ['a sentence that refers back', 'Do not edit files. Do not run commands. This one is critical.'],
  ['"instead" refers to the last rule', 'Do not edit files. Do not run commands. Instead ask me.'],
  ['"Instead" on the next line', 'Do not edit files. Do not run commands.\nInstead, ask me.'],
  ['"This" in the next paragraph', 'Do not edit files. Do not run commands.\n\nThis is vital.'],
  ['a scope on the line above', 'In dev:\nDo not edit files. Do not run commands.'],
  ['a wrapped sentence', 'When reviewing\nDo not edit files. Do not run commands.'],
  ['questions', 'Do not edit files? Do not run commands?'],
  ['a condition on the first rule', 'If asked, do not edit files. Do not run commands.'],
  ['merging that would not save tokens', 'Never edit files. Never run commands.'],
  [
    'a list with an intro',
    'When reviewing:\n- Do not edit files\n- Do not run commands\n- Do not push code',
  ],
  [
    'a list followed by text',
    '- Do not edit files\n- Do not run commands\n- Do not push code\nOk.',
  ],
  ['a numbered list', '1. Do not edit files\n2. Do not run commands\n3. Do not push code'],
  ['a mixed list', '- Do not edit files\n- Do not run commands\n- Ask me first'],
  ['globs', 'Include **/*.ts and src/** but skip **/dist/** now.'],
  ['Python arguments', 'Call f(**kwargs) and g(**args).'],
  ['powers', 'Compute a**b**c and x ** y ** z.'],
  ['front matter', '---\ntitle: x\n---\n\n# Title'],
  ['a divider between text', 'One.\n\n---\n\nTwo.'],
];

describe('structure: examples', () => {
  it.each(EXAMPLES)('%s (%s)', async (source, level, input, expected) => {
    const r = await run(input, level);
    expect(r.output).toBe(expected);
    expect(r.changes.map((c) => c.source)).toContain(source);
    expect(r.tokensAfter).toBeLessThan(r.tokensBefore);
    expect((await run(r.output, level)).output).toBe(r.output);
  });
});

describe('structure: meaning is kept', () => {
  it.each(UNCHANGED)('%s', async (_name, input) => {
    for (const level of LEVELS) expect((await run(input, level)).output).toBe(input);
  });

  it('never splits a merge when changes are undone', async () => {
    const intro = 'Please read this in order to start.\n\n';
    for (const rules of [
      'Do not edit `a`. Do not run commands. Do not push.',
      'Do not edit files. Do not run any commands. Do not push code. Ask me first, please.',
      '# Rules\n- Do not edit files\n- Do not run commands\n- Do not push code',
      '- Do not edit files. Do not run any of `x`. Do not push code.\n- Please ask.',
    ]) {
      const r = await run(intro + rules, 'aggressive', rulesAndStructure);
      expect(r.output).toContain('Do not:');
      const ids = r.diff.hunks.flatMap((h, i) => (h.kind === 'change' ? [i] : []));
      for (let mask = 0; mask < 2 ** ids.length; mask++) {
        const undone = new Set(ids.filter((_, bit) => mask & (1 << bit)));
        const mix = applyDiff(r.diff, undone);
        expect(mix.ok).toBe(true);
        const text = mix.ok ? mix.text : '';
        // Either fully merged (one "Do not:") or fully separate (one "Do not" per rule).
        const merged = text.includes('Do not:');
        expect(text.match(/Do not/g)).toHaveLength(merged ? 1 : 3);
        expect(/;/.test(text)).toBe(merged && !rules.startsWith('#'));
      }
    }
  });

  it('keeps a removed line next to a merge as its own change', async () => {
    const rules = 'Do not edit files. Do not run commands. Do not push.';
    const r = await run(
      `${rules}



Thanks!`,
      'normal',
      rulesAndStructure,
    );
    const merge = r.diff.hunks.find((h) => h.kind === 'change' && h.after.includes('Do not:'));
    expect(merge).toMatchObject({ before: rules });
  });

  it('is fast on long input', async () => {
    const start = performance.now();
    for (const s of ['Do not a b. ', '- Never x y\n', '**', '. ', ' ', 'a']) {
      await structureCompressor.compress(s.repeat(5_000), { level: 'aggressive' });
    }
    expect(performance.now() - start).toBeLessThan(10_000);
  });
});

describe('chain', () => {
  it('runs methods in order, each on the previous output', async () => {
    const r = await run(
      'Please do not edit files. Please do not run commands. Please do not push code.',
      'normal',
      rulesAndStructure,
    );
    expect(r.output).toBe('Do not: edit files; run commands; push code.');
  });
});
