import { LEVELS, type Level } from '../../core/types';
import { DiffView, tokenSummary } from '../shared/diff-view';
import diffCss from '../shared/diff.css?inline';
import type { Replies, Reply, Request, Status, StatusRequest } from '../shared/messages';
import css from './content.css?inline';
import { diffEdits, invertEdits, withoutChanges, type Edit } from './edits';
import { canApply, editEditor, hasEditableText, readEditor } from './editor';
import { composerCard, findComposer } from './sites';

/**
 * The "Zip" button next to the message box. It reads the message only when clicked, changes it only
 * when "Use this" is clicked, and never sends it.
 */

async function ask<T extends Request['type']>(
  request: Extract<Request, { type: T }>,
): Promise<Replies[T]> {
  let reply: Reply<Replies[T]> | undefined;
  try {
    reply = await chrome.runtime.sendMessage<Request, Reply<Replies[T]>>(request);
  } catch {
    // The extension was updated or removed while the page was open.
  }
  if (!reply) throw new Error('Prompt Zipper was updated. Reload this page to use it.');
  if (!reply.ok) throw new Error(reply.error);
  return reply.value;
}

function create<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Partial<HTMLElementTagNameMap[K]> = {},
  ...children: (Node | string)[]
): HTMLElementTagNameMap[K] {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

function start(): void {
  const launch = create('button', { id: 'launch', type: 'button', textContent: 'Zip' });
  launch.title = 'Shorten this message with Prompt Zipper';
  launch.hidden = true;

  const level = create('select', { ariaLabel: 'Strength' });
  for (const l of LEVELS) {
    level.append(create('option', { value: l, textContent: l[0]!.toUpperCase() + l.slice(1) }));
  }
  level.value = 'normal';
  const closeButton = create('button', { type: 'button', textContent: 'Close' });
  const stats = create('p', { id: 'stats' });
  stats.setAttribute('aria-live', 'polite');
  const warning = create('p', { id: 'warning', hidden: true });
  warning.setAttribute('role', 'alert');
  const diffElement = create('div', { className: 'diff' });
  diffElement.setAttribute('role', 'group');
  diffElement.setAttribute('aria-label', 'Changes. Select one to undo it.');
  const use = create('button', { type: 'button', className: 'primary', textContent: 'Use this' });
  const undoAll = create('button', { type: 'button', textContent: 'Undo all' });
  const restore = create('button', { type: 'button', textContent: 'Restore original' });
  restore.hidden = true;

  const panel = create(
    'div',
    { id: 'panel', hidden: true },
    create(
      'div',
      { className: 'row' },
      create('span', { className: 'title', textContent: 'Prompt Zipper' }),
      create('span', { className: 'end' }),
      level,
      closeButton,
    ),
    stats,
    warning,
    diffElement,
    create(
      'div',
      { className: 'row' },
      use,
      restore,
      create('span', { className: 'end' }),
      undoAll,
    ),
  );
  panel.tabIndex = -1;
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-label', 'Prompt Zipper');

  // The shadow root keeps the site's styles out of the panel, and the panel's out of the site.
  const host = document.createElement('prompt-zipper');
  host
    .attachShadow({ mode: 'open' })
    .append(create('style', { textContent: css + diffCss }), launch, panel);
  document.documentElement.append(host);

  // The site must not treat clicks and keys in the panel as its own, such as typing to focus.
  for (const type of [
    'keydown',
    'keyup',
    'keypress',
    'mousedown',
    'pointerdown',
    'click',
    'paste',
  ]) {
    host.addEventListener(type, (e) => e.stopPropagation());
  }

  let composer: HTMLElement | undefined;
  let original = '';
  let tokensBefore = 0;
  let edits: Edit[] = [];
  let applied: Edit[] = [];
  /** Counts requests, so a late reply cannot replace a newer one. */
  let turn = 0;

  const warn = (message: string) => {
    warning.hidden = message === '';
    warning.textContent = message;
  };

  const keptEdits = () => edits.filter((e) => !view.undoneChanges.has(e.hunk));

  const showStats = async () => {
    const mine = ++turn;
    const { counts, text } = view;
    use.disabled = counts.kept === 0;
    undoAll.hidden = counts.all === counts.blocked;
    undoAll.textContent = counts.allUndone ? 'Redo all' : 'Undo all';
    try {
      const after = await ask({ type: 'count', text: text ?? original });
      if (mine === turn) stats.textContent = tokenSummary(tokensBefore, after, counts);
    } catch (error) {
      if (mine === turn) warn(errorText(error));
    }
  };

  const view = new DiffView(diffElement, { onChange: () => void showStats(), onWarning: warn });

  const showEditing = (editing: boolean) => {
    use.hidden = !editing;
    undoAll.hidden = !editing;
    diffElement.hidden = !editing;
    restore.hidden = editing;
  };

  /** Shows only a message: there is nothing to review. */
  const explain = (message: string) => {
    showEditing(false);
    restore.hidden = true;
    warn(message);
    place();
  };

  const run = async () => {
    const mine = ++turn;
    composer = findComposer();
    panel.hidden = false;
    panel.focus();
    showEditing(true);
    view.clear();
    warn('');
    stats.textContent = '';
    use.disabled = true;
    undoAll.hidden = true;
    place();
    if (!composer) return explain('Could not find the message box on this page.');

    const snapshot = readEditor(composer);
    original = snapshot.text;
    if (original.trim() === '') return explain('Type a message first.');
    if (!hasEditableText(snapshot)) {
      return explain(
        snapshot.text.includes('`')
          ? 'This message is all code, and code is never changed. If it is not code, delete it and paste it as plain text with Ctrl+Shift+V.'
          : 'There is no text here that can be shortened.',
      );
    }
    const r = await ask({ type: 'zip', text: original, level: level.value as Level });
    if (mine !== turn) return;

    tokensBefore = r.tokensBefore;
    const all = diffEdits(r.diff);
    const cannot = all.filter((e) => !canApply(snapshot, e));
    // Extra spaces and blank lines that can't be changed here are not worth mentioning.
    const ignored = new Set(
      cannot.filter((e) => !/\S/.test(original.slice(e.start, e.end) + e.text)).map((e) => e.hunk),
    );
    const blocked = new Set(cannot.map((e) => e.hunk).filter((h) => !ignored.has(h)));
    edits = all.filter((e) => !ignored.has(e.hunk));
    view.show(withoutChanges(r.diff, ignored), blocked);
    if (!r.intact) {
      warn('A rule touched protected text, so nothing was changed. Please report this as a bug.');
    } else if (blocked.size > 0) {
      const n = blocked.size === 1 ? '1 change was' : blocked.size + ' changes were';
      warn(n + ' left out, because Zip can only change text inside one line here.');
    }
    await showStats();
    place();
  };

  const guard = (action: () => Promise<unknown> | void) => () => {
    Promise.resolve()
      .then(action)
      .catch((error: unknown) => warn(errorText(error)));
  };

  const close = () => {
    turn++;
    panel.hidden = true;
    view.clear();
    original = '';
    edits = [];
    applied = [];
    if (composer?.isConnected) composer.focus();
  };

  launch.addEventListener(
    'click',
    guard(() => (panel.hidden ? run() : close())),
  );
  level.addEventListener('change', guard(run));
  closeButton.addEventListener('click', close);
  undoAll.addEventListener('click', () => view.toggleAll());
  host.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !panel.hidden) close();
  });

  const apply = async (from: string, list: Edit[]): Promise<boolean> => {
    use.disabled = true;
    restore.disabled = true;
    try {
      if (!composer?.isConnected || readEditor(composer).text !== from) {
        warn('The message changed since you clicked Zip. Close this and click Zip again.');
        return false;
      }
      if (await editEditor(composer, from, list)) return true;
      warn('The message box did not accept every change. Press Ctrl+Z in it to go back.');
      return false;
    } finally {
      restore.disabled = false;
    }
  };

  use.addEventListener(
    'click',
    guard(async () => {
      const list = keptEdits();
      const text = view.text;
      if (text === undefined || list.length === 0) return;
      if (!(await apply(original, list))) return;
      applied = list;
      warn('');
      showEditing(false);
      stats.textContent = 'Done. Your message was shortened, not sent.';
      place();
    }),
  );

  restore.addEventListener(
    'click',
    guard(async () => {
      if (!composer) return;
      const back = invertEdits(original, applied);
      if (await apply(readEditor(composer).text, back)) close();
    }),
  );

  /** Keeps the button and panel next to the message box, without covering it. */
  function place(): void {
    const found = findComposer();
    launch.hidden = !found;
    if (!found) return;
    const box = found.getBoundingClientRect();
    const card = composerCard(found);
    const size = launch.getBoundingClientRect();
    const right = Math.max(innerWidth - box.right, 8);
    const top = Math.max(card.top - size.height - 4, 4);
    Object.assign(launch.style, { right: `${right}px`, top: `${top}px` });
    if (panel.hidden) return;

    // Above the message box if it fits, else below, else wherever there is more room.
    panel.style.maxHeight = '';
    const height = panel.getBoundingClientRect().height;
    const roomAbove = top - 12;
    const roomBelow = innerHeight - card.bottom - 16;
    const above = height <= roomAbove || (height > roomBelow && roomAbove > roomBelow);
    const room = Math.max(above ? roomAbove : roomBelow, 200);
    const shown = Math.min(height, room);
    const y = above ? top - 6 - shown : card.bottom + 8;
    Object.assign(panel.style, {
      right: `${right}px`,
      top: `${Math.max(Math.min(y, innerHeight - shown - 8), 8)}px`,
      maxHeight: `${shown}px`,
    });
  }

  chrome.runtime.onMessage.addListener((request: StatusRequest, sender, sendResponse) => {
    if (sender.id !== chrome.runtime.id || request.type !== 'status') return;
    sendResponse({ messageBox: findComposer() !== undefined } satisfies Status);
  });

  addEventListener('resize', place);
  addEventListener('scroll', place, { capture: true, passive: true });
  // Chat sites replace the message box as you move between chats.
  setInterval(() => {
    if (document.hidden) return;
    // Some sites rebuild the whole page.
    if (!host.isConnected) document.documentElement.append(host);
    place();
  }, 500);
  place();
}

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

start();
