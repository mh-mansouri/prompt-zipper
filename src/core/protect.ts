/**
 * Protected spans: parts of a prompt that no method may change (code, URLs, quotes, numbers,
 * template placeholders). They are swapped for markers before a method runs and swapped back
 * afterwards.
 *
 * A marker is three Unicode private-use characters: OPEN, one character that encodes the span's
 * index, and CLOSE. Markers contain no letters, digits or spaces, so rules cannot match them.
 */

const OPEN = '';
const CLOSE = '';
const INDEX_BASE = 0xe100;
const MAX_SPANS = 0xf8ff - INDEX_BASE;
const MARKER = /([-])/g;

/**
 * Order matters: earlier patterns are masked first. A later pattern may contain an earlier
 * marker (e.g. inline code inside a quote); restore() handles that nesting.
 */
const PATTERNS: readonly { kind: string; regex: RegExp }[] = [
  { kind: 'code-block', regex: /```[\s\S]*?```|~~~[\s\S]*?~~~/g },
  { kind: 'inline-code', regex: /`[^`\n]+`/g },
  { kind: 'placeholder', regex: /\{\{[^}]*\}\}|\$\{[^}]*\}/g },
  { kind: 'quote', regex: /"[^"\n]*"|“[^”\n]*”/g },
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
  return OPEN + String.fromCharCode(INDEX_BASE + index) + CLOSE;
}

export function protect(input: string): Masked {
  const spans: ProtectedSpan[] = [];
  let masked = input;
  for (const { kind, regex } of PATTERNS) {
    masked = masked.replace(regex, (match) => {
      if (spans.length >= MAX_SPANS) return match;
      spans.push({ kind, text: match });
      return marker(spans.length - 1);
    });
  }
  return { masked, spans };
}

export type RestoreResult = { ok: true; text: string } | { ok: false; reason: string };

/** Puts the spans back. Fails if a method removed, duplicated or altered any marker. */
export function restore(masked: string, spans: readonly ProtectedSpan[]): RestoreResult {
  const seen = new Array<number>(spans.length).fill(0);
  let text = masked;
  // Spans can nest, so keep restoring until no markers are left.
  for (let pass = 0; pass <= spans.length && text.includes(OPEN); pass++) {
    text = text.replace(MARKER, (match, code: string) => {
      const i = code.charCodeAt(0) - INDEX_BASE;
      const span = spans[i];
      if (span === undefined) return match;
      seen[i] = (seen[i] ?? 0) + 1;
      return span.text;
    });
  }
  if (text.includes(OPEN) || text.includes(CLOSE)) {
    return { ok: false, reason: 'unknown or broken marker in output' };
  }
  const bad = seen.findIndex((count) => count !== 1);
  if (bad !== -1) {
    return { ok: false, reason: `protected span ${bad} appears ${seen[bad]} times` };
  }
  return { ok: true, text };
}

/** Replaces any markers in a snippet with their text, without checks. For display only. */
export function unmask(snippet: string, spans: readonly ProtectedSpan[]): string {
  let text = snippet;
  for (let pass = 0; pass <= spans.length && text.includes(OPEN); pass++) {
    text = text.replace(MARKER, (match, code: string) => {
      return spans[code.charCodeAt(0) - INDEX_BASE]?.text ?? match;
    });
  }
  return text;
}
