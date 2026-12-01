/** How to show one change: crossed-out text, new text, and the end that both sides share. */
export interface Segments {
  removed: string;
  added: string;
  shared: string;
}

const isWord = (c: string | undefined) => c !== undefined && /[\p{L}\p{N}_]/u.test(c);

/**
 * "I would like you to please write" -> "Write" shows as a removed "I would like you to please ",
 * an added "W" and a shared "rite". Without this it would read "write Write".
 */
export function segments(before: string, after: string): Segments {
  let n = 0;
  while (n < before.length && n < after.length && before.at(-1 - n) === after.at(-1 - n)) n++;

  // One more letter, if only its case differs and it starts a word on both sides.
  const a = before.at(-1 - n);
  const b = after.at(-1 - n);
  if (
    a !== undefined &&
    b !== undefined &&
    a !== b &&
    a.toLowerCase() === b.toLowerCase() &&
    !isWord(before.at(-2 - n)) &&
    !isWord(after.at(-2 - n))
  ) {
    return {
      removed: before.slice(0, before.length - n - 1),
      added: after.slice(0, after.length - n),
      shared: after.slice(after.length - n),
    };
  }

  // Share whole words only: "prior" -> "minor" must not show as "pr" -> "m" + "inor".
  const cuts = (text: string) => {
    const at = text.length - n;
    return at > 0 && isWord(text[at - 1]) && isWord(text[at]);
  };
  while (n > 0 && (cuts(before) || cuts(after))) n--;
  return {
    removed: before.slice(0, before.length - n),
    added: after.slice(0, after.length - n),
    shared: after.slice(after.length - n),
  };
}
