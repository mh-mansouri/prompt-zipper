/** Where the message box is on each supported chat site. More specific selectors come first. */
const SITES: { host: string; composers: string[] }[] = [
  {
    host: 'claude.ai',
    composers: [
      '[data-testid="chat-input"][contenteditable="true"]',
      'fieldset .ProseMirror[contenteditable="true"]',
      '.ProseMirror[contenteditable="true"]',
      '[contenteditable="true"][role="textbox"]',
      '[contenteditable="true"]',
    ],
  },
];

function isVisible(element: HTMLElement): boolean {
  const box = element.getBoundingClientRect();
  return box.width > 100 && box.height > 10 && box.bottom > 0 && box.top < innerHeight;
}

/** The message box, or undefined if there is none on screen. Does not read what is in it. */
export function findComposer(): HTMLElement | undefined {
  const site = SITES.find((s) => s.host === location.hostname);
  for (const selector of site?.composers ?? []) {
    const found = [...document.querySelectorAll<HTMLElement>(selector)].filter(isVisible);
    if (found.length > 0)
      return found.find((e) => e.contains(document.activeElement)) ?? found.at(-1);
  }
  return undefined;
}

/** The box drawn around the message box, with its buttons. A guess from sizes: sites name it differently. */
export function composerCard(composer: HTMLElement): DOMRect {
  const box = composer.getBoundingClientRect();
  let card = box;
  for (let e = composer.parentElement; e && e !== document.body; e = e.parentElement) {
    const r = e.getBoundingClientRect();
    if (r.width > box.width + 160 || r.height > box.height + 200) break;
    if (r.width >= card.width && r.height >= card.height) card = r;
  }
  return card;
}
