import { describe, expect, it } from 'vitest';
import { zip, type Level } from '../src/core';
import { rulesCompressor } from '../src/methods/rules';
import { CLEANUP, RULES } from '../src/methods/rules/rules';

async function run(text: string, level: Level) {
  const r = await zip(text, rulesCompressor, { level });
  expect(r.intact).toBe(true);
  return r;
}

/** [rule id, level, input, expected]. Every rule must appear here at least once. */
const EXAMPLES: [string, Level, string, string][] = [
  // Light: exact equivalents
  ['wordy/in-order-to', 'light', 'Run tests in order to find bugs.', 'Run tests to find bugs.'],
  ['wordy/in-order-to', 'light', 'In order to start, run setup.', 'To start, run setup.'],
  [
    'wordy/due-to-the-fact-that',
    'light',
    'It failed due to the fact that the key expired.',
    'It failed because the key expired.',
  ],
  [
    'wordy/despite-the-fact-that',
    'light',
    'Despite the fact that it works, refactor it.',
    'Although it works, refactor it.',
  ],
  ['wordy/at-this-time', 'light', 'We cannot ship at this point in time.', 'We cannot ship now.'],
  ['wordy/in-the-event-that', 'light', 'In the event that it fails, retry.', 'If it fails, retry.'],
  [
    'wordy/for-the-purpose-of',
    'light',
    'Use logs for the purpose of debugging.',
    'Use logs for debugging.',
  ],
  ['wordy/with-regard-to', 'light', 'Ask with regard to pricing.', 'Ask about pricing.'],
  [
    'wordy/a-large-number-of',
    'light',
    'There are a large number of files.',
    'There are many files.',
  ],
  ['wordy/the-majority-of', 'light', 'The majority of users agree.', 'Most users agree.'],
  ['wordy/prior-to', 'light', 'Back up prior to deleting.', 'Back up before deleting.'],
  ['wordy/subsequent-to', 'light', 'Deploy subsequent to review.', 'Deploy after review.'],
  ['wordy/is-able-to', 'light', 'The script is able to parse CSV.', 'The script can parse CSV.'],
  [
    'wordy/has-the-ability-to',
    'light',
    'The model has the ability to call tools.',
    'The model can call tools.',
  ],
  ['wordy/make-use-of', 'light', 'Make use of the cache.', 'Use the cache.'],
  ['wordy/each-and-every', 'light', 'Check each and every file.', 'Check every file.'],
  ['wordy/first-and-foremost', 'light', 'First and foremost, be accurate.', 'First, be accurate.'],
  ['wordy/make-sure-that', 'light', 'Make sure that tests pass.', 'Ensure tests pass.'],
  [
    'wordy/in-the-near-future',
    'light',
    'We will add it in the near future.',
    'We will add it soon.',
  ],
  ['wordy/at-all-times', 'light', 'Stay polite at all times.', 'Stay polite always.'],
  [
    'wordy/until-such-time-as',
    'light',
    'Wait until such time as the build ends.',
    'Wait until the build ends.',
  ],

  // Normal: politeness and filler
  ['polite/please', 'normal', 'Please write a haiku.', 'Write a haiku.'],
  ['polite/please', 'normal', 'Could you please fix this bug?', 'Could you fix this bug?'],
  ['polite/please-end', 'normal', 'Fix the bug, please.', 'Fix the bug.'],
  ['polite/kindly', 'normal', 'Kindly review the PR.', 'Review the PR.'],
  ['polite/i-want-you-to', 'normal', 'I want you to act as a tutor.', 'Act as a tutor.'],
  [
    'polite/i-want-you-to',
    'normal',
    'I would like you to please summarize this.',
    'Summarize this.',
  ],
  [
    'polite/i-was-wondering',
    'normal',
    'I was wondering if you could explain recursion.',
    'Explain recursion.',
  ],
  ['polite/thanks-in-advance', 'normal', 'Summarize this. Thanks in advance!', 'Summarize this.'],
  [
    'filler/it-is-important-to-note',
    'normal',
    'It is important to note that dates use UTC.',
    'Dates use UTC.',
  ],
  [
    'filler/it-should-be-noted',
    'normal',
    'It should be noted that the API is slow.',
    'The API is slow.',
  ],
  ['filler/note-that', 'normal', 'Note that the file is large.', 'The file is large.'],
  [
    'filler/whether-or-not',
    'normal',
    'Tell me whether or not it compiles.',
    'Tell me whether it compiles.',
  ],

  // Aggressive: hedges, intensifiers, articles
  ['hedge/intensifiers', 'aggressive', 'This is very important.', 'This is important.'],
  ['hedge/i-think-that', 'aggressive', 'I think that the test is wrong.', 'The test is wrong.'],
  ['hedge/in-my-opinion', 'aggressive', 'In my opinion, tabs are better.', 'Tabs are better.'],
  [
    'article/drop',
    'aggressive',
    'Write a function that reverses the list.',
    'Write function that reverses list.',
  ],

  // Cleanup: every level
  ['space/trailing', 'light', 'Line one.   \nLine two.', 'Line one.\nLine two.'],
  ['space/collapse', 'light', 'Too   many spaces.', 'Too many spaces.'],
  ['space/before-punctuation', 'light', 'Hello , world !', 'Hello, world!'],
  ['space/double-comma', 'light', 'Yes,, no.', 'Yes, no.'],
  ['space/blank-lines', 'light', 'A\n\n\n\nB', 'A\n\nB'],
];

describe('rules: examples', () => {
  it.each(EXAMPLES)('%s (%s): %j', async (id, level, input, expected) => {
    const r = await run(input, level);
    expect(r.output).toBe(expected);
    expect(r.changes.map((c) => c.source)).toContain(id);
  });

  it('has at least one example for every rule', () => {
    const covered = new Set(EXAMPLES.map(([id]) => id));
    const missing = [...RULES, ...CLEANUP].map((r) => r.id).filter((id) => !covered.has(id));
    expect(missing).toEqual([]);
  });

  it('has unique rule ids', () => {
    const ids = [...RULES, ...CLEANUP].map((r) => r.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe('rules: meaning is kept', () => {
  const UNCHANGED: [string, Level, string][] = [
    ['"please" as a verb', 'aggressive', 'Write songs that will please every audience.'],
    ['"kindly" as an adverb', 'aggressive', 'Respond kindly to angry users.'],
    ['"note that" mid-sentence', 'normal', 'Take note that it changed.'],
    ['higher-level rules are off at light', 'light', 'Please write a very short haiku.'],
    ['nested indentation', 'normal', '- item\n    - nested item'],
  ];

  it.each(UNCHANGED)('%s', async (_name, level, input) => {
    expect((await run(input, level)).output).toBe(input);
  });

  it('never changes code, quotes, URLs or numbers', async () => {
    const input = [
      'Please run `npm install --please` in order to set up.',
      'Reply with "Please wait, in order to stall" exactly.',
      'Read https://example.com/very/the/a and use 3 retries.',
      '```',
      'please   keep    this   very the a',
      '```',
    ].join('\n');
    const r = await run(input, 'aggressive');
    expect(r.output).toBe(
      [
        'Run `npm install --please` to set up.',
        'Reply with "Please wait, in order to stall" exactly.',
        'Read https://example.com/very/the/a and use 3 retries.',
        '```',
        'please   keep    this   very the a',
        '```',
      ].join('\n'),
    );
  });

  it('does not capitalize mid-sentence after a removal', async () => {
    expect((await run('Today I want you to write tests.', 'normal')).output).toBe(
      'Today write tests.',
    );
  });

  it('capitalizes the new first word of a list item', async () => {
    expect((await run('- Please add tests.\n- Kindly update docs.', 'normal')).output).toBe(
      '- Add tests.\n- Update docs.',
    );
  });
});
