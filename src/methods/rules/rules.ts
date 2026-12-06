import type { Level } from '../../core/types';
import { EMOTICON, TONE_EMOJI } from './chat';
import { FA_FILLER, FA_PREPARE, FA_TELEGRAPHIC, FA_WORDY } from './persian';

/**
 * A find-and-replace rule. English rules are here; Persian (Farsi) rules are in persian.ts.
 *
 * - `find` must use the `g` flag. Add `i` to match any case. The method keeps the original
 *   capitalization ("In order to" -> "To").
 * - `replace` is literal text ('' removes the match). `$1` is not expanded; use lookarounds.
 * - `level` is the lowest level the rule applies at. Higher levels include lower ones.
 * - `startOnly` applies the rule only at the start of a sentence or list item.
 *
 * Meaning first: if a phrase can carry meaning, narrow the rule until it can't, or leave it out.
 * Every rule needs an example in tests/rules.test.ts. Add the cases it must NOT change there too.
 */
export interface Rule {
  id: string;
  level: Level;
  find: RegExp;
  replace: string;
  startOnly?: boolean;
}

type RuleBody = Omit<Rule, 'level'>;

/** Trailing spaces to remove along with a deleted phrase. */
const SP = '[ \\t]+';

/** "most the users" is not English, so these rules skip a following "the", "my", "them"... */
const NO_DETERMINER =
  '(?![ \\t]+(?:the|these|those|this|that|its|my|our|your|his|her|their|them|us|it|which|whom)\\b)';

/** After "please", these show it is a verb with an object ("please the audience"), so keep it. */
const NO_OBJECT =
  '(?!(?:the|a|an|your|my|our|their|his|her|its|this|these|those|them|him|us|me|everyone|everybody|anyone|all|both|every|any|and|or)\\b)';

/**
 * Chat extras ("lol", ":)", an emoji) are only removed when no word before them makes them the
 * object of the sentence: "End the post with lol" and "Add a 🔥" keep them.
 */
const NOT_AN_OBJECT =
  '(?<!\\b(?:with|a|an|the|say|says|said|word|words|write|type|add|use|like|as|than|is|was|means?|of|to|and|or|by|emoji|emojis|icon)[ \\t]*)';

/** Earlier in the sentence, these show a list of words is being named, not used. */
const NOT_IN_A_WORD_LIST =
  '(?<!\\b(?:such as|e\\.g\\.|i\\.e\\.|including|words?|phrases?|fillers?|terms?|avoid|say|says|said|use|using)\\b[^.!?\\n]*)';

/** Requests where "Can you X" can only mean "X", never "are you capable of X". */
const REQUEST_VERBS =
  'help me|explain|write|rewrite|summarize|summarise|fix|review|give me|show me|tell me|suggest|draft|refactor|improve|walk me through';

function phrase(id: string, source: string, replace: string): RuleBody {
  return { id, find: new RegExp(`\\b(?:${source})\\b`, 'gi'), replace };
}

/** Removes a phrase that opens a sentence, plus the space after it. */
function opener(id: string, source: string, replace = ''): RuleBody {
  const find = new RegExp(`\\b(?:${source})${replace === '' ? SP : '\\b'}`, 'gi');
  return { id, find, replace, startOnly: true };
}

/**
 * "in order" can also mean sorted, or one after another: "Put the files in order to the right",
 * "Keep the steps in order to avoid mistakes", "Run the migrations in order to avoid conflicts".
 * So "in order to" is only shortened where that can't be meant.
 */
const IN_ORDER_TO: RuleBody = {
  id: 'wordy/in-order-to',
  find: new RegExp(
    // Not after a verb that can put things in order, earlier in the same sentence.
    '(?<!\\b(?:keep|kept|put|plac|arrang|sort|order|list|number|rank|lin(?:e|ing)|organi[sz])\\w*\\b[^.!?\\n]*)' +
      // Not right after a plural, such as "the steps".
      '(?<!\\b(?!(?:was|has|does|its|as|yes|always|perhaps|sometimes|whereas)\\b)\\p{L}*[a-hj-rt-z]s[ \\t]+)' +
      '\\bin order to\\b' +
      // Not before a place or a thing ("to the right"): only before a verb.
      '(?![ \\t]+(?:the|a|an|this|that|these|those|my|your|our|their|his|her|its|each|every|all|any|some|no|it|them|him|me|us|which|whom|what)\\b|[ \\t]+\\uE000)',
    'giu',
  ),
  replace: 'to',
};

/** Exact equivalents: same meaning, fewer words. Safe at every level. */
const WORDY: RuleBody[] = [
  IN_ORDER_TO,
  phrase('wordy/so-as-to', 'so as to|in an effort to', 'to'),
  phrase('wordy/because', '(?:due|owing) to the fact that|for the reason that', 'because'),
  phrase('wordy/although', '(?:despite|in spite of) the fact that', 'although'),
  phrase('wordy/despite', 'in spite of', 'despite'),
  phrase('wordy/now', 'at this point in time|at the present time', 'now'),
  phrase('wordy/if', 'in the event that|in the case that', 'if'),
  phrase('wordy/for', 'for the purpose of', 'for'),
  phrase('wordy/regarding', '(?:with|in) regards? to', 'regarding'),
  phrase('wordy/many', `a (?:large|great) number of${NO_DETERMINER}`, 'many'),
  phrase('wordy/various', `a (?:wide )?variety of${NO_DETERMINER}`, 'various'),
  phrase('wordy/most', `the majority of${NO_DETERMINER}`, 'most'),
  phrase('wordy/before', 'prior to', 'before'),
  phrase('wordy/after', 'subsequent to', 'after'),
  phrase('wordy/during', 'during the course of', 'during'),
  phrase('wordy/except', 'with the exception of', 'except'),
  phrase('wordy/because-of', 'as a result of', 'because of'),
  phrase('wordy/so-that', 'in such a way that', 'so that'),
  phrase('wordy/how', 'the way in which', 'how'),
  phrase('wordy/why', 'the reason why', 'why'),
  phrase('wordy/regularly', 'on a regular basis', 'regularly'),
  phrase('wordy/daily', 'on a daily basis', 'daily'),
  phrase('wordy/cannot', '(?:is|are) not able to', 'cannot'),
  phrase('wordy/can', '(?:is|are) able to', 'can'),
  // "has" only: "should have the ability to" and "does it have the ability to" need more words.
  phrase('wordy/has-the-ability-to', 'has the (?:ability|capability) to', 'can'),
  phrase('wordy/must', '(?<=\\byou )are required to', 'must'),
  phrase('wordy/use', 'make use of', 'use'),
  phrase('wordy/consider', 'take into (?:account|consideration)', 'consider'),
  phrase('wordy/every', 'each and every', 'every'),
  phrase('wordy/first', 'first and foremost', 'first'),
  phrase('wordy/ensure', 'make sure that', 'ensure'),
  phrase('wordy/ensure-you', 'make sure you', 'ensure you'),
  phrase('wordy/soon', 'in the near future', 'soon'),
  phrase('wordy/always', 'at all times', 'always'),
  phrase('wordy/until', 'until such time as', 'until'),
  phrase('wordy/if-possible', '(?<=\\b(?:if|when|whenever|where|wherever) )it is (?=possible)', ''),
  opener('wordy/also', 'in addition(?=,)', 'also'),
];

/** Who a greeting can name: a group or the AI. */
const ADDRESSEE =
  '(?:there|all|everyone|guys|folks|team|claude|chatgpt|gpt|gemini|grok|copilot|ai|assistant|bot)';

/**
 * Greetings and "hope you're well", only at the very start of the prompt and only when punctuation
 * or a line break ends them: "Hello world in Rust" is a task, "Hello! Fix this." is a greeting.
 * They run first, so the request after them is at the start too.
 */
const GREETING: RuleBody[] = [
  {
    id: 'polite/greeting',
    find: new RegExp(
      `^\\s*(?:hi|hello|hey|hiya|howdy|greetings|good (?:morning|afternoon|evening)|dear)(?:[ \\t]+${ADDRESSEE})?(?![ \\t]*[!,.]*[ \\t]*world\\b)(?:[!,.]+[ \\t]*|[ \\t]*\\n)\\s*`,
      'gi',
    ),
    replace: '',
  },
  {
    id: 'polite/hope-you-are-well',
    // "Hope you are well enough to..." is not a greeting, so the sentence must end after it.
    find: new RegExp(
      `^\\s*(?:I[ \\t]+)?hope[ \\t]+(?:(?:you(?:'re|’re|[ \\t]+are)|all is)[ \\t]+(?:doing[ \\t]+)?(?:well|good|great|fine|ok|okay)|you(?:'re|’re|[ \\t]+are)[ \\t]+having[ \\t]+an?[ \\t]+(?:good|great|nice|lovely)[ \\t]+(?:day|week|weekend)|this (?:message )?finds you well)(?:[!.]*(?:[ \\t]*(?:${EMOTICON}|${TONE_EMOJI}))+[!.]*|[!.]+|(?=[ \\t]*(?:\\n|$)))\\s*`,
      'giu',
    ),
    replace: '',
  },
];

/** Politeness and filler: no instruction is lost, only tone. Order matters. */
const FILLER: RuleBody[] = [
  ...GREETING,
  // Requests first, so "I want you to please write" loses both parts.
  opener(
    'polite/i-want-you-to',
    "I(?: would|'d|’d)?(?: really)? (?:like|want|need) you to(?! (?:not|never|know|understand|think)\\b)",
  ),
  {
    id: 'polite/i-want-you-to-after-comma',
    find: new RegExp(
      `(?<=, )I (?:would like|want|need) you to(?! (?:not|never|know|understand|think)\\b)${SP}`,
      'gi',
    ),
    replace: '',
  },
  opener('polite/i-would-like-to-know', "I(?: would|'d|’d)(?: really)? like to know", 'tell me'),
  opener('polite/i-was-wondering', 'I was wondering if you (?:could|can)'),
  opener('polite/could-you-please', '(?:can|could|would|will) you (?:please|kindly)'),
  {
    id: 'polite/could-you',
    find: new RegExp(`\\b(?:can|could|would) you${SP}(?=(?:${REQUEST_VERBS})\\b)`, 'gi'),
    replace: '',
    startOnly: true,
  },
  // "please" is only removed where it is clearly polite. Elsewhere it may be a verb.
  {
    id: 'polite/please',
    find: new RegExp(`\\bplease,?${SP}${NO_OBJECT}`, 'gi'),
    replace: '',
    startOnly: true,
  },
  {
    id: 'polite/please-mid',
    find: new RegExp(`(?<=(?:,|, so|\\b(?:also|then|but)) )please${SP}${NO_OBJECT}`, 'gi'),
    replace: '',
  },
  { id: 'polite/please-end', find: /,[ \t]*please(?=[ \t]*(?:[.!?]|$))/gim, replace: '' },
  // "pls" and "plz" are never verbs. Lowercase after the first letter: "PLS" is Partial Least Squares.
  {
    id: 'polite/pls',
    find: /(?<![\p{L}\p{N}._/-])[Pp]l(?:s|z|ss|zz)(?![\p{L}\p{N}_./-]),?[ \t]+(?=[\p{L}])/gu,
    replace: '',
  },
  {
    id: 'polite/pls-end',
    find: /,?[ \t]+[Pp]l(?:s|z|ss|zz)(?![\p{L}\p{N}_])(?=[ \t]*(?:[.!?]|$))/gmu,
    replace: '',
  },
  // Only at the start: "Kindly review..." is polite, "respond kindly" is an instruction.
  opener('polite/kindly', 'kindly'),
  {
    // At the very end, after a sentence or on its own line. Not after a colon: "Write:\nthanks" is data.
    id: 'polite/thanks-at-the-end',
    find: new RegExp(
      `(?:(?<=[.!?])\\s+|(?<![:\\s])[ \\t]*\\n\\s*)(?:thanks|thank you|thank u|thx|thnx|ty|tysm|tyvm|many thanks|cheers)(?: (?:so|very) much| a (?:lot|ton|bunch))?(?: in advance| for (?:your|the) help)?[.!]*(?:[ \\t]*(?:${EMOTICON}|${TONE_EMOJI}))*\\s*$`,
      'giu',
    ),
    replace: '',
  },
  opener(
    'filler/i-have-a-question',
    "(?:I (?:have|had|got)|I've got|I’ve got) (?:a |one )?(?:quick |small |short )?question(?: for you)?[:.,]|quick question[:.,]",
  ),
  // "So that it works, ..." and "So far, ..." are kept.
  opener('filler/so', 'so(?: (?:basically|yeah|like))?,|so basically|ok(?:ay)? so,?'),
  opener(
    'filler/it-is-important-to-note',
    'it is (?:important|worth) (?:to note|noting|mentioning) that',
  ),
  opener('filler/it-should-be-noted', 'it should be noted that'),
  opener('filler/note-that', '(?:note|be aware|keep in mind|bear in mind) that'),
  opener('filler/as-mentioned', 'as (?:I )?mentioned (?:above|before|earlier|previously),'),
  opener('filler/as-you-can-see', 'as you can see,'),
  opener(
    'filler/sentence-adverb',
    '(?:basically|essentially|actually|honestly|literally|anyway|anyways|well|you know|I mean),',
  ),
  {
    // "fix it, you know, today": the filler and both commas go. Not in a list of words
    // ("Avoid words such as basically, honestly, literally").
    id: 'filler/you-know-mid',
    find: new RegExp(
      `${NOT_IN_A_WORD_LIST},[ \\t]+(?:you know|like|basically|honestly|literally)[ \\t]*,(?=[ \\t])`,
      'gi',
    ),
    replace: '',
  },
  {
    // "another library, I mean, pandas is fine": a rewording follows, so one comma stays.
    id: 'filler/i-mean-mid',
    find: new RegExp(`${NOT_IN_A_WORD_LIST},[ \\t]+I mean[ \\t]*,(?=[ \\t])`, 'gi'),
    replace: ',',
  },
  {
    id: 'filler/lol',
    find: new RegExp(
      `${NOT_AN_OBJECT}[ \\t]+(?:lol|lmao|lmfao|rofl|ha(?:ha)+|he(?:he)+|xd)(?=[ \\t]*(?:[.!?]|$))`,
      'gim',
    ),
    replace: '',
  },
  {
    id: 'filler/emoticon',
    find: new RegExp(`${NOT_AN_OBJECT}[ \\t]+${EMOTICON}(?=[ \\t]*(?:[.!?]|$))`, 'gim'),
    replace: '',
  },
  {
    // "Why???" -> "Why?", "Stop!!!" -> "Stop!". Not "(?!" in a regex, or "sudo !!".
    id: 'noise/repeated-punctuation',
    find: /(?<=[\p{L}\p{M}\p{N})"'”’»][!?؟])[!?؟]+(?=[\s"'”’»)]|$)/gu,
    replace: '',
  },
  opener('filler/make-sure-to', '(?:make|be) sure to(?! not\\b)'),
  opener('filler/you-should-always', 'you (?:should|must)(?= (?:always|never)\\b)'),
  {
    id: 'filler/whether-or-not',
    find: /(?<=\b(?:know|tell me|check|decide|determine|see|verify|confirm|indicate|ask) )whether or not\b/gi,
    replace: 'whether',
  },
];

/** Intensifiers, hedges and articles: shorter, more telegraphic text. Review the result. */
const TELEGRAPHIC: RuleBody[] = [
  {
    id: 'hedge/intensifiers',
    // "not very good" and "how very odd" are kept.
    find: new RegExp(
      `(?<!(?:\\bnot|n't|n’t|\\bhow|\\bso)[ \\t])\\b(?:very|really|basically|actually|definitely|certainly)${SP}(?=\\p{L})`,
      'giu',
    ),
    replace: '',
  },
  {
    // "slowwww" -> "slow", "خیلیییی" -> "خیلی": three or more of one letter at the end of a word.
    // e and o keep two ("seeee" -> "see", "tooo" -> "too"). Not a word of one repeated letter
    // ("xxx", "www", "AAA"), and not a word with a digit, #, _ or a dot in it ("0xfff", "#ffffff").
    id: 'noise/stretched-word',
    find: /(?<![\p{N}#_@/\\.-][\p{L}\p{M}]*)(?:(?<=\p{L}(?![eEoO])(\p{L}))\1{2,}|(?<=\p{L}\2([eEoO]))\2+)(?![\p{L}\p{M}\p{N}_])/gu,
    replace: '',
  },
  {
    // Emoji that only add tone, at the end of a line: "Fix this 🙏". "End the post with 🔥" keeps it.
    id: 'noise/emoji',
    find: new RegExp(`${NOT_AN_OBJECT}[ \\t]*(?:${TONE_EMOJI}[ \\t]*)+(?=[.!?؟]*[ \\t]*$)`, 'gimu'),
    replace: '',
  },
  // Keeps the doubt: "I think that the key expired" must not become a fact.
  opener('hedge/i-think-that', 'I (?:think|believe) that', 'maybe'),
  opener('hedge/in-my-opinion', 'in my opinion,?'),
  {
    id: 'article/drop',
    // Lowercase only, so names like "Plan A" are kept. "a few" is not "few"; "let a be" is a name.
    find: new RegExp(
      `(?<!\\b(?:let|set|option|plan|class|type|grade|group|variant|variable|column)[ \\t])\\b(?:the|a|an)${SP}(?!(?:few|little|lot|bit|couple|be|is|and|or|equals|more|less)\\b)(?=[\\p{L}\\uE000])`,
      'gu',
    ),
    replace: '',
  },
];

/**
 * Applied last, at every level. Cautious on purpose: spaces and commas can be data, so tabs, empty
 * cells, leading indentation and ".gitignore" are left alone.
 */
const COLLAPSE: RuleBody = { id: 'space/collapse', find: /(?<=\S) {2,}(?=\S)/g, replace: ' ' };

const TIDY: RuleBody[] = [
  { id: 'space/trailing', find: /(?<=\S) +$/gm, replace: '' },
  COLLAPSE,
  // The Persian comma "،" too.
  { id: 'space/before-comma', find: /(?<=\S) +(?=[,،](?:\s|$))/g, replace: '' },
  { id: 'space/blank-lines', find: /\n{3,}/g, replace: '\n\n' },
];

const at = (level: Level, rules: RuleBody[]): Rule[] => rules.map((r) => ({ ...r, level }));

export const RULES: Rule[] = [
  ...at('light', [...WORDY, ...FA_WORDY]),
  ...at('normal', [...FILLER, ...FA_FILLER]),
  ...at('aggressive', [...TELEGRAPHIC, ...FA_TELEGRAPHIC]),
];
export const CLEANUP: Rule[] = at('light', TIDY);
/**
 * Applied first, at every level, so phrases match with extra spaces too ("I  would like you to"),
 * and Persian words written with the stretch mark ("لطفـــاً").
 */
export const PREPARE: Rule[] = at('light', [COLLAPSE, ...FA_PREPARE]);
