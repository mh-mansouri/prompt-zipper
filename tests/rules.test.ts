import { describe, expect, it } from 'vitest';
import { LEVELS, zip, type Level } from '../src/core';
import { rulesCompressor } from '../src/methods/rules';
import { CLEANUP, RULES } from '../src/methods/rules/rules';

async function run(text: string, level: Level) {
  const r = await zip(text, rulesCompressor, { level });
  expect(r.intact).toBe(true);
  return r;
}

type Example = [id: string, input: string, expected: string];

/** Every rule must appear here at least once. Each example runs at the rule's own level. */
const EXAMPLES: Example[] = [
  // Light
  ['wordy/in-order-to', 'Run the build in order to find bugs.', 'Run the build to find bugs.'],
  [
    'wordy/in-order-to',
    'Sort the list. In order to find errors, read it.',
    'Sort the list. To find errors, read it.',
  ],
  ['wordy/so-as-to', 'Wait so as to avoid errors.', 'Wait to avoid errors.'],
  ['wordy/so-as-to', 'Retry in an effort to connect.', 'Retry to connect.'],
  ['wordy/in-order-to', 'In order to start, run setup.', 'To start, run setup.'],
  ['wordy/because', 'It failed due to the fact that it expired.', 'It failed because it expired.'],
  ['wordy/although', 'Despite the fact that it works, fix it.', 'Although it works, fix it.'],
  ['wordy/despite', 'In spite of errors, continue.', 'Despite errors, continue.'],
  ['wordy/now', 'We cannot ship at this point in time.', 'We cannot ship now.'],
  ['wordy/if', 'In the event that it fails, retry.', 'If it fails, retry.'],
  ['wordy/for', 'Use logs for the purpose of debugging.', 'Use logs for debugging.'],
  ['wordy/regarding', 'Compare them with regard to cost.', 'Compare them regarding cost.'],
  ['wordy/many', 'There are a large number of files.', 'There are many files.'],
  ['wordy/various', 'Cover a wide variety of topics.', 'Cover various topics.'],
  ['wordy/most', 'The majority of users agree.', 'Most users agree.'],
  ['wordy/before', 'Back up prior to deleting.', 'Back up before deleting.'],
  ['wordy/after', 'Deploy subsequent to review.', 'Deploy after review.'],
  ['wordy/during', 'Log errors during the course of setup.', 'Log errors during setup.'],
  ['wordy/except', 'Keep all with the exception of logs.', 'Keep all except logs.'],
  ['wordy/because-of', 'It crashed as a result of overload.', 'It crashed because of overload.'],
  ['wordy/so-that', 'Write it in such a way that it scales.', 'Write it so that it scales.'],
  ['wordy/how', 'Explain the way in which it works.', 'Explain how it works.'],
  ['wordy/why', 'Explain the reason why it fails.', 'Explain why it fails.'],
  ['wordy/regularly', 'Back up on a regular basis.', 'Back up regularly.'],
  ['wordy/daily', 'Back up on a daily basis.', 'Back up daily.'],
  ['wordy/cannot', 'The bot is not able to see it.', 'The bot cannot see it.'],
  ['wordy/can', 'The script is able to parse CSV.', 'The script can parse CSV.'],
  ['wordy/has-the-ability-to', 'It has the ability to call tools.', 'It can call tools.'],
  ['wordy/must', 'You are required to log in.', 'You must log in.'],
  ['wordy/use', 'Make use of the cache.', 'Use the cache.'],
  ['wordy/consider', 'Take into account cost.', 'Consider cost.'],
  ['wordy/every', 'Check each and every file.', 'Check every file.'],
  ['wordy/first', 'First and foremost, be accurate.', 'First, be accurate.'],
  ['wordy/ensure', 'Make sure that tests pass.', 'Ensure tests pass.'],
  ['wordy/ensure-you', 'Make sure you test it.', 'Ensure you test it.'],
  ['wordy/soon', 'We will add it in the near future.', 'We will add it soon.'],
  ['wordy/always', 'Stay polite at all times.', 'Stay polite always.'],
  ['wordy/until', 'Wait until such time as it ends.', 'Wait until it ends.'],
  ['wordy/if-possible', 'Cache it whenever it is possible.', 'Cache it whenever possible.'],
  ['wordy/also', 'In addition, add tests.', 'Also, add tests.'],

  // Normal
  ['polite/i-want-you-to', 'I want you to act as a tutor.', 'Act as a tutor.'],
  ['polite/i-want-you-to', 'I would like you to please sum this up.', 'Sum this up.'],
  ['polite/i-want-you-to-after-comma', 'When done, I want you to stop.', 'When done, stop.'],
  ['polite/i-would-like-to-know', 'I would like to know the cost.', 'Tell me the cost.'],
  ['polite/i-was-wondering', 'I was wondering if you could explain it.', 'Explain it.'],
  ['polite/could-you-please', 'Could you please fix this bug?', 'Fix this bug?'],
  ['polite/could-you', 'Can you explain recursion?', 'Explain recursion?'],
  ['polite/please', 'Please write a haiku.', 'Write a haiku.'],
  ['polite/please-mid', 'If it fails, please retry.', 'If it fails, retry.'],
  ['polite/please-end', 'Fix the bug, please.', 'Fix the bug.'],
  ['polite/kindly', 'Kindly review the PR.', 'Review the PR.'],
  ['polite/thanks-at-the-end', 'Sum this up. Thanks in advance!', 'Sum this up.'],
  [
    'filler/it-is-important-to-note',
    'It is important to note that dates use UTC.',
    'Dates use UTC.',
  ],
  ['filler/it-should-be-noted', 'It should be noted that the API is slow.', 'The API is slow.'],
  ['filler/note-that', 'Please note that the file is large.', 'The file is large.'],
  ['filler/as-mentioned', 'As mentioned above, use tabs.', 'Use tabs.'],
  ['filler/as-you-can-see', 'As you can see, it fails.', 'It fails.'],
  ['filler/sentence-adverb', 'Basically, it fails.', 'It fails.'],
  ['filler/make-sure-to', 'Make sure to run tests.', 'Run tests.'],
  ['filler/you-should-always', 'You should always run tests.', 'Always run tests.'],
  ['filler/whether-or-not', 'Tell me whether or not it compiles.', 'Tell me whether it compiles.'],

  // Aggressive
  ['hedge/intensifiers', 'This is very important.', 'This is important.'],
  ['hedge/i-think-that', 'I think that the test is wrong.', 'Maybe test is wrong.'],
  ['hedge/in-my-opinion', 'In my opinion, tabs are better.', 'Tabs are better.'],
  [
    'article/drop',
    'Write a function that reverses the list.',
    'Write function that reverses list.',
  ],

  // Cleanup
  ['space/trailing', 'Line one.   \nLine two.', 'Line one.\nLine two.'],
  ['space/collapse', 'One.  Two.', 'One. Two.'],
  // First too, so phrases still match.
  ['polite/i-want-you-to', 'I  would like you to please write it.', 'Write it.'],
  ['wordy/in-order-to', 'Run it in  order to test.', 'Run it to test.'],
  ['space/before-comma', 'Hello , world', 'Hello, world'],
  ['space/blank-lines', 'A\n\n\n\nB', 'A\n\nB'],
  ['space/before-comma', 'سلام ، دنیا', 'سلام، دنیا'],

  // Persian: light
  [
    'fa/wordy/in-order-to',
    'به منظور بهبود سرعت، کد را بازنویسی کن.',
    'برای بهبود سرعت، کد را بازنویسی کن.',
  ],
  [
    'fa/wordy/because',
    'برنامه به دلیل اینکه حافظه کم است کند شد.',
    'برنامه چون حافظه کم است کند شد.',
  ],
  // Arabic yeh and kaf, as some keyboards type them
  ['fa/wordy/because', 'به دليل اينكه كند است، آن را بهينه كن.', 'چون كند است، آن را بهينه كن.'],
  [
    'fa/wordy/although',
    'علی‌رغم اینکه تست‌ها رد شدند، گزارش بده.',
    'با اینکه تست‌ها رد شدند، گزارش بده.',
  ],
  ['fa/wordy/now', 'در حال حاضر از MySQL استفاده می‌کنیم.', 'اکنون از MySQL استفاده می‌کنیم.'],
  [
    'fa/wordy/except',
    'همه فایل‌ها را به استثنای لاگ‌ها نگه دار.',
    'همه فایل‌ها را به جز لاگ‌ها نگه دار.',
  ],
  ['fa/wordy/many', 'تعداد زیادی از کاربران خطا می‌بینند.', 'بسیاری از کاربران خطا می‌بینند.'],
  ['fa/wordy/daily', 'گزارش را به صورت روزانه بفرست.', 'گزارش را روزانه بفرست.'],
  ['fa/wordy/is', 'این تابع کند می‌باشد.', 'این تابع کند است.'],
  // Typed without the half-space
  ['fa/wordy/are', 'این فایل‌ها قدیمی میباشند.', 'این فایل‌ها قدیمی هستند.'],
  ['fa/wordy/is-not', 'این روش امن نمی‌باشد.', 'این روش امن نیست.'],
  ['fa/wordy/are-not', 'داده‌ها کامل نمی باشند.', 'داده‌ها کامل نیستند.'],
  // "Please" first: the sentence still starts before it
  ['fa/wordy/if', 'لطفاً در صورتی که فایل نبود، خطا بده.', 'لطفاً اگر فایل نبود، خطا بده.'],
  ['fa/wordy/if', 'در صورتی که فایل نبود، خطا بده.', 'اگر فایل نبود، خطا بده.'],
  [
    'fa/wordy/if',
    'کد را اجرا کن. درصورتیکه خطا داد، لاگ را بفرست.',
    'کد را اجرا کن. اگر خطا داد، لاگ را بفرست.',
  ],
  [
    'fa/wordy/if',
    'چرا کند است؟ در صورتی که حافظه کم است، بگو.',
    'چرا کند است؟ اگر حافظه کم است، بگو.',
  ],
  ['fa/wordy/if', '۱. در صورتی که خطا داد، لاگ بفرست.', '۱. اگر خطا داد، لاگ بفرست.'],
  [
    'fa/wordy/for-example',
    'به عنوان مثال، کاربر وارد سایت می‌شود.',
    'مثلاً، کاربر وارد سایت می‌شود.',
  ],

  // Persian: normal
  ['fa/polite/i-want-you-to', 'از شما می‌خواهم که یک خلاصه بنویسید.', 'یک خلاصه بنویسید.'],
  ['fa/polite/i-want-you-to', 'ازت میخوام یه ایمیل بنویسی.', 'یه ایمیل بنویسی.'],
  [
    'fa/polite/grateful-if',
    'ممنون می‌شوم اگر بتوانید این متن را ترجمه کنید.',
    'این متن را ترجمه کنید.',
  ],
  ['fa/polite/no-trouble', 'بی‌زحمت این کد را بررسی کن.', 'این کد را بررسی کن.'],
  ['fa/polite/i-beg', 'خواهش می‌کنم کد را مرور کن.', 'کد را مرور کن.'],
  ['fa/polite/please', 'لطفاً یک خلاصه کوتاه بنویس.', 'یک خلاصه کوتاه بنویس.'],
  ['fa/polite/please', 'این متن را لطفا ترجمه کن.', 'این متن را ترجمه کن.'],
  ['fa/polite/please-end', 'این متن را ترجمه کن، لطفاً.', 'این متن را ترجمه کن.'],
  ['fa/polite/thanks-at-the-end', 'کد را بررسی کن. پیشاپیش ممنون!', 'کد را بررسی کن.'],
  ['fa/polite/thanks-at-the-end', 'کد را بررسی کن\nبا تشکر', 'کد را بررسی کن'],
  ['fa/filler/worth-noting', 'لازم به ذکر است که سرور کند است.', 'سرور کند است.'],
  ['fa/filler/note-that', 'توجه داشته باشید که فایل بزرگ است.', 'فایل بزرگ است.'],
  ['fa/filler/as-mentioned', 'همان‌طور که قبلاً گفتم، تست بنویس.', 'تست بنویس.'],
  ['fa/filler/sentence-adverb', 'در واقع، کد کار نمی‌کند.', 'کد کار نمی‌کند.'],

  // Persian: aggressive
  ['fa/hedge/i-think-that', 'فکر می‌کنم که کلید منقضی شده است.', 'شاید کلید منقضی شده است.'],
  ['fa/hedge/in-my-opinion', 'به نظر من، این روش بهتر است.', 'این روش بهتر است.'],
];

const ALL = [...RULES, ...CLEANUP];

describe('rules: examples', () => {
  it.each(EXAMPLES)('%s: %j', async (id, input, expected) => {
    const rule = ALL.find((r) => r.id === id);
    const r = await run(input, rule?.level ?? 'light');
    expect(r.output).toBe(expected);
    expect(r.changes.map((c) => c.source)).toContain(id);
  });

  it('has at least one example for every rule', () => {
    const covered = new Set(EXAMPLES.map(([id]) => id));
    expect(ALL.map((r) => r.id).filter((id) => !covered.has(id))).toEqual([]);
  });

  it('has unique rule ids', () => {
    expect(new Set(ALL.map((r) => r.id)).size).toBe(ALL.length);
  });
});

/** These must come back unchanged, at the given level and every level below it. */
const UNCHANGED: [name: string, level: Level, input: string][] = [
  // "in order" that means sorted, or one after another
  ['in order, then a place', 'light', 'Put the file in order to the right of the list.'],
  ['in order after a sorting verb', 'light', 'Keep the code in order to avoid mistakes.'],
  ['in order after a plural', 'light', 'Run the migrations in order to avoid conflicts.'],
  ['in order after "sort"', 'light', 'Sort it in order to find errors.'],
  ['in order before a pronoun', 'light', 'Return them in order to me.'],
  // Spaces, commas and dots that are data or code
  ['dotfiles', 'normal', 'Add .gitignore and target .NET now.'],
  ['shell dots', 'normal', 'Run git add . and commit.'],
  ['empty CSV cells', 'aggressive', 'Parse this row: a,,b,c'],
  ['CSV rows with words', 'aggressive', 'id,name,note\nx,the cat,please call'],
  ['CSV rows with empty last cells', 'aggressive', '1,the cat,\n2,please call,'],
  ['two-column CSV rows', 'aggressive', '1,please call the cat\n2,in order to'],
  ['CSV rows whose commas are in one word', 'aggressive', 'x,y,the cat\nz,w,please call'],
  ['one CSV row with words', 'aggressive', 'Row: x,the cat,please call'],
  ['a comma list in a sentence', 'aggressive', 'Sort by the,a,please now.'],
  ['a quote next to a comma list', 'aggressive', 'Say "x,y,z (w)" and "please wait, the a" now.'],
  ['tab-separated data', 'aggressive', 'name\t\tthe value'],
  ['space-aligned data', 'aggressive', 'NAME    READY   STATUS\nthe-app 1/1     Running'],
  ['Markdown tables', 'aggressive', '| the | a   | please |'],
  ['first-line indentation', 'aggressive', '    def f(a):\n        return a'],
  ['nested lists', 'normal', '- item\n    - nested item'],

  // Code, quotes and tags
  ['single quotes', 'aggressive', "Print 'in order to' exactly."],
  ['single quotes with an apostrophe', 'aggressive', "Print 'please don't' exactly."],
  ['quotes after an inch mark', 'aggressive', 'For 5" pipe print "please wait" now.'],
  ['quotes over two lines', 'aggressive', 'Print "in order to\nplease wait" exactly.'],
  ['fence inside a longer fence', 'aggressive', '````md\n```js\nx   =  1\n```\nin order to\n````'],
  ['unclosed fence', 'aggressive', 'Fix:\n```\nplease   in order to the'],
  ['mid-line fence', 'aggressive', 'Fix ```the\na   b``` now.'],
  ['fence in a list', 'aggressive', '- ```js\n  // please the a\n  ```'],
  ['double-backtick code', 'aggressive', 'Run ``the ` a`` now.'],
  ['tag attributes', 'aggressive', '<img alt="the a" title=please >'],
  ['special tokens', 'aggressive', 'Explain <|endoftext|> tokens.'],
  ['private-use characters', 'aggressive', 'Icons \uE002 and \uE000\uE100\uE100\uE001 stay.'],

  // Phrases that carry meaning
  ['"please" as a verb', 'normal', 'Write songs that please everyone.'],
  ['"please" after a modal', 'normal', 'Songs that will please all. It didn’t please them.'],
  ['"please" at the end', 'normal', 'Do as you please.'],
  ['"please" in a list of verbs', 'normal', 'Aim to amuse, please and delight.'],
  ['"kindly" as an adverb', 'aggressive', 'Respond kindly to angry users.'],
  ['"note that" mid-sentence', 'normal', 'Take note that it changed.'],
  ['"I want you to" as a condition', 'normal', 'If I need you to edit files, I will ask.'],
  ['condition on a wrapped line', 'normal', 'Never edit files unless\nI want you to edit them.'],
  ['"I want you to not"', 'normal', 'I want you to not delete files.'],
  ['"make sure to not"', 'normal', 'Make sure to not delete files.'],
  ['"whether or not" = regardless', 'normal', 'Run tests whether or not the build passes.'],
  ['"at this time" of day', 'normal', 'Meet at this time each day.'],
  ['"have the ability to" after a modal', 'normal', 'Users should have the ability to export.'],
  ['"have the ability to" in a question', 'normal', 'Do users have the ability to export?'],
  ['"the majority of the"', 'normal', 'The majority of the users agree.'],
  ['capability question', 'normal', 'Can you read images?'],
  ['"with respect to" in math', 'normal', 'Differentiate with respect to x.'],
  ['"as well as" in a comparison', 'normal', 'It runs as well as before.'],
  ['"thanks" inside the prompt', 'normal', 'End each reply with thanks in advance'],
  ['"quite a few" is not "few"', 'aggressive', 'There are quite a few errors.'],
  ['"a little" is not "little"', 'aggressive', 'Add a little salt and a few nuts.'],
  ['"not very"', 'aggressive', 'It is not very good.'],
  [
    '"literally" and "simply" as instructions',
    'aggressive',
    'Translate literally. Explain simply.',
  ],
  ['"a" as a name', 'aggressive', 'Take option a or let a be zero.'],
  ['normal rules are off at light', 'light', 'Please write a very short haiku.'],

  // Persian phrases that carry meaning
  ['"در صورتی که" mid-sentence = whereas', 'normal', 'او رفت، در صورتی که من ماندم.'],
  ['"به عنوان مثال" = as an example', 'normal', 'این جمله را به عنوان مثال استفاده کن.'],
  ['"به منظور من" = my meaning', 'light', 'به منظور من پی ببر.'],
  ['"به خاطر اینکه" can mean "so that"', 'light', 'به خاطر اینکه دیر نرسیم، زود برو.'],
  ['"با توجه به اینکه" is a condition', 'normal', 'با توجه به اینکه کاربر وارد نشده، خطا بده.'],
  ['"در حال حاضر خود" = its present state', 'light', 'متن را در حال حاضر خود نگه دار.'],
  ['"تعداد زیادی" without "از"', 'light', 'تعداد زیادی فایل داریم.'],
  ['"بی‌زحمت" mid-sentence = effortless', 'normal', 'یک روش بی‌زحمت پیشنهاد بده.'],
  ['"می‌خواهم" is the user\'s own goal', 'normal', 'می‌خواهم یک وب‌سایت بسازم.'],
  ['"ممنون" as text after a colon', 'normal', 'یک پیام کوتاه با این متن بنویس:\nممنون'],
  ['"به نظرم می‌رسد" is a verb', 'aggressive', 'به نظرم می‌رسد که کد درست است.'],
  ['"خیلی" is kept: "not very good"', 'aggressive', 'این کد خیلی خوب نیست.'],
  ['"خیلی از" = many of', 'aggressive', 'خیلی از کاربران راضی هستند.'],
  ['"لطفاً" inside «quotes»', 'aggressive', 'دقیقاً بنویس «لطفاً صبر کنید».'],
  ['"نمی‌باشد" is not cut out of a longer word', 'light', 'این را بنمی‌باشد بنویس.'],
  ['Persian rules are off at light', 'light', 'لطفاً یک خلاصه بنویس.'],
];

describe('rules: meaning is kept', () => {
  it.each(UNCHANGED)('%s (%s)', async (_name, level, input) => {
    for (const l of LEVELS.slice(0, LEVELS.indexOf(level) + 1)) {
      expect((await run(input, l)).output).toBe(input);
    }
  });

  it('shortens the sentence around a comma list', async () => {
    const r = await run(
      'Please read id,name,amount. Please check it in order to find errors.',
      'normal',
    );
    expect(r.output).toBe('Read id,name,amount. Check it to find errors.');
  });

  it('shortens sentences with thousands separators', async () => {
    const r = await run(
      'Read 12,000 rows at once in order to start.\nPlease skip 3,000 rows.',
      'normal',
    );
    expect(r.output).toBe('Read 12,000 rows at once to start.\nSkip 3,000 rows.');
  });

  it('keeps doubt: "I think that" never becomes a fact', async () => {
    const r = await run('I think that it is broken.', 'aggressive');
    expect(r.output).toBe('Maybe it is broken.');
  });

  it('keeps the case of identifiers', async () => {
    expect((await run('Note that useState returns a pair.', 'normal')).output).toBe(
      'useState returns a pair.',
    );
  });

  it('never changes code, quotes, URLs or numbers', async () => {
    const code = '```\nplease   keep    this   very the a\n```';
    const r = await run(
      `Please run \`npm install --please\` in order to set up.\nReply with "Please wait, in order to stall" exactly.\nRead https://example.com/very/the/a and use 3 retries.\n${code}`,
      'aggressive',
    );
    expect(r.output).toBe(
      `Run \`npm install --please\` to set up.\nReply with "Please wait, in order to stall" exactly.\nRead https://example.com/very/the/a and use 3 retries.\n${code}`,
    );
  });

  it('capitalizes the new first word of a list item, but not mid-sentence', async () => {
    const r = await run('- Please add tests.\n1. Kindly update docs.', 'normal');
    expect(r.output).toBe('- Add tests.\n1. Update docs.');
  });

  it('keeps Persian numbers and bold Persian rule words', async () => {
    const input = 'لطفاً **هرگز** فایل را حذف نکن و ۱۲٬۵۰۰ ردیف و ۱۰٪ را نگه دار.';
    const r = await run(input, 'aggressive');
    expect(r.output).toBe('**هرگز** فایل را حذف نکن و ۱۲٬۵۰۰ ردیف و ۱۰٪ را نگه دار.');
  });

  it('shortens a mixed Persian and English prompt', async () => {
    const r = await run(
      'Please review `app.py` in order to find bugs.\nلطفاً به منظور تست، فایل `app.py` را اجرا کن.',
      'normal',
    );
    expect(r.output).toBe('Review `app.py` to find bugs.\nبرای تست، فایل `app.py` را اجرا کن.');
  });

  it('gives the same result when run twice', async () => {
    for (const [, input] of EXAMPLES) {
      for (const level of LEVELS) {
        const once = (await run(input, level)).output;
        expect((await run(once, level)).output).toBe(once);
      }
    }
  });
});
