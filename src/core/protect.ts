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

/**
 * Order matters: earlier patterns are masked first. A later pattern may contain an earlier
 * marker (e.g. inline code inside a quote); restore() handles that nesting.
 */
const PATTERNS: readonly { kind: string; regex: RegExp }[] = [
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
  // Rows of data: tab-separated, space-aligned, Markdown table, or comma-separated without spaces.
  { kind: 'data-row', regex: /^[^\n]*?\S\t[^\n]*$/gm },
  { kind: 'data-row', regex: /^[^\n]*?[^\s.!?:,] {2,}\S[^\n]*?[^\s.!?:,] {2,}\S[^\n]*$/gm },
  { kind: 'data-row', regex: /^[^\n]*?\S {3,}\S[^\n]*$/gm },
  { kind: 'data-row', regex: /^[ \t]*\|[^\n]*\|[ \t]*$/gm },
  { kind: 'data-row', regex: /^(?:[^\n]*?,(?!\d{3}\b)[^\s\n]){2}[^\n]*$/gm },
  { kind: 'placeholder', regex: /\{\{[^}]*\}\}|\$\{[^}]*\}/g },
  { kind: 'tag', regex: /<\/?[A-Za-z|!][^<>\n]*>/g },
  // The opening mark cannot follow a letter or digit (5" pipe, users' data), so pairs stay in step.
  { kind: 'quote', regex: /(?<![\p{L}\p{N}])"(?:[^"\n]|\n(?![ \t]*\n))*"|“[^”]*”|«[^»]*»/gu },
  {
    kind: 'quote',
    regex: /(?<![\p{L}\p{N}])['‘](?:[^'‘’\n]|(?<=\p{L})['’](?=\p{L}))+['’](?![\p{L}\p{N}])/gu,
  },
  { kind: 'email', regex: /\b[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g },
  { kind: 'url', regex: /\b(?:https?:\/\/|www\.)[^\s<>"'`]*[^\s<>"'`.,;:!?)\]]/g },
  { kind: 'number', regex: /\b\d+(?:[.,:/-]\d+)*%?/g },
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
  for (const { kind, regex } of PATTERNS) {
    masked = masked.replace(regex, (match: string) => {
      if (match === '') return match;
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

/** Replaces any markers in a snippet with their text, without checks. For display only. */
export function unmask(snippet: string, spans: readonly ProtectedSpan[]): string {
  return expand(snippet, spans);
}
