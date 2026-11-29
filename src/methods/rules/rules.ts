import type { Level } from '../../core/types';

/**
 * A find-and-replace rule.
 *
 * - `find` must use the `g` flag. Add `i` to match any case. The method keeps the original
 *   capitalization ("In order to" -> "To").
 * - `replace` is literal text ('' removes the match). `$1` is not expanded; use lookarounds.
 * - `level` is the lowest level the rule applies at. Higher levels include lower ones.
 * - `startOnly` applies the rule only at the start of a sentence, line or list item.
 *
 * Every rule needs at least one example in tests/rules.test.ts.
 */
export interface Rule {
  id: string;
  level: Level;
  find: RegExp;
  replace: string;
  startOnly?: boolean;
}

/** Trailing spaces to remove along with a deleted phrase. */
const SP = '[ \\t]+';

/** "please" after these words is a verb ("will please the audience"), so it is kept. */
const NOT_VERB = `(?<!\\b(?:to|will|would|can|could|should|must|might|may|shall|not|n't)[ \\t]+)`;

function words(list: string): string {
  return list
    .trim()
    .split(/\s*\|\s*/)
    .join('|');
}

/** Exact equivalents: same meaning, fewer words. Safe at every level. */
const WORDY: Rule[] = [
  { id: 'wordy/in-order-to', find: /\bin order to\b/gi, replace: 'to' },
  {
    id: 'wordy/due-to-the-fact-that',
    find: /\b(?:due|owing) to the fact that\b/gi,
    replace: 'because',
  },
  {
    id: 'wordy/despite-the-fact-that',
    find: /\b(?:despite|in spite of) the fact that\b/gi,
    replace: 'although',
  },
  {
    id: 'wordy/at-this-time',
    find: /\bat (?:this|the present) (?:point in )?time\b/gi,
    replace: 'now',
  },
  { id: 'wordy/in-the-event-that', find: /\bin the event that\b/gi, replace: 'if' },
  { id: 'wordy/for-the-purpose-of', find: /\bfor the purpose of\b/gi, replace: 'for' },
  { id: 'wordy/with-regard-to', find: /\b(?:with|in) regards? to\b/gi, replace: 'about' },
  { id: 'wordy/a-large-number-of', find: /\ba (?:large|great) number of\b/gi, replace: 'many' },
  { id: 'wordy/the-majority-of', find: /\b(?:the|a) majority of\b/gi, replace: 'most' },
  { id: 'wordy/prior-to', find: /\bprior to\b/gi, replace: 'before' },
  { id: 'wordy/subsequent-to', find: /\bsubsequent to\b/gi, replace: 'after' },
  { id: 'wordy/is-able-to', find: /\b(?:is|are) able to\b/gi, replace: 'can' },
  {
    id: 'wordy/has-the-ability-to',
    find: /\b(?:has|have) the (?:ability|capability) to\b/gi,
    replace: 'can',
  },
  { id: 'wordy/make-use-of', find: /\bmake use of\b/gi, replace: 'use' },
  { id: 'wordy/each-and-every', find: /\beach and every\b/gi, replace: 'every' },
  { id: 'wordy/first-and-foremost', find: /\bfirst and foremost\b/gi, replace: 'first' },
  { id: 'wordy/make-sure-that', find: /\bmake sure that\b/gi, replace: 'ensure' },
  { id: 'wordy/in-the-near-future', find: /\bin the near future\b/gi, replace: 'soon' },
  { id: 'wordy/at-all-times', find: /\bat all times\b/gi, replace: 'always' },
  { id: 'wordy/until-such-time-as', find: /\buntil such time as\b/gi, replace: 'until' },
].map((r) => ({ ...r, level: 'light' as const }));

/** Politeness and filler: no instruction is lost, only tone. Order matters. */
const FILLER: Rule[] = [
  // Before "please", so "I want you to please write" loses both.
  {
    id: 'polite/i-want-you-to',
    find: new RegExp(`\\bI (?:would like|want|need) you to${SP}`, 'gi'),
    replace: '',
  },
  {
    id: 'polite/i-was-wondering',
    find: new RegExp(`\\bI was wondering if you could${SP}`, 'gi'),
    replace: '',
  },
  { id: 'polite/please', find: new RegExp(`${NOT_VERB}\\bplease,?${SP}`, 'gi'), replace: '' },
  {
    id: 'polite/please-end',
    find: new RegExp(`,?[ \\t]*${NOT_VERB}\\bplease\\b(?=[ \\t]*(?:[.!?]|$))`, 'gim'),
    replace: '',
  },
  // Only at sentence start: "Kindly review..." is polite, "respond kindly" is an instruction.
  { id: 'polite/kindly', find: new RegExp(`\\bkindly${SP}`, 'gi'), replace: '', startOnly: true },
  {
    id: 'polite/thanks-in-advance',
    find: /[ \t]*\b(?:thanks|thank you) in advance\b[.!]?/gi,
    replace: '',
  },
  {
    id: 'filler/it-is-important-to-note',
    find: new RegExp(`\\bit is (?:important|worth) (?:to note|noting) that${SP}`, 'gi'),
    replace: '',
  },
  {
    id: 'filler/it-should-be-noted',
    find: new RegExp(`\\bit should be noted that${SP}`, 'gi'),
    replace: '',
  },
  {
    id: 'filler/note-that',
    find: new RegExp(`\\bnote that${SP}`, 'gi'),
    replace: '',
    startOnly: true,
  },
  { id: 'filler/whether-or-not', find: /\bwhether or not\b/gi, replace: 'whether' },
].map((r) => ({ ...r, level: 'normal' as const }));

/** Hedges, intensifiers and articles: shorter, more telegraphic text. Review the result. */
const TELEGRAPHIC: Rule[] = [
  {
    id: 'hedge/intensifiers',
    find: new RegExp(
      `\\b(?:${words('very | really | quite | basically | actually | literally | definitely | certainly')})${SP}`,
      'gi',
    ),
    replace: '',
  },
  {
    id: 'hedge/i-think-that',
    find: new RegExp(`\\bI (?:think|believe) that${SP}`, 'gi'),
    replace: '',
  },
  { id: 'hedge/in-my-opinion', find: new RegExp(`\\bin my opinion,?${SP}`, 'gi'), replace: '' },
  // Lowercase only, so sentence-initial "The"/"A" and names like "Plan A" are kept.
  { id: 'article/drop', find: new RegExp(`\\b(?:the|a|an)${SP}`, 'g'), replace: '' },
].map((r) => ({ ...r, level: 'aggressive' as const }));

/** Applied last, at every level, to tidy the gaps other rules leave behind. */
export const CLEANUP: Rule[] = [
  { id: 'space/trailing', find: /[ \t]+$/gm, replace: '' },
  { id: 'space/collapse', find: /(?<=\S)[ \t]{2,}/g, replace: ' ' },
  { id: 'space/before-punctuation', find: /(?<=\S)[ \t]+(?=[,.;:!?])/g, replace: '' },
  { id: 'space/double-comma', find: /,(?=[ \t]*,)/g, replace: '' },
  { id: 'space/blank-lines', find: /\n{3,}/g, replace: '\n\n' },
].map((r) => ({ ...r, level: 'light' as const }));

export const RULES: Rule[] = [...WORDY, ...FILLER, ...TELEGRAPHIC];
