import { siteFor } from '../shared/sites';

/**
 * The part of an element that is on screen. A long message makes the editor taller than the box
 * that scrolls it, so the parents that cut it off are taken into account.
 */
export function visibleBox(element: HTMLElement): DOMRect {
  let { top, bottom, left, right } = element.getBoundingClientRect();
  for (let e = element.parentElement; e && e !== document.body; e = e.parentElement) {
    const style = getComputedStyle(e);
    if (style.overflowX === 'visible' && style.overflowY === 'visible') continue;
    const r = e.getBoundingClientRect();
    top = Math.max(top, r.top);
    bottom = Math.min(bottom, r.bottom);
    left = Math.max(left, r.left);
    right = Math.min(right, r.right);
  }
  top = Math.max(top, 0);
  bottom = Math.min(bottom, innerHeight);
  left = Math.max(left, 0);
  right = Math.min(right, innerWidth);
  return new DOMRect(left, top, Math.max(right - left, 0), Math.max(bottom - top, 0));
}

function isVisible(element: HTMLElement): boolean {
  const box = visibleBox(element);
  if (box.width <= 100 || box.height <= 10) return false;
  // Not under a dialog. A few points, because buttons inside the box may cover some of it.
  const y = box.top + box.height / 2;
  return [box.left + 2, box.left + box.width / 2, box.right - 2].some((x) => {
    const hit = document.elementFromPoint(x, y);
    return hit !== null && (element.contains(hit) || hit.tagName === 'PROMPT-ZIPPER');
  });
}

/** The message box, or undefined if there is none on screen. Does not read what is in it. */
export function findComposer(): HTMLElement | undefined {
  for (const selector of siteFor(location.href)?.composers ?? []) {
    const found = [...document.querySelectorAll<HTMLElement>(selector)].filter(isVisible);
    if (found.length > 0)
      return found.find((e) => e.contains(document.activeElement)) ?? found.at(-1);
  }
  return undefined;
}

/** The box drawn around the message box, with its buttons. A guess from sizes: sites name it differently. */
export function composerCard(composer: HTMLElement): DOMRect {
  const box = visibleBox(composer);
  let card = box;
  for (let e = composer.parentElement; e && e !== document.body; e = e.parentElement) {
    const r = visibleBox(e);
    if (r.width > box.width + 160 || r.height > box.height + 200) break;
    if (r.width >= card.width && r.height >= card.height) card = r;
  }
  return card;
}
