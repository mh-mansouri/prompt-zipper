import { describe, expect, it } from 'vitest';
import { countTokens, zip, type Compressor } from '../src/core';
import { rulesCompressor } from '../src/methods/rules';

const identity: Compressor = {
  id: 'identity',
  name: 'Identity',
  compress: async (input) => ({
    output: input,
    changes: [{ source: 't', before: input, after: input }],
  }),
};

const breaksMarkers: Compressor = {
  id: 'breaker',
  name: 'Breaker',
  compress: async (input) => ({ output: input.replace(/[\uE000-\uF8FF]/g, ''), changes: [] }),
};

describe('zip', () => {
  it('returns the original text when a method damages a protected span', async () => {
    const input = 'Run `npm test` in order to check.';
    const r = await zip(input, breaksMarkers, { level: 'normal' });
    expect(r.intact).toBe(false);
    expect(r.output).toBe(input);
    expect(r.tokensAfter).toBe(r.tokensBefore);
  });

  it('shows real text, not markers, in change snippets', async () => {
    const input = 'Run `npm test` now.';
    const r = await zip(input, identity, { level: 'normal' });
    expect(r.intact).toBe(true);
    expect(r.changes[0]?.before).toBe(input);
  });

  it('reduces tokens with the rules method', async () => {
    const input =
      'I would like you to please write a summary in order to help the team. Thanks in advance!';
    const r = await zip(input, rulesCompressor, { level: 'normal' });
    expect(r.intact).toBe(true);
    expect(r.tokensAfter).toBeLessThan(r.tokensBefore);
    expect(r.output).toBe('Write a summary to help the team.');
  });
});

describe('countTokens', () => {
  it('counts tokens', () => {
    expect(countTokens('')).toBe(0);
    expect(countTokens('hello world')).toBeGreaterThan(0);
  });

  it('does not throw on special tokens', () => {
    expect(countTokens('<|endoftext|>')).toBeGreaterThan(0);
  });
});
