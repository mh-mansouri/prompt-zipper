import type { Change, Compressor, Level } from '../../core/types';
import { CLEANUP, PREPARE, RULES, type Rule } from './rules';

const RANK: Record<Level, number> = { light: 0, normal: 1, aggressive: 2 };

/** Temporary mark: "capitalize the next letter". The pipeline masks any in the prompt itself. */
const CAP = '\uE002';
/** Last character of a protected-span marker (see core/protect.ts). */
const MARKER_END = '\uE001';

/** A list bullet, heading, block quote, or a number (which is masked) followed by "." or ")". */
const LIST_PREFIX = /^[ \t]*(?:[-*+>]|#{1,6}|\uE000..\uE001[.)])[ \t]+$/;
const ABBREVIATION = /\b(?:e\.g|i\.e|etc|vs|approx|no|fig)\.\s+$/i;
/**
 * A Persian "please" that opens the sentence ("لطفاً در صورتی که ..."). The sentence still starts
 * before it, as the "please" rule only removes it at a higher level.
 */
const POLITE_LEAD = /(?<![\p{L}\p{M}‌])(?:لطف(?:اً|ًا|ا|ن)|خواهش(?:اً|ًا|ا))[ \t]*،?[ \t]+$/u;

/** True if `offset` is at the start of the text, a sentence, a paragraph or a list item. */
function isSentenceStart(text: string, offset: number): boolean {
  const lineStart = text.lastIndexOf('\n', offset - 1) + 1;
  const prefix = text.slice(lineStart, offset).replace(POLITE_LEAD, '');
  if (LIST_PREFIX.test(prefix)) return true;

  if (prefix.trim() === '') {
    if (lineStart === 0) return true;
    // A wrapped line can continue a sentence, so look at how the previous line ended.
    const prevStart = text.lastIndexOf('\n', lineStart - 2) + 1;
    const prev = text.slice(prevStart, lineStart - 1).trimEnd();
    return (
      prev === '' ||
      /^[ \t]*#{1,6}[ \t]/.test(prev) ||
      /[.!?:؟]$/.test(prev) ||
      prev.endsWith(MARKER_END)
    );
  }
  // "؟" is the Persian question mark, "»" the Persian closing quote.
  return /[.!?؟]["'”’»)\]]?[ \t]+$/.test(prefix) && !ABBREVIATION.test(prefix);
}

function applyRule(text: string, rule: Rule, changes: Change[]): string {
  const out = text.replace(rule.find, (match: string, ...rest: unknown[]) => {
    const offset = rest.at(-2) as number;
    const whole = rest.at(-1) as string;
    const atStart = isSentenceStart(whole, offset);
    if (rule.startOnly && !atStart) return match;

    const capital = /^\p{Lu}/u.test(match);
    let replacement = rule.replace;
    if (capital && replacement !== '') {
      replacement = replacement.charAt(0).toUpperCase() + replacement.slice(1);
    }
    changes.push({ source: rule.id, before: match, after: replacement });

    // A removed phrase that started a sentence: capitalize the word that now starts it.
    if (replacement === '' && capital && atStart) return CAP;
    return replacement;
  });
  if (!out.includes(CAP)) return out;
  // Plain words only. An identifier such as useState or my_var keeps its case.
  return out
    .replace(/\uE002(\p{Ll})(?=\p{Ll}*(?:[\s,;:!?]|\.(?:\s|$)|$))/gu, (_, c: string) =>
      c.toUpperCase(),
    )
    .replaceAll(CAP, '');
}

export const rulesCompressor: Compressor = {
  id: 'rules',
  name: 'Rules',
  description: 'Shortens wordy phrases and removes polite filler, such as "Could you please".',
  async compress(input, { level }) {
    const active = RULES.filter((r) => RANK[r.level] <= RANK[level]);
    const changes: Change[] = [];
    let text = input;
    for (const rule of [...PREPARE, ...active, ...CLEANUP]) {
      text = applyRule(text, rule, changes);
    }
    // Drop blank lines around the prompt, but keep the first line's indentation.
    return { output: text.replace(/^(?:[ \t]*\n)+/, '').trimEnd(), changes };
  },
};
