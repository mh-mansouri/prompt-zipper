import { EMOTICON, TONE_EMOJI } from './chat';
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
  // «چون که» is only ever "because" (unlike «چون» alone, which can mean "like").
  phrase('fa/wordy/because-short', 'چون~که', 'چون'),
  // Only at the start: "این را به عنوان مثال استفاده کن" means "use this as an example".
  opener('fa/wordy/for-example', '(?:به عنوان|برای|به طور) مثال', 'مثلاً'),
];

/** "Please", with and without the tanween, and the common spelling "لطفن". */
const PLEASE = fa('لطف(?:اً|ًا|ا|ن)|خواهش(?:اً|ًا|ا)');

const THANKS = fa(
  '(?:(?:خیلی|بسیار|پیشاپیش|از قبل) )?(?:از (?:شما|تو|کمک شما|لطف شما|همکاری شما) )?' +
    '(?:ممنونم|ممنون|متشکرم|متشکر|مچکرم|سپاسگزارم|مرسی|سپاس|دمت گرم|قربونت برم|قربونت|قربانت)' +
    '(?: (?:ازت|ازتون|از (?:شما|تو|کمکتون|کمکت|کمک شما|لطفتون|لطفت|لطف شما|همکاری شما)))?' +
    '|با (?:تشکر|سپاس)(?: (?:فراوان|از شما))?',
);

/** One smiley or tone-only emoji, after a closing "thanks" or "hope you're well". */
const SMILEY = `(?:[ \\t]*(?:${EMOTICON}|${TONE_EMOJI}))`;
const TRAILING = `${SMILEY}*`;

/** The stretch mark (tatweel, U+0640) only widens a word on screen: «مـــرسی» is «مرسی». */
export const FA_PREPARE: RuleBody[] = [{ id: 'fa/tidy/tatweel', find: /ـ+/g, replace: '' }];

/** A greeting can be followed by these, before the punctuation that ends it. */
const GREETING_MORE = fa(
  '(?:وقت(?:تون|ت|تان| شما)? (?:بخیر|به خیر)|خسته نباشی(?:د)?|عزیزم|دوست من)',
);

/**
 * Greetings, only at the very start of the prompt and only when punctuation or a line break ends
 * them: «سلام را ترجمه کن» (translate "hello") is a task. They run first, so the request after them
 * is at the start too.
 */
const FA_GREETING: RuleBody[] = [
  {
    id: 'fa/polite/greeting',
    find: re(
      `^\\s*(?:${fa('سلام(?: علیکم)?|درود')}|${GREETING_MORE})(?:[ \\t]*[،,!]?[ \\t]*${GREETING_MORE})*(?![ \\t]*[!.،,]*[ \\t]*دنیا)(?:[ \\t]*[!.،,:؛]+[ \\t]*|[ \\t]*\\n)\\s*`,
    ),
    replace: '',
  },
  {
    id: 'fa/polite/hope-you-are-well',
    find: re(
      `^\\s*${fa('امیدوارم (?:که )?(?:حال(?:تون|ت|تان| شما) خوب (?:باشه|باشد)|خوب باشی(?:د)?|روز خوبی داشته باشی(?:د)?)')}(?:[!.]*${SMILEY}+[!.]*|[!.]+|(?=[ \\t]*(?:\\n|$)))\\s*`,
    ),
    replace: '',
  },
];

/** Politeness and filler: no instruction is lost, only tone. */
export const FA_FILLER: RuleBody[] = [
  ...FA_GREETING,
  // "I ask you to": always aimed at the AI. "می‌خواهم ..." alone is the user's own goal, so it stays.
  opener(
    'fa/polite/i-want-you-to',
    '(?:از (?:شما|تو)|ازت(?:ون)?) (?:می~خواهم|می~خوام|(?:خواهش|تقاضا|درخواست) می~کنم|(?:خواهش|تقاضا|درخواست) دارم)(?: که)?',
  ),
  opener(
    'fa/polite/grateful-if',
    '(?:(?:خیلی|بسیار) )?(?:ممنونت(?:ون)?|ممنون|متشکر|سپاسگزار|خوشحال) (?:می~شوم|می~شم|خواهم شد) (?:اگر|اگه)(?: (?:بتوانید|بتونید|بتوانی|بتونی))?',
  ),
  // Only at the start: mid-sentence, "بی‌زحمت" can mean "effortless" ("یک روش بی‌زحمت").
  opener('fa/polite/no-trouble', 'بی~زحمت،?|(?:اگر|اگه) زحمت(?:ی|ت|تون|تان) نیست،?'),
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
    find: re(`(?:(?<=[.!?؟])\\s+|(?<![:\\s])[ \\t]*\\n\\s*)(?:${THANKS})[.!]*${TRAILING}\\s*$`),
    replace: '',
  },
  opener(
    'fa/filler/worth-noting',
    '(?:لازم به ذکر است|لازم به ذکره|شایان ذکر است|قابل ذکر است|قابل ذکره)(?: که)?،?',
  ),
  opener(
    'fa/filler/note-that',
    '(?:توجه (?:داشته باشید|داشته باش|کنید|کن)|دقت (?:کنید|کن)|حواس(?:ت|تون|تان) (?:باشه|باشد)|یاد(?:ت|تون|تان) (?:باشه|باشد)) که',
  ),
  opener(
    'fa/filler/as-mentioned',
    '(?:(?:همان~طور|همون~طور) که|چنان~که) (?:قبلاً|قبلا|پیش~تر|بالاتر|در بالا|بالا) (?:گفتم|گفته شد|اشاره شد|اشاره کردم|ذکر شد|ذکر کردم|توضیح دادم)،',
  ),
  opener(
    'fa/filler/sentence-adverb',
    '(?:در واقع|در حقیقت|راستش|اساساً|اساسا|راستش(?: را| رو|و) (?:بخوای|بخواهی|بخواید|بخواهید)|صادقانه بگم|صادقانه بگویم)،',
  ),
  // «خوب» needs the comma: «خوب بنویس» is "write well".
  opener('fa/filler/well', 'خب،?|خوب،'),
  // With the comma only: «ببین چه خطایی می‌دهد» is an instruction ("see what error it gives").
  opener('fa/filler/look', 'ببین(?:ید)?،'),
  // Ends with punctuation: «یه سؤال دارم که جوابش را نمی‌دانم» is a sentence about the question.
  opener(
    'fa/filler/i-have-a-question',
    '(?:یه|یک) (?:سؤال|سوال)(?:ی)? (?:داشتم|دارم)(?: (?:ازت|ازتون|از شما))?[.:،]|(?:سؤالی|سوالی) (?:داشتم|دارم)[.:،]',
  ),
];

/**
 * Hedges: shorter, more telegraphic text. Review the result. Intensifiers such as "خیلی" are left
 * alone: "خیلی خوب نیست" (not very good) and "خیلی از کاربران" (many users) would change meaning.
 */
export const FA_TELEGRAPHIC: RuleBody[] = [
  // Keeps the doubt: "فکر می‌کنم که کلید منقضی شده" must not become a fact.
  // Spoken «فکر کنم» / «فک کنم» ("I guess") too, with or without «که».
  opener('fa/hedge/i-think-that', '(?:فکر|گمان) می~کنم که|(?:فکر|فک) کنم(?: که)?', 'شاید'),
  // "به نظرم می‌رسد" (it seems to me) is a verb, not a hedge to drop.
  opener('fa/hedge/in-my-opinion', '(?:به نظر من|به نظرم|از نظر من)(?![ \\t]*می~رس)،?'),
];
