import type { Rule } from './rules';

type RuleBody = Omit<Rule, 'level'>;

/**
 * Rules for Persian (Farsi) prompts. Why each phrase is safe, and the sources:
 * docs/research/2026-12-04-persian-rules.md. The rules in rules.ts explain the fields.
 *
 * Writing a phrase here:
 * - "~" means a half-space (ZWNJ), a space or nothing, because people type "می‌خواهم",
 *   "می خواهم" and "میخواهم".
 * - ی and ک also match the Arabic letters ي, ى and ك that some keyboards type.
 * - JavaScript's \b only knows the letters A to Z, so word edges are written out (START, END).
 * - Persian has no capital letters, so nothing is capitalized after a removal.
 */

/** Letters, marks (the tanween in "لطفاً", the kasra), digits and the half-space are word parts. */
const WORD = '\\p{L}\\p{M}\\p{N}\\u200C';
const START = `(?<![${WORD}])`;
const END = `(?![${WORD}])`;
const SP = '[ \\t]+';

const LETTERS: Record<string, string> = { ی: '[یيى]', ک: '[کك]', '~': '[\\u200C ]?' };

/** A Persian phrase as a regex source, with the notes above applied. */
function fa(source: string): string {
  return source.replace(/[یک~]/g, (c) => LETTERS[c] ?? c);
}

const re = (source: string, flags = 'gu') => new RegExp(source, flags);

function phrase(id: string, source: string, replace: string): RuleBody {
  return { id, find: re(`${START}(?:${fa(source)})${END}`), replace };
}

/** Removes a phrase that opens a sentence, plus the space after it, or replaces it. */
function opener(id: string, source: string, replace = ''): RuleBody {
  const tail = replace === '' ? SP : END;
  return { id, find: re(`${START}(?:${fa(source)})${tail}`), replace, startOnly: true };
}

/** "به منظورِ من" is "my meaning", not "for me": these block the rule. */
const PERSON = '(?:من|تو|او|ما|شما|آن~ها|ایشان|وی|کاربر)';

/** Exact equivalents: same meaning, fewer words. Safe at every level. */
export const FA_WORDY: RuleBody[] = [
  phrase('fa/wordy/in-order-to', `به منظور\\u0650?(?! ${PERSON}${END})`, 'برای'),
  // Not "به خاطر اینکه": it can also mean "so that" ("به خاطر اینکه دیر نرسیم").
  phrase('fa/wordy/because', 'به (?:دلیل|علت|سبب) (?:این~که|آن~که)', 'چون'),
  phrase('fa/wordy/although', '(?:علی~رغم|به رغم|با وجود) (?:این~که|آن~که)', 'با اینکه'),
  // "در حالِ حاضرِ خود" (in its present state) is not "now".
  phrase('fa/wordy/now', `در حال\\u0650? حاضر(?! (?:خود|خودش|آن|این)${END})`, 'اکنون'),
  phrase('fa/wordy/except', 'به استثنای', 'به جز'),
  // "تعداد زیادی فایل" stays: "بسیاری" needs "از" after it.
  phrase('fa/wordy/many', `تعداد زیادی(?= از${END})`, 'بسیاری'),
  {
    // "به صورت روزانه" -> "روزانه": only the first two words go.
    id: 'fa/wordy/daily',
    find: re(`${START}${fa('به (?:صورت|طور) ')}(?=${fa('(?:روزانه|هفتگی|ماهانه|سالانه)')}${END})`),
    replace: '',
  },
  // Style guides prefer «است» to «می‌باشد».
  phrase('fa/wordy/is', 'می~باشد', 'است'),
  phrase('fa/wordy/are', 'می~باشند', 'هستند'),
  phrase('fa/wordy/is-not', 'نمی~باشد', 'نیست'),
  phrase('fa/wordy/are-not', 'نمی~باشند', 'نیستند'),
  // Only at the start: mid-sentence, "در صورتی که" can mean "whereas" ("او رفت، در صورتی که ...").
  opener('fa/wordy/if', 'در~صورتی~که', 'اگر'),
  // Only at the start: "این را به عنوان مثال استفاده کن" means "use this as an example".
  opener('fa/wordy/for-example', '(?:به عنوان|برای|به طور) مثال', 'مثلاً'),
];

/** "Please", with and without the tanween, and the common spelling "لطفن". */
const PLEASE = fa('لطف(?:اً|ًا|ا|ن)|خواهش(?:اً|ًا|ا)');

const THANKS = fa(
  '(?:(?:خیلی|بسیار|پیشاپیش|از قبل) )?(?:از (?:شما|تو|کمک شما|لطف شما|همکاری شما) )?' +
    '(?:ممنونم|ممنون|متشکرم|متشکر|سپاسگزارم|مرسی|سپاس)' +
    '(?: از (?:شما|تو|کمکتون|کمکت|کمک شما|لطفتون|لطفت|لطف شما|همکاری شما))?' +
    '|با (?:تشکر|سپاس)(?: (?:فراوان|از شما))?',
);

/** Politeness and filler: no instruction is lost, only tone. */
export const FA_FILLER: RuleBody[] = [
  // "I ask you to": always aimed at the AI. "می‌خواهم ..." alone is the user's own goal, so it stays.
  opener(
    'fa/polite/i-want-you-to',
    '(?:از (?:شما|تو)|ازت(?:ون)?) (?:می~خواهم|می~خوام|(?:خواهش|تقاضا|درخواست) می~کنم|(?:تقاضا|درخواست) دارم)(?: که)?',
  ),
  opener(
    'fa/polite/grateful-if',
    '(?:(?:خیلی|بسیار) )?(?:ممنون|متشکر|سپاسگزار|خوشحال) (?:می~شوم|می~شم|خواهم شد) (?:اگر|اگه)(?: (?:بتوانید|بتونید|بتوانی|بتونی))?',
  ),
  // Only at the start: mid-sentence, "بی‌زحمت" can mean "effortless" ("یک روش بی‌زحمت").
  opener('fa/polite/no-trouble', 'بی~زحمت،?|(?:اگر|اگه) زحمتی نیست،?'),
  opener('fa/polite/i-beg', 'خواهش می~کنم،?'),
  // «لطفاً» is only ever polite, so it goes wherever it is, outside quotes and code.
  {
    id: 'fa/polite/please',
    find: re(`${START}(?:${PLEASE})(?:[ \\t]*،)?${SP}(?=[\\p{L}\\uE000])`),
    replace: '',
  },
  {
    id: 'fa/polite/please-end',
    find: re(`(?:[ \\t]*،)?${SP}(?:${PLEASE})${END}(?=[ \\t]*(?:[.!?؟]|$))`, 'gmu'),
    replace: '',
  },
  {
    // At the very end, after a sentence or on its own line. Not after a colon: "متن:\nممنون" is data.
    id: 'fa/polite/thanks-at-the-end',
    find: re(`(?:(?<=[.!?؟])\\s+|(?<![:\\s])[ \\t]*\\n\\s*)(?:${THANKS})[.!]*\\s*$`),
    replace: '',
  },
  opener('fa/filler/worth-noting', '(?:لازم به ذکر است|شایان ذکر است|قابل ذکر است)(?: که)?،?'),
  opener('fa/filler/note-that', '(?:توجه (?:داشته باشید|داشته باش|کنید|کن)|دقت (?:کنید|کن)) که'),
  opener(
    'fa/filler/as-mentioned',
    '(?:(?:همان~طور|همون~طور) که|چنان~که) (?:قبلاً|قبلا|پیش~تر|بالاتر|در بالا) (?:گفتم|گفته شد|اشاره شد|اشاره کردم|ذکر شد|ذکر کردم|توضیح دادم)،',
  ),
  opener('fa/filler/sentence-adverb', '(?:در واقع|در حقیقت|راستش|اساساً|اساسا)،'),
];

/**
 * Hedges: shorter, more telegraphic text. Review the result. Intensifiers such as "خیلی" are left
 * alone: "خیلی خوب نیست" (not very good) and "خیلی از کاربران" (many users) would change meaning.
 */
export const FA_TELEGRAPHIC: RuleBody[] = [
  // Keeps the doubt: "فکر می‌کنم که کلید منقضی شده" must not become a fact.
  opener('fa/hedge/i-think-that', '(?:فکر|گمان) می~کنم که', 'شاید'),
  // "به نظرم می‌رسد" (it seems to me) is a verb, not a hedge to drop.
  opener('fa/hedge/in-my-opinion', '(?:به نظر من|به نظرم|از نظر من)(?![ \\t]*می~رس)،?'),
];
