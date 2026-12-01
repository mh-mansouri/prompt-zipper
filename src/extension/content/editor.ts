import { applyEdits, type Edit } from './edits';

/**
 * Reads and edits the message box of a chat site: a rich editor (contenteditable) or a plain text
 * box (textarea).
 *
 * A rich editor is read as Markdown-like text. Only characters that really are in the page can be
 * edited. Things the editor shows in another way (code blocks, list bullets, attachments) are part
 * of the text, so rules see them, but they are never edited. In a plain text box, any text can be.
 */
export interface Snapshot {
  text: string;
  /** The editable pieces of a rich editor. Empty for a plain text box. */
  runs: Run[];
  /** A plain text box: every character is editable. */
  plain: boolean;
}

/** A piece of the text that is in one DOM text node. */
interface Run {
  start: number;
  end: number;
  node: Text;
  offset: number;
  /** The paragraph it is in. An edit must stay inside one. */
  block: Element;
}

const BLOCKS = new Set(
  'P DIV LI UL OL PRE BLOCKQUOTE H1 H2 H3 H4 H5 H6 TABLE TR HR SECTION'.split(' '),
);
/** Stands for something that is not text, such as an attachment. */
const OBJECT = '\uFFFC';

export function readEditor(root: HTMLElement): Snapshot {
  if (root instanceof HTMLTextAreaElement) return { text: root.value, runs: [], plain: true };
  const runs: Run[] = [];
  let text = '';
  let atLineStart = true;

  const add = (s: string) => {
    text += s;
    if (s !== '') atLineStart = s.endsWith('\n');
  };

  const addText = (node: Text, block: Element, editable: boolean) => {
    // Editors use no-break spaces to keep spaces visible. The length stays the same.
    const data = node.data.replace(/\u00A0/g, ' ');
    if (data === '') return;
    if (editable) {
      runs.push({ start: text.length, end: text.length + data.length, node, offset: 0, block });
    }
    add(data);
  };

  const children = (parent: Element, block: Element, editable: boolean, indent: string) => {
    let first = true;
    for (const child of parent.childNodes) {
      if (child instanceof Text) {
        addText(child, block, editable);
        first = false;
        continue;
      }
      if (!(child instanceof HTMLElement) || isEditorHelper(child)) continue;
      const tag = child.tagName;
      if (BLOCKS.has(tag)) {
        if (!first || !atLineStart) add('\n');
        blockElement(child, editable, indent);
      } else if (tag === 'BR') {
        // A break at the very end of a paragraph only keeps an empty one open. It adds no line.
        if (!endsBlock(child, block)) add('\n');
      } else if (tag === 'CODE') {
        add('`');
        children(child, block, false, indent);
        add('`');
      } else if (child.contentEditable === 'false' || tag === 'IMG' || tag === 'BUTTON') {
        add(OBJECT);
      } else {
        children(child, block, editable, indent);
      }
      first = false;
    }
  };

  const blockElement = (element: HTMLElement, editable: boolean, indent: string) => {
    if (element.contentEditable === 'false' || element.tagName === 'HR') {
      add(OBJECT);
    } else if (element.tagName === 'PRE') {
      add(`\`\`\`\n${(element.textContent ?? '').replace(/\u00A0/g, ' ')}\n\`\`\``);
    } else if (element.tagName === 'UL' || element.tagName === 'OL') {
      let n = Number(element.getAttribute('start') ?? 1);
      [...element.children].forEach((item, i) => {
        if (i > 0) add('\n');
        add(`${indent}${element.tagName === 'OL' ? `${n++}.` : '-'} `);
        // What follows the bullet continues its line.
        atLineStart = true;
        children(item, item, editable, `${indent}  `);
      });
    } else {
      if (/^H[1-6]$/.test(element.tagName)) add(`${'#'.repeat(Number(element.tagName[1]))} `);
      if (element.tagName === 'BLOCKQUOTE') add('> ');
      if (/^(?:H[1-6]|BLOCKQUOTE)$/.test(element.tagName)) atLineStart = true;
      children(element, element, editable, indent);
    }
  };

  children(root, root, true, '');
  return { text, runs, plain: false };
}

function endsBlock(node: Node, block: Element): boolean {
  for (let n: Node | null = node; n && n !== block; n = n.parentNode) {
    if (n.nextSibling) return false;
  }
  return true;
}

/** Elements that editors add for themselves. They are not part of the message. */
function isEditorHelper(element: HTMLElement): boolean {
  return (
    element.classList.contains('ProseMirror-trailingBreak') ||
    element.classList.contains('ProseMirror-separator') ||
    element.classList.contains('ProseMirror-widget') ||
    element.classList.contains('ProseMirror-gapcursor')
  );
}

/** True if there is text that may be edited, so not only code or attachments. */
export function hasEditableText(snapshot: Snapshot): boolean {
  if (snapshot.plain) return /\S/.test(snapshot.text);
  return snapshot.runs.some((r) => /\S/.test(snapshot.text.slice(r.start, r.end)));
}

/** The DOM range of some characters, or undefined if they are not editable text in one block. */
export function toRange(snapshot: Snapshot, start: number, end: number): Range | undefined {
  const inside = snapshot.runs.filter((r) =>
    start === end ? r.start <= start && start <= r.end : r.start < end && r.end > start,
  );
  const first = inside[0];
  const last = start === end ? first : inside.at(-1);
  if (!first || !last || first.block !== last.block) return undefined;
  if (first.start > start || last.end < end) return undefined;
  // No gap: a gap is something that is not editable.
  for (let i = 1; i < inside.length && start !== end; i++) {
    if (inside[i]!.start !== inside[i - 1]!.end) return undefined;
  }
  const range = document.createRange();
  range.setStart(first.node, first.offset + start - first.start);
  range.setEnd(last.node, last.offset + end - last.start);
  return range;
}

export function canApply(snapshot: Snapshot, edit: Edit): boolean {
  if (snapshot.plain) return true;
  if (edit.text.includes('\n') || snapshot.text.slice(edit.start, edit.end).includes('\n')) {
    return false;
  }
  return toRange(snapshot, edit.start, edit.end) !== undefined;
}

/** Lets the editor react to a change before the next one. */
const settle = () => new Promise((done) => setTimeout(done, 15));

/**
 * Applies edits the way typing does, so the editor's own undo works too. It checks the text after
 * every edit and stops at the first surprise. It never presses Enter or sends anything.
 */
export async function editEditor(
  root: HTMLElement,
  original: string,
  edits: readonly Edit[],
): Promise<boolean> {
  if (readEditor(root).text !== original) return false;
  root.focus();
  const done: Edit[] = [];
  // Last first, so the positions of the remaining edits stay right.
  for (const edit of [...edits].sort((a, b) => b.start - a.start)) {
    if (!select(root, edit.start, edit.end)) return false;
    await settle();
    if (edit.text === '') document.execCommand('delete');
    else document.execCommand('insertText', false, edit.text);
    await settle();
    done.push(edit);
    if (readEditor(root).text !== applyEdits(original, done)) return false;
  }
  // The last edit was the first one in the text. Put the cursor at the end, ready to type on.
  if (root instanceof HTMLTextAreaElement) {
    root.setSelectionRange(root.value.length, root.value.length);
  } else {
    const last = readEditor(root).runs.at(-1);
    if (last) getSelection()?.collapse(last.node, last.node.length);
  }
  await settle();
  return true;
}

/** Selects some characters of the message, as if with the mouse. */
function select(root: HTMLElement, start: number, end: number): boolean {
  if (root instanceof HTMLTextAreaElement) {
    root.setSelectionRange(start, end);
    return true;
  }
  const range = toRange(readEditor(root), start, end);
  const selection = getSelection();
  if (!range || !selection) return false;
  selection.removeAllRanges();
  selection.addRange(range);
  return true;
}
