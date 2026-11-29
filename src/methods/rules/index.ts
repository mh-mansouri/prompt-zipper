import type { Change, Compressor, Level } from '../../core/types';
import { CLEANUP, RULES, type Rule } from './rules';

const RANK: Record<Level, number> = { light: 0, normal: 1, aggressive: 2 };

/** Temporary mark: "capitalize the next letter". Private-use, so it never appears in input. */
const CAP = '';

/** True if `offset` is at the start of the text, a sentence, a line or a list item. */
function isSentenceStart(text: string, offset: number): boolean {
  if (/^\s*$/.test(text.slice(0, offset))) return true;
  // The start of the text counts as a line start, so a first-line "- Please..." is a sentence start.
  const before = (offset <= 12 ? '\n' : '') + text.slice(Math.max(0, offset - 12), offset);
  return /(?:[.!?]["')\]]?\s+|\n[ \t]*(?:[-*+>]|#{1,6})?[ \t]*)$/.test(before);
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
    if (replacement === '' && capital && atStart && /^\p{L}/u.test(match)) return CAP;
    return replacement;
  });
  if (!out.includes(CAP)) return out;
  return out.replace(/(\p{Ll})/gu, (_, c: string) => c.toUpperCase()).replaceAll(CAP, '');
}

export const rulesCompressor: Compressor = {
  id: 'rules',
  name: 'Rules',
  async compress(input, { level }) {
    const active = RULES.filter((r) => RANK[r.level] <= RANK[level]);
    const changes: Change[] = [];
    let text = input;
    for (const rule of [...active, ...CLEANUP]) {
      text = applyRule(text, rule, changes);
    }
    return { output: text.trim(), changes };
  },
};
