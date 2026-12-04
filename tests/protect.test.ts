import { describe, expect, it } from 'vitest';
import { protect, restore, unmask } from '../src/core/protect';

describe('protect', () => {
  it('masks each kind of protected span', () => {
    const input = [
      '```js\nconst x = 1;\n```',
      'Run `npm test` now.',
      'Fill in {{name}} and ${value}.',
      'Reply with "Hello there".',
      'Email dev@example.com.',
      'See https://example.com/docs.',
      'Use 3 retries and 2.5% sampling.',
    ].join('\n');
    const kinds = protect(input).spans.map((s) => s.kind);
    expect(kinds).toEqual(
      expect.arrayContaining([
        'code-block',
        'inline-code',
        'placeholder',
        'quote',
        'email',
        'url',
        'number',
      ]),
    );
  });

  it('leaves no letters or digits of protected text in the masked string', () => {
    const { masked } = protect('Keep `rm -rf build` and 42 exactly.');
    expect(masked).not.toContain('rm -rf');
    expect(masked).not.toMatch(/\d/);
  });

  it('does not include trailing punctuation in URLs', () => {
    const { spans } = protect('See https://example.com/docs.');
    expect(spans).toContainEqual({ kind: 'url', text: 'https://example.com/docs' });
  });

  it('round-trips text, including nested spans', () => {
    const input = 'Say "run `ls -la` in 2 steps" then open https://x.io/a?b=1 and email a@b.co.';
    const { masked, spans } = protect(input);
    expect(restore(masked, spans)).toEqual({ ok: true, text: input });
  });

  it('fails if a marker is removed', () => {
    const { masked, spans } = protect('Run `npm test` now.');
    const broken = masked.replace(/\uE000..\uE001/, '');
    expect(restore(broken, spans).ok).toBe(false);
  });

  it('fails if a marker is duplicated', () => {
    const { masked, spans } = protect('Run `npm test` now.');
    expect(restore(masked + masked, spans).ok).toBe(false);
  });

  it('fails if a marker is cut in half', () => {
    const { masked, spans } = protect('Run `npm test` now.');
    expect(restore(masked.replace('\uE001', ''), spans).ok).toBe(false);
  });

  it('unmask shows the real text in a snippet', () => {
    const { masked, spans } = protect('Please run `npm test` now.');
    expect(unmask(masked.slice(7), spans)).toBe('run `npm test` now.');
  });

  it('handles more spans than one marker character can index', () => {
    const input = Array.from({ length: 10_000 }, (_, i) => `"a ${i}"`).join(' ');
    const { masked, spans } = protect(input);
    expect(spans.length).toBeGreaterThan(8_000);
    expect(restore(masked, spans)).toEqual({ ok: true, text: input });
  });

  it('is fast on long input without spaces or punctuation', () => {
    const start = performance.now();
    for (const ch of ['a', ' ', '`', '"', "'", ',', '<', '\n', '1']) protect(ch.repeat(50_000));
    expect(performance.now() - start).toBeLessThan(5_000);
  });
});

describe('protect: rule files', () => {
  const spansOf = (input: string) =>
    protect(input).spans.map((s) => ({ kind: s.kind, text: s.text }));

  it('keeps YAML front matter whole', () => {
    const input =
      '---\nname: my-skill\ndescription: Shortens prompts. Use it for rule files.\n---\n\nBody text.';
    expect(spansOf(input)[0]).toEqual({
      kind: 'front-matter',
      text: '---\nname: my-skill\ndescription: Shortens prompts. Use it for rule files.\n---',
    });
  });

  it('does not take a divider at the start of a prompt for front matter', () => {
    const input = '---\nPlease help me with this.\n---\nThanks.';
    expect(spansOf(input).some((s) => s.kind === 'front-matter')).toBe(false);
  });

  it('keeps heading text but not the # marks', () => {
    const { masked, spans } = protect('## Getting started\nText.');
    expect(spans).toContainEqual({ kind: 'heading', text: 'Getting started' });
    expect(masked.startsWith('## ')).toBe(true);
  });

  it('keeps imports, link targets and file paths', () => {
    const texts = spansOf(
      'See @AGENTS.md and [the guide](docs/setup.md). Run scripts/check.py, edit .gitignore and C:\\Users\\me\\notes.txt, read ~/.claude/CLAUDE.md and package.json.',
    ).map((s) => s.text);
    expect(texts).toEqual(
      expect.arrayContaining([
        '@AGENTS.md',
        '](docs/setup.md)',
        'scripts/check.py',
        '.gitignore',
        'C:\\Users\\me\\notes.txt',
        '~/.claude/CLAUDE.md',
        'package.json',
      ]),
    );
  });

  it('keeps reference link definitions and globs', () => {
    const texts = spansOf(
      '[docs]: https://example.com/docs\nInclude src/**/*.ts but not **/dist/**.',
    ).map((s) => s.text);
    expect(texts).toEqual(
      expect.arrayContaining(['[docs]: https://example.com/docs', 'src/**/*.ts', '**/dist/**']),
    );
  });

  it('keeps emphasis on rule words and rule words in capitals', () => {
    const texts = spansOf(
      '**Never** push. You MUST test. **IMPORTANT:** ask. DO NOT guess. Be **brief**.',
    ).map((s) => s.text);
    expect(texts).toEqual(
      expect.arrayContaining(['**Never**', 'MUST', '**IMPORTANT:**', 'DO NOT']),
    );
    expect(texts).not.toContain('**brief**');
  });

  it('keeps emphasis on Persian rule words, and Persian numbers', () => {
    const texts = spansOf(
      '**هرگز** حذف نکن. **فقط** فایل‌های **جديد** را با **نبايد** بخوان. **کوتاه** بنویس. ۱۲٬۵۰۰ و ۲٫۵٪',
    ).map((s) => s.text);
    // Arabic yeh in "نبايد" too
    expect(texts).toEqual(
      expect.arrayContaining(['**هرگز**', '**فقط**', '**نبايد**', '۱۲٬۵۰۰', '۲٫۵٪']),
    );
    expect(texts).not.toContain('**کوتاه**');
    expect(texts).not.toContain('**جديد**');
  });

  it('round-trips a rule file', () => {
    const input =
      '---\nname: x\n---\n# Rules\n- **Never** edit @docs/a.md or src/**.\n- See [b](b.md).';
    const { masked, spans } = protect(input);
    expect(restore(masked, spans)).toEqual({ ok: true, text: input });
  });
});
