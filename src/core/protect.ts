/**
 * Protected spans: parts of a prompt that no method may change (code, data, URLs, quotes, numbers,
 * template placeholders, tags). They are swapped for markers before a method runs and swapped back
 * afterwards. When in doubt, protect: protecting too much only costs a few tokens of savings.
 *
 * A marker is four Unicode private-use characters: OPEN, two characters that encode the span's
 * index, and CLOSE. Markers contain no letters, digits or spaces, so rules cannot match them.
 * Private-use characters that are already in the prompt are protected first, so they can never be
 * confused with a marker.
 */

const OPEN = '\uE000';
const CLOSE = '\uE001';
const INDEX_BASE = 0xe100;
const RADIX = 4096;
const MAX_SPANS = RADIX * RADIX;
const MARKER = /\uE000([\uE100-\uF0FF])([\uE100-\uF0FF])\uE001/g;

interface Pattern {
  kind: string;
  regex: RegExp;
  /** Extra check on a match, given its position in the whole text. */
  when?: (match: string, offset: number, whole: string) => boolean;
}

/** A comma with no space after it, as in data. Not the comma in 12,000. */
const TIGHT_COMMA = /,(?!\d{3}\b)(?=\S)/g;

/** The number of cells if every comma is tight or ends the line ("2,beta,"), otherwise 0. */
function cellCount(line: string): number {
  const text = line.trim();
  if (text === '' || /,[ \t]/.test(text)) return 0;
  const tight = (text.match(TIGHT_COMMA) ?? []).length + (text.endsWith(',') ? 1 : 0);
  return tight === 0 ? 0 : tight + 1;
}

/**
 * Is this line a row of comma-separated data, rather than a sentence with a comma list in it?
 * It is if the line above or below has the same number of cells, or if its commas are spread over
 * several words ("x,the cat,please call").
 */
function isCommaRow(line: string, offset: number, whole: string): boolean {
  const cells = cellCount(line);
  if (cells > 0) {
    const above = whole.slice(whole.lastIndexOf('\n', offset - 2) + 1, Math.max(offset - 1, 0));
    const end = offset + line.length;
    const nextEnd = whole.indexOf('\n', end + 1);
    const below = whole.slice(end + 1, nextEnd === -1 ? undefined : nextEnd);
    if (cellCount(above) === cells || cellCount(below) === cells) return true;
  }
  const words = line.split(/\s+/).map((w) => (w.match(TIGHT_COMMA) ?? []).length);
  const total = words.reduce((sum, n) => sum + n, 0);
  return total >= 2 && words.filter((n) => n > 0).length > 1;
}

/**
 * Length of the YAML front matter at the start of a Markdown file (as in SKILL.md), or 0. Every
 * line inside must look like YAML, so a prompt that only starts with a "---" divider is not one.
 */
export function frontMatterLength(text: string): number {
  const m = /^---[ \t]*\r?\n([\s\S]*?)\r?\n---[ \t]*(?=\r?\n|$)/.exec(text);
  if (!m) return 0;
  const yamlLine = /^(?:[ \t]*$|[ \t]*#|[ \t]*[\w.-]+[ \t]*:|[ \t]*-[ \t]|[ \t]+\S|\p{Co})/u;
  return (m[1] ?? '').split(/\r?\n/).every((line) => yamlLine.test(line)) ? m[0].length : 0;
}

/** Words that make a rule a rule. Emphasis on them is part of the meaning. */
const RULE_WORD =
  /\b(?:never|must|always|only|not|no|don't|do not|cannot|can't|important|critical|required|mandatory|forbidden)\b/i;

/**
 * The same in Persian: never, must (not), only, surely, always, forbidden, required, important, and
 * "don't do / write / give". \b only knows A to Z, so the word edges are written out.
 */
const FA_RULE_WORD =
  /(?<![\p{L}\p{M}‌])(?:هرگز|ن?با[یيى]د|فقط|حتماً|حتما|هم[یيى]شه|ممنوع|الزام[یيى]|ضرور[یيى]|مهم|ن(?:[کك]ن|[کك]ن[یيى]د|نو[یيى]س|نو[یيى]س[یيى]د|ده|ده[یيى]د))(?![\p{L}\p{M}‌])/u;

/** File extensions that mark a word as a file name (notes.md, run.py). Short ones are left out. */
const FILE_EXT =
  'md|mdx|txt|json|jsonc|ya?ml|toml|ini|cfg|conf|env|lock|ts|tsx|js|jsx|mjs|cjs|py|rb|go|rs|java|kt|cs|cpp|hpp|php|sh|bash|zsh|ps1|bat|sql|html?|css|scss|xml|csv|tsv|pdf|png|jpe?g|gif|svg|ipynb|log';

/**
 * Order matters: earlier patterns are masked first. A later pattern may contain an earlier
 * marker (e.g. inline code inside a quote); restore() handles that nesting.
 */
const PATTERNS: readonly Pattern[] = [
  { kind: 'private-use', regex: /[\uE000-\uF8FF]+/g },
  // A fence closes with the same characters that opened it. An unclosed fence runs to the end.
  {
    kind: 'code-block',
    regex:
      /^(?:[ \t>]|[-*+][ \t]|\d+[.)][ \t])*(`{3,}(?=[^`\n]*$)|~{3,})[^\n]*(?:\n[\s\S]*?(?:^[ \t>]*\1[`~]*[ \t]*$|(?![\s\S]))|$)/gm,
  },
  // A fence that starts in the middle of a line, as people often type in chat boxes.
  { kind: 'code-block', regex: /(`{3,})(?!`)[\s\S]*?(?:\1(?!`)|$)/g },
  { kind: 'inline-code', regex: /(`+)(?!`)[^\n]*?[^`\n]\1(?!`)/g },
  // Indented code after a blank line or at the start, but not a nested list.
  {
    kind: 'indented-code',
    regex: /(?<=^|\n[ \t]*\n)(?:(?: {4}|\t)(?![ \t]*(?:[-*+]|\d+[.)])[ \t])[^\n]*(?:\n|$))+/g,
  },
  // Rule files. YAML front matter breaks if a method adds a colon, so all of it is kept.
  {
    kind: 'front-matter',
    regex: /^---[ \t]*\r?\n[\s\S]*?\r?\n---[ \t]*(?=\r?\n|$)/g,
    when: (match, offset, whole) => offset === 0 && frontMatterLength(whole) === match.length,
  },
  // Heading text: links to a section (#setup) break if it changes. The "#" stays visible.
  { kind: 'heading', regex: /(?<=^[ \t]{0,3}#{1,6}[ \t]+)\S[^\n]*/gm },
  // Link targets and reference definitions: [text](docs/setup.md), [id]: https://...
  { kind: 'link', regex: /\]\((?:[^()\s]|\([^()\s]*\))+(?:[ \t]+"[^"\n]*")?\)/g },
  { kind: 'link', regex: /^[ \t]{0,3}\[[^\]\n]+\]:[ \t]*\S[^\n]*$/gm },
  // Rows of data: tab-separated, space-aligned, Markdown table, or comma-separated without spaces.
  { kind: 'data-row', regex: /^[^\n]*?\S\t[^\n]*$/gm },
  { kind: 'data-row', regex: /^[^\n]*?[^\s.!?:,] {2,}\S[^\n]*?[^\s.!?:,] {2,}\S[^\n]*$/gm },
  { kind: 'data-row', regex: /^[^\n]*?\S {3,}\S[^\n]*$/gm },
  { kind: 'data-row', regex: /^[ \t]*\|[^\n]*\|[ \t]*$/gm },
  { kind: 'data-row', regex: /^[^\n]*,[^\n]*$/gm, when: isCommaRow },
  { kind: 'placeholder', regex: /\{\{[^}]*\}\}|\$\{[^}]*\}/g },
  { kind: 'tag', regex: /<\/?[A-Za-z|!][^<>\n]*>/g },
  // The opening mark cannot follow a letter or digit (5" pipe, users' data), so pairs stay in step.
  { kind: 'quote', regex: /(?<![\p{L}\p{N}])"(?:[^"\n]|\n(?![ \t]*\n))*"|“[^”]*”|«[^»]*»/gu },
  {
    kind: 'quote',
    regex: /(?<![\p{L}\p{N}])['‘](?:[^'‘’\n]|(?<=\p{L})['’](?=\p{L}))+['’](?![\p{L}\p{N}])/gu,
  },
  // A comma list inside a sentence (id,name,amount). After quotes, so it can't cut one in half.
  { kind: 'comma-list', regex: /(?<!\S)[^\s,]*(?:,[^\s,]*){2,}(?<![.!?;:,])/g },
  { kind: 'email', regex: /\b[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g },
  { kind: 'url', regex: /\b(?:https?:\/\/|www\.)[^\s<>"'`]*[^\s<>"'`.,;:!?)\]]/g },
  // Imports in CLAUDE.md (@AGENTS.md, @docs/rules.md) and file paths (src/core, C:\x, ~/.claude),
  // globs included (src/**/*.ts), so their stars are never taken for bold.
  { kind: 'import', regex: /(?<![\w@./\\-])@(?=[\w~./\\-]*[./\\])[\w~./\\-]*[\w/]/g },
  {
    kind: 'path',
    regex:
      /(?<![\w./\\~:*-])(?:[A-Za-z]:[\\/]|~[\\/]|\.{1,2}[\\/]|[\\/])?(?:[\w.@*-]+[\\/])+[\w.@*-]*(?<!\.)/g,
  },
  {
    kind: 'path',
    regex: new RegExp(`(?<![\\w./\\\\-])\\.?[\\w-]+(?:\\.[\\w-]+)*\\.(?:${FILE_EXT})\\b`, 'gi'),
  },
  { kind: 'path', regex: /(?<![\w./\\-])\.[A-Za-z][\w-]*(?:\.[\w-]+)*(?=[\s.,;:!?)\]]|$)/g },
  // Emphasis on a rule (**never**, **MUST**) and rule words in capitals (NEVER, DO NOT).
  {
    kind: 'emphasis',
    regex: /\*\*[^*\n]+?\*\*|__[^_\n]+?__/g,
    when: (match) =>
      RULE_WORD.test(match) || FA_RULE_WORD.test(match) || /\b[A-Z]{2,}\b/.test(match),
  },
  {
    kind: 'emphasis',
    regex:
      /\b(?:NEVER|MUST|ALWAYS|ONLY|NOT|NO|DON'T|DO NOT|CANNOT|IMPORTANT|CRITICAL|REQUIRED|MANDATORY|FORBIDDEN)\b/g,
  },
  { kind: 'number', regex: /\b\d+(?:[.,:/-]\d+)*%?/g },
  // Persian and Arabic digits, with their own decimal "٫", thousands "٬" and percent "٪" signs.
  { kind: 'number', regex: /(?<![\p{L}\p{N}])[۰-۹٠-٩]+(?:[.,:/٫٬-][۰-۹٠-٩]+)*[%٪]?/gu },
];

export interface ProtectedSpan {
  kind: string;
  text: string;
}

export interface Masked {
  masked: string;
  spans: ProtectedSpan[];
}

function marker(index: number): string {
  const high = String.fromCharCode(INDEX_BASE + Math.floor(index / RADIX));
  const low = String.fromCharCode(INDEX_BASE + (index % RADIX));
  return OPEN + high + low + CLOSE;
}

function markerIndex(high: string, low: string): number {
  return (high.charCodeAt(0) - INDEX_BASE) * RADIX + (low.charCodeAt(0) - INDEX_BASE);
}

export function protect(input: string): Masked {
  const spans: ProtectedSpan[] = [];
  let masked = input;
  for (const { kind, regex, when } of PATTERNS) {
    masked = masked.replace(regex, (match: string, ...rest: unknown[]) => {
      if (match === '') return match;
      if (when && !when(match, rest.at(-2) as number, rest.at(-1) as string)) return match;
      if (spans.length >= MAX_SPANS) throw new Error('Prompt has too many protected spans');
      spans.push({ kind, text: match });
      return marker(spans.length - 1);
    });
  }
  return { masked, spans };
}

export type RestoreResult = { ok: true; text: string } | { ok: false; reason: string };

/** Replaces markers with their text. A span's own text is expanded by recursion (nesting). */
function expand(text: string, spans: readonly ProtectedSpan[], seen?: number[]): string {
  return text.replace(MARKER, (match, high: string, low: string) => {
    const i = markerIndex(high, low);
    const span = spans[i];
    if (span === undefined) return match;
    if (seen) seen[i] = (seen[i] ?? 0) + 1;
    // The prompt's own private-use characters are literal text, never markers.
    return span.kind === 'private-use' ? span.text : expand(span.text, spans, seen);
  });
}

/** Puts the spans back. Fails if a method removed, duplicated, altered or invented any marker. */
export function restore(masked: string, spans: readonly ProtectedSpan[]): RestoreResult {
  // Anything private-use that is not a complete, known marker is damage.
  const leftover = masked.replace(MARKER, (match, high: string, low: string) =>
    markerIndex(high, low) < spans.length ? '' : match,
  );
  if (/[\uE000-\uF8FF]/.test(leftover)) {
    return { ok: false, reason: 'unknown or broken marker in output' };
  }
  const seen = new Array<number>(spans.length).fill(0);
  const text = expand(masked, spans, seen);
  const bad = seen.findIndex((count) => count !== 1);
  if (bad !== -1) {
    return { ok: false, reason: `protected span ${bad} appears ${seen[bad]} times` };
  }
  return { ok: true, text };
}

/** The indexes of the markers in a masked text, in order of appearance. */
export function markerIndexes(masked: string): number[] {
  return [...masked.matchAll(MARKER)].map((m) => markerIndex(m[1] ?? '', m[2] ?? ''));
}

/** Visible form of a marker, which an AI model can copy safely: [[pz:12]]. */
export const VISIBLE_MARKER = /\[\[pz:(\d+)\]\]/g;

/** Writes every marker in a masked text in its visible form. */
export function showMarkers(masked: string): string {
  return masked.replace(
    MARKER,
    (_m, high: string, low: string) => `[[pz:${markerIndex(high, low)}]]`,
  );
}

/** Turns visible markers back into markers. */
export function hideMarkers(text: string): string {
  return text.replace(VISIBLE_MARKER, (_m, n: string) => marker(Number(n)));
}

/** Replaces any markers in a snippet with their text, without checks. For display only. */
export function unmask(snippet: string, spans: readonly ProtectedSpan[]): string {
  return expand(snippet, spans);
}
