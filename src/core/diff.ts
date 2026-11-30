import { restore, unmask, type ProtectedSpan, type RestoreResult } from './protect';

/**
 * Word-level diff between a prompt and its shortened version, where every change can be undone on
 * its own. It works on masked text, so a protected span is a single piece that is never split.
 */
export type Hunk =
  { kind: 'same'; text: string } | { kind: 'change'; before: string; after: string };

/** A change that must be undone as a whole: its text before and after. */
export interface AtomicPiece {
  before: string;
  after: string;
}

export interface Diff {
  /** Masked text. Use hunkText() to show it and applyDiff() to build the result. */
  hunks: Hunk[];
  spans: readonly ProtectedSpan[];
}

/** A marker, a line break, a run of spaces, a word, or any other single character. */
const TOKEN = /\uE000..\uE001|\n|[^\S\n]+|[\p{L}\p{N}_'’]+|[\s\S]/gu;

/** Beyond this many edits the diff is one big change. It keeps time and memory bounded. */
const MAX_EDITS = 3000;

export function diffTexts(
  before: string,
  after: string,
  spans: readonly ProtectedSpan[] = [],
  /** Pieces of `after` that must be undone as a whole. */
  atomic: readonly AtomicPiece[] = [],
): Diff {
  const a = before.match(TOKEN) ?? [];
  const b = after.match(TOKEN) ?? [];

  let start = 0;
  while (start < a.length && start < b.length && a[start] === b[start]) start++;
  let endA = a.length;
  let endB = b.length;
  while (endA > start && endB > start && a[endA - 1] === b[endB - 1]) {
    endA--;
    endB--;
  }

  const hunks: Hunk[] = [];
  addSame(hunks, a.slice(0, start).join(''));
  const midA = a.slice(start, endA);
  const midB = b.slice(start, endB);
  let i = 0;
  let j = 0;
  for (const [x, y] of matches(midA, midB)) {
    addChange(hunks, midA.slice(i, x).join(''), midB.slice(j, y).join(''));
    addSame(hunks, midA[x] ?? '');
    i = x + 1;
    j = y + 1;
  }
  addChange(hunks, midA.slice(i).join(''), midB.slice(j).join(''));
  addSame(hunks, a.slice(endA).join(''));
  return { hunks: joinAtomic(joinAcrossSpaces(hunks), before, after, atomic), spans };
}

/** Builds the prompt with the given changes (indexes into `hunks`) undone. */
export function applyDiff(diff: Diff, undone: ReadonlySet<number>): RestoreResult {
  const masked = diff.hunks
    .map((h, i) => (h.kind === 'same' ? h.text : undone.has(i) ? h.before : h.after))
    .join('');
  // Catches a method that moved a protected span: undoing half a move would lose or repeat it.
  return restore(masked, diff.spans);
}

/** The real text of a hunk, for display. */
export function hunkText(diff: Diff, masked: string): string {
  return unmask(masked, diff.spans);
}

function addSame(hunks: Hunk[], text: string): void {
  if (text === '') return;
  const last = hunks.at(-1);
  if (last?.kind === 'same') last.text += text;
  else hunks.push({ kind: 'same', text });
}

function addChange(hunks: Hunk[], before: string, after: string): void {
  if (before === '' && after === '') return;
  hunks.push({ kind: 'change', before, after });
}

/** Two changes with only spaces between them read better, and undo better, as one. */
function joinAcrossSpaces(hunks: Hunk[]): Hunk[] {
  const out: Hunk[] = [];
  for (const h of hunks) {
    const gap = out.at(-1);
    const prev = out.at(-2);
    if (
      h.kind === 'change' &&
      gap?.kind === 'same' &&
      prev?.kind === 'change' &&
      /^[^\S\n]+$/.test(gap.text)
    ) {
      out.pop();
      prev.before += gap.text + h.before;
      prev.after += gap.text + h.after;
    } else {
      out.push(h);
    }
  }
  return out;
}

/** Joins the hunks of each atomic piece, so it has a single undo. */
function joinAtomic(
  hunks: Hunk[],
  before: string,
  after: string,
  atomic: readonly AtomicPiece[],
): Hunk[] {
  let current = hunks;
  for (const piece of atomic) {
    if (piece.after === '') continue;
    let at = after.indexOf(piece.after);
    // Not found: a later step changed it. One undo for everything is the safe answer.
    if (at === -1) return [{ kind: 'change', before, after }];
    for (; at !== -1; at = after.indexOf(piece.after, at + 1)) {
      const end = at + piece.after.length;
      // Leave a removed line next to the piece on its own, but only if the piece is then complete.
      const tight = joinRange(current, at, end, true);
      current = tight.before.includes(piece.before)
        ? tight.hunks
        : joinRange(current, at, end, false).hunks;
    }
  }
  return current.map((h) =>
    h.kind === 'change' && h.before === h.after ? { kind: 'same', text: h.after } : h,
  );
}

/** Joins all hunks that touch a range of the new text into one change. */
function joinRange(
  hunks: readonly Hunk[],
  start: number,
  end: number,
  skipRemovedLines: boolean,
): { hunks: Hunk[]; before: string } {
  const out: Hunk[] = [];
  let group: { kind: 'change'; before: string; after: string } | undefined;
  let pos = 0;
  for (const h of hunks) {
    const text = h.kind === 'same' ? h.text : h.after;
    const from = pos;
    pos += text.length;
    const removedLine =
      skipRemovedLines &&
      h.kind === 'change' &&
      h.after === '' &&
      ((from === end && h.before.startsWith('\n')) || (from === start && h.before.endsWith('\n')));
    const outside =
      pos < start || from > end || (h.kind === 'same' && (pos <= start || from >= end));
    if (outside || removedLine) {
      out.push(h);
      continue;
    }
    // Only the part of unchanged text that lies inside the range joins the group.
    const cutStart = h.kind === 'same' ? Math.max(start - from, 0) : 0;
    const cutEnd = h.kind === 'same' ? Math.min(end - from, text.length) : text.length;
    if (cutStart > 0) out.push({ kind: 'same', text: text.slice(0, cutStart) });
    if (!group) {
      group = { kind: 'change', before: '', after: '' };
      out.push(group);
    }
    const inside = text.slice(cutStart, cutEnd);
    group.before += h.kind === 'same' ? inside : h.before;
    group.after += inside;
    if (cutEnd < text.length) out.push({ kind: 'same', text: text.slice(cutEnd) });
  }
  return { hunks: out, before: group?.before ?? '' };
}

/** Myers' O(ND) diff: index pairs of the tokens that both lists share, in order. */
function matches(a: readonly string[], b: readonly string[]): [number, number][] {
  if (a.length === 0 || b.length === 0) return [];
  const max = Math.min(a.length + b.length, MAX_EDITS);
  const offset = max + 1;
  const v = new Int32Array(2 * max + 3);
  const trace: Int32Array[] = [];

  for (let d = 0; d <= max; d++) {
    // Only diagonals -d-1..d+1 are read when walking back.
    trace.push(v.slice(offset - d - 1, offset + d + 2));
    for (let k = -d; k <= d; k += 2) {
      const down = k === -d || (k !== d && v[offset + k - 1]! < v[offset + k + 1]!);
      let x = down ? v[offset + k + 1]! : v[offset + k - 1]! + 1;
      let y = x - k;
      while (x < a.length && y < b.length && a[x] === b[y]) {
        x++;
        y++;
      }
      v[offset + k] = x;
      if (x >= a.length && y >= b.length) return walkBack(trace, a.length, b.length);
    }
  }
  return [];
}

function walkBack(trace: readonly Int32Array[], endX: number, endY: number): [number, number][] {
  const pairs: [number, number][] = [];
  let x = endX;
  let y = endY;
  for (let d = trace.length - 1; d >= 0; d--) {
    const v = trace[d]!;
    const at = (k: number) => v[k + d + 1]!;
    const k = x - y;
    const down = k === -d || (k !== d && at(k - 1) < at(k + 1));
    const prevK = down ? k + 1 : k - 1;
    const prevX = d === 0 ? 0 : at(prevK);
    const prevY = d === 0 ? 0 : prevX - prevK;
    while (x > prevX && y > prevY) {
      x--;
      y--;
      pairs.push([x, y]);
    }
    x = prevX;
    y = prevY;
  }
  return pairs.reverse();
}
