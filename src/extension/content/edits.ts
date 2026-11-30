import { hunkText, type Diff } from '../../core/diff';

/** Replace the characters from `start` to `end` of the original text with `text`. */
export interface Edit {
  start: number;
  end: number;
  text: string;
  /** Index of the change in the diff. */
  hunk: number;
}

/** All changes of a diff as edits to the original text, in order. */
export function diffEdits(diff: Diff): Edit[] {
  const edits: Edit[] = [];
  let pos = 0;
  diff.hunks.forEach((h, hunk) => {
    const before = hunkText(diff, h.kind === 'same' ? h.text : h.before);
    if (h.kind === 'change') {
      edits.push({
        start: pos,
        end: pos + before.length,
        text: hunkText(diff, h.after),
        hunk,
      });
    }
    pos += before.length;
  });
  return edits.map((e) => trimEdit(e, diff));
}

/** Leaves out characters that both sides share at either end, so as little as possible changes. */
function trimEdit(edit: Edit, diff: Diff): Edit {
  const h = diff.hunks[edit.hunk];
  if (h?.kind !== 'change') return edit;
  const before = hunkText(diff, h.before);
  const { text } = edit;
  let head = 0;
  while (head < before.length && head < text.length && before[head] === text[head]) head++;
  let tail = 0;
  while (
    tail < before.length - head &&
    tail < text.length - head &&
    before[before.length - 1 - tail] === text[text.length - 1 - tail]
  )
    tail++;
  return {
    ...edit,
    start: edit.start + head,
    end: edit.end - tail,
    text: text.slice(head, text.length - tail),
  };
}

/** The diff without some changes: their original text stays. Other changes keep their index. */
export function withoutChanges(diff: Diff, hunks: ReadonlySet<number>): Diff {
  return {
    ...diff,
    hunks: diff.hunks.map((h, i) =>
      h.kind === 'change' && hunks.has(i) ? { kind: 'same', text: h.before } : h,
    ),
  };
}

export function applyEdits(original: string, edits: readonly Edit[]): string {
  let out = original;
  for (const e of [...edits].sort((a, b) => b.start - a.start)) {
    out = out.slice(0, e.start) + e.text + out.slice(e.end);
  }
  return out;
}

/** The edits that turn the edited text back into the original. */
export function invertEdits(original: string, edits: readonly Edit[]): Edit[] {
  let shift = 0;
  return [...edits]
    .sort((a, b) => a.start - b.start)
    .map((e) => {
      const start = e.start + shift;
      shift += e.text.length - (e.end - e.start);
      return {
        start,
        end: start + e.text.length,
        text: original.slice(e.start, e.end),
        hunk: e.hunk,
      };
    });
}
