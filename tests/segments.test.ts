import { describe, expect, it } from 'vitest';
import { savingText, tokenSummary } from '../src/extension/shared/diff-view';
import { segments } from '../src/extension/shared/segments';

describe('segments', () => {
  it.each([
    ['I would like you to please write ', 'Write ', 'I would like you to please ', 'W', 'rite '],
    ['Please read', 'Read', 'Please ', 'R', 'ead'],
    ['in order ', '', 'in order ', '', ''],
    ['is not able to', 'cannot', 'is not able to', 'cannot', ''],
    ['as a result of', 'because of', 'as a result', 'because', ' of'],
    ['prior', 'minor', 'prior', 'minor', ''],
    ['write', 'Write', '', 'W', 'rite'],
    ['', 'new', '', 'new', ''],
    ['same', 'same', '', '', 'same'],
    ['Do not a. Do not b.', 'Do not: a; b.', 'Do not a. Do not', 'Do not: a;', ' b.'],
  ])('%j -> %j', (before, after, removed, added, shared) => {
    expect(segments(before, after)).toEqual({ removed, added, shared });
    expect(added + shared).toBe(after);
  });
});

describe('tokenSummary', () => {
  it.each([
    [17, 9, 2, 2, 'About 47% shorter (17 → 9 tokens)'],
    [17, 14, 2, 1, 'About 18% shorter (17 → 14 tokens) · 1 of 2 changes kept'],
    [17, 17, 2, 0, 'Same length (about 17 tokens) · 0 of 2 changes kept'],
    [17, 17, 1, 1, 'Same length (about 17 tokens)'],
    [17, 17, 0, 0, 'Nothing to shorten at this strength (about 17 tokens)'],
    [500, 499, 1, 1, 'Less than 1% shorter (500 → 499 tokens)'],
    [9, 10, 1, 1, 'Not shorter (9 → 10 tokens)'],
  ])('%i -> %i, %i changes, %i kept', (before, after, all, kept, text) => {
    expect(tokenSummary(before, after, { all, kept })).toBe(text);
  });
});

describe('savingText', () => {
  it.each([
    [17, 9, '47% shorter'],
    [17, 17, 'Same length'],
    [500, 499, 'Less than 1% shorter'],
    [9, 10, 'Not shorter'],
  ])('%i -> %i', (before, after, text) => {
    expect(savingText(before, after)).toBe(text);
  });
});
