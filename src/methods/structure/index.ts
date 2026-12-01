import { countTokens } from '../../core/tokens';
import type { Change, Compressor } from '../../core/types';

/**
 * Structure: shortens how instructions are laid out, not how they are worded.
 *
 * - Normal: removes a rule that repeats in the same list, and merges neighboring rules that share
 *   an opening ("Do not a. Do not b. Do not c." -> "Do not: a; b; c.").
 * - Aggressive: also removes bold markers, and divider lines right above a heading.
 *
 * It does not turn paragraphs into bullets: on the benchmark that made 20 of 21 paragraphs longer.
 *
 * Merges use a colon and semicolons, never "and"/"or". "Never ask users to log in or store
 * passwords" would mean something else than the two rules it came from.
 */

/** Openings that apply to everything after them, and mean the same in any order. */
const PREFIXES = [
  'You must not',
  'You must never',
  'You must',
  'You should not',
  'You should',
  'Do not',
  "Don't",
  'Don’t',
  'Never',
  'Always',
];

/** Rules that hold all the time. Repeating one changes nothing, unlike repeating a step. */
const CONSTRAINT =
  /^(?:never|always|avoid|do not|don['’]t|you (?:must|should)|make sure|ensure)[ ]/i;

/** A part of a protected-span marker. Text with a marker cannot be dropped, only moved along. */
const MARKER = /[\uE000-\uF8FF]/;

/** Punctuation or words that could make an item run into the next one, or change its scope. */
const UNSAFE_ITEM =
  /[.,;:!?()[\]—–]|\b(?:but|instead|rather|except|unless|otherwise|e\.g|i\.e|etc)\b/i;

/** A next sentence that starts like this may refer to the last rule only, so don't merge it away. */
const REFERS_BACK =
  /^[ \t]*(?:this|that|these|those|it|they|instead|otherwise|unless|except|however|but|then|if so|in that case|the (?:former|latter|last|first|second))\b/i;

const BULLET = /^([ \t]*)([-*+])[ \t]+(\S.*)$/;

function splitPrefix(text: string): { prefix: string; rest: string } | undefined {
  const prefix = PREFIXES.find((p) => text.startsWith(`${p} `));
  return prefix === undefined ? undefined : { prefix, rest: text.slice(prefix.length + 1) };
}

function isSafeItem(rest: string): boolean {
  return !UNSAFE_ITEM.test(rest) && rest !== '' && rest === rest.trim();
}

/** Same rule, apart from its first letter's case, spacing and the final period. */
function sameRuleKey(text: string): string {
  const t = text
    .trim()
    .replace(/[ \t]+/g, ' ')
    .replace(/[.!]$/, '');
  return t.charAt(0).toLowerCase() + t.slice(1);
}

interface Item {
  line: number;
  text: string;
}

/**
 * Groups of neighboring bullets at the same indentation. A bullet with nested or continued lines
 * ends its group and is left out, because those lines belong to it.
 */
function bulletLists(lines: readonly string[]): Item[][] {
  const lists: Item[][] = [];
  let list: Item[] = [];
  let shape = '';
  const close = () => {
    if (list.length > 1) lists.push(list);
    list = [];
  };
  lines.forEach((line, i) => {
    const m = BULLET.exec(line);
    const own = m ? `${m[1]}${m[2]}` : '';
    const next = lines[i + 1] ?? '';
    const continues = next.trim() !== '' && /^[ \t]*/.exec(next)![0].length > (m?.[1]?.length ?? 0);
    if (!m || continues) return close();
    if (own !== shape) close();
    shape = own;
    list.push({ line: i, text: m[3]! });
  });
  close();
  return lists;
}

function removeRepeatedRules(text: string, changes: Change[]): string {
  const lines = text.split('\n');
  const drop = new Set<number>();
  for (const list of bulletLists(lines)) {
    const seen = new Set<string>();
    for (const { line, text: item } of list) {
      if (MARKER.test(item) || !CONSTRAINT.test(item)) continue;
      const key = sameRuleKey(item);
      if (seen.has(key)) {
        drop.add(line);
        changes.push({ source: 'structure/repeated-rule', before: lines[line]!, after: '' });
      }
      seen.add(key);
    }
  }
  return lines.filter((_, i) => !drop.has(i)).join('\n');
}

/** "- Do not a / - Do not b / - Do not c" -> "Do not: / - a / - b / - c" */
function mergeLists(text: string, changes: Change[]): string {
  const lines = text.split('\n');
  for (const list of bulletLists(lines).reverse()) {
    const first = list[0]!.line;
    const above = lines[first - 1]?.trim() ?? '';
    const below = lines[first + list.length]?.trim() ?? '';
    // The new "Do not:" line must not attach to other text.
    if ((above !== '' && !/^#{1,6}[ \t]/.test(above)) || below !== '') continue;
    const parts = list.map((i) => splitPrefix(i.text.replace(/\.$/, '')));
    const prefix = parts[0]?.prefix;
    if (!prefix || !parts.every((p) => p?.prefix === prefix && isSafeItem(p.rest))) continue;

    const before = lines.slice(first, first + list.length).join('\n');
    const bullet = /^[ \t]*[-*+][ \t]+/.exec(before)![0];
    const indent = /^[ \t]*/.exec(before)![0];
    const after = `${indent}${prefix}:\n${parts.map((p) => bullet + p!.rest).join('\n')}`;
    if (countTokens(after) >= countTokens(before)) continue;
    changes.push({ source: 'structure/merge-list', before, after, atomic: true });
    lines.splice(first, list.length, ...after.split('\n'));
  }
  return lines.join('\n');
}

/** "Do not a. Do not b." -> "Do not: a; b." within one line of text. */
function mergeSentences(text: string, changes: Change[]): string {
  const lines = text.split('\n');
  return lines
    .map((line, n) => {
      // A line that continues the one above may be under its condition ("In dev:").
      const above = lines[n - 1]?.trim() ?? '';
      const starts = above === '' || /^#{1,6}[ \t]|[.!?]$/.test(above) || BULLET.test(line);
      if (!starts) return line;
      const below = lines.slice(n + 1).find((l) => l.trim() !== '') ?? '';
      // Sentences with the spaces before them. Joining the pieces gives the line back.
      const pieces = line.match(/[ \t]*\S.*?(?:[.!?](?=[ \t])|$)|[ \t]+$/g) ?? [];
      if (pieces.join('') !== line) return line;
      const out: string[] = [];
      for (let i = 0; i < pieces.length;) {
        const start = /^[ \t]*(?:[-*+>][ \t]+)?/.exec(pieces[i]!)![0];
        const run: string[] = [];
        let prefix: string | undefined;
        for (let j = i; j < pieces.length; j++) {
          const body = pieces[j]!.slice(j === i ? start.length : 0).trim();
          const part = body.endsWith('.') ? splitPrefix(body.slice(0, -1)) : undefined;
          if (!part || !isSafeItem(part.rest) || (prefix && part.prefix !== prefix)) break;
          prefix = part.prefix;
          run.push(part.rest);
        }
        const next = pieces.slice(i + run.length).find((p) => p.trim() !== '') ?? below;
        const before = pieces
          .slice(i, i + run.length)
          .join('')
          .slice(start.length);
        const after = `${prefix}: ${run.join('; ')}.`;
        const saves = run.length > 1 && countTokens(after) < countTokens(before);
        if (saves && !REFERS_BACK.test(next)) {
          changes.push({ source: 'structure/merge-sentences', before, after, atomic: true });
          out.push(start + after);
          i += run.length;
        } else {
          const keep = Math.max(run.length, 1);
          out.push(...pieces.slice(i, i + keep));
          i += keep;
        }
      }
      return out.join('');
    })
    .join('\n');
}

/** Bold text only: globs (src/**), powers (a ** b) and Python's **kwargs are left alone. */
const BOLD = /(?<![\w*/\\])\*\*(?=[\p{L}\uE000])([^*\n]*[\p{L}\uE001.:!?)])\*\*(?![\w*/\\])/gu;

function removeDecoration(text: string, changes: Change[]): string {
  return text
    .replace(BOLD, (match, inner: string) => {
      changes.push({ source: 'structure/bold', before: match, after: inner });
      return inner;
    })
    .replace(/(?<=\S[ \t]*\n\n)(?:-{3,}|\*{3,}|_{3,})[ \t]*\n\n(?=#{1,6}[ \t])/g, (match) => {
      changes.push({ source: 'structure/divider', before: match, after: '' });
      return '';
    });
}

export const structureCompressor: Compressor = {
  id: 'structure',
  name: 'Structure',
  description: 'Merges rules that start the same way and removes rules that repeat.',
  async compress(input, { level }) {
    const changes: Change[] = [];
    if (level === 'light') return { output: input, changes };
    let text = level === 'aggressive' ? removeDecoration(input, changes) : input;
    text = removeRepeatedRules(text, changes);
    // Merges come last, so the merged text in `changes` is exactly what is in the output.
    text = mergeSentences(text, changes);
    text = mergeLists(text, changes);
    return { output: text, changes };
  },
};
