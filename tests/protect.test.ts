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
