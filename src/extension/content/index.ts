import { LEVELS, type Level } from '../../core/types';
import { DiffView, tokenSummary } from '../shared/diff-view';
import diffCss from '../shared/diff.css?inline';
import type { PageRequest, Replies, Reply, Request, Status } from '../shared/messages';
import { loadSettings, onSettingsChange, saveSettings, type Settings } from '../shared/settings';
import css from './content.css?inline';
import { applyEdits, diffEdits, invertEdits, withoutChanges, type Edit } from './edits';
import { canApply, editEditor, hasEditableText, readEditor } from './editor';
import { composerCard, findComposer, visibleBox } from './sites';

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
  use.title = 'Press Enter';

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
    create('div', { className: 'row' }, use, create('span', { className: 'end' }), undoAll),
  );
  panel.tabIndex = -1;
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-label', 'Prompt Zipper');

  /** Shown next to the Zip button for a while after the message was changed. */
  const doneText = create('span');
  const undo = create('button', { type: 'button', textContent: 'Undo' });
  const done = create('div', { id: 'done', hidden: true }, doneText, undo);
  done.setAttribute('role', 'status');

  // The shadow root keeps the site's styles out of the panel, and the panel's out of the site.
  const host = document.createElement('prompt-zipper');
  host
    .attachShadow({ mode: 'open' })
    .append(create('style', { textContent: css + diffCss }), launch, done, panel);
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

  const { hold, release } = createShield(host);

  let composer: HTMLElement | undefined;
  let original = '';
  let tokensBefore = 0;
  let edits: Edit[] = [];
  /** The last change made to the message, so it can be undone for a while. */
  let last: { composer: HTMLElement; before: string; after: string; back: Edit[] } | undefined;
  let doneTimer: ReturnType<typeof setTimeout> | undefined;
  /** Enter was pressed in the panel and not released yet. */
  let enterDown = false;
  /** The Zip button is on for this site in the settings. */
  let enabled = true;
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
  };

  /** Shows only a message: there is nothing to review. */
  const explain = (message: string) => {
    showEditing(false);
    warn(message);
    place();
  };

  const run = async () => {
    const mine = ++turn;
    composer = findComposer();
    hideDone();
    if (panel.hidden) {
      panel.hidden = false;
      panel.focus({ preventScroll: true });
    }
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
    enterDown = false;
    if (composer?.isConnected) composer.focus();
  };

  const toggle = guard(() => (panel.hidden ? run() : close()));
  launch.addEventListener('click', toggle);
  level.addEventListener('change', () => {
    saveSettings({ level: level.value as Level }).catch(() => {
      // Only a preference. The panel works without it.
    });
    guard(run)();
  });
  closeButton.addEventListener('click', close);
  undoAll.addEventListener('click', () => view.toggleAll());

  host.addEventListener('keydown', (e) => {
    if (panel.hidden) return;
    if (e.key === 'Escape') close();
    if (e.key !== 'Enter') return;
    // Buttons, the strength list and changes have their own use for Enter.
    const target = e.composedPath()[0];
    if (target instanceof Element && target.closest('button, select, .change')) return;
    e.preventDefault();
    if (!e.repeat) enterDown = true;
  });
  // Apply when Enter is released, so a held key cannot go on into the message box and send it.
  host.addEventListener('keyup', (e) => {
    if (e.key !== 'Enter' || !enterDown) return;
    enterDown = false;
    if (!use.hidden && !use.disabled) use.click();
  });

  /** Changes the message. Returns a problem to show, or undefined if all went well. */
  const apply = async (
    target: HTMLElement,
    from: string,
    list: Edit[],
  ): Promise<string | undefined> => {
    if (!target.isConnected || readEditor(target).text !== from) return 'changed';
    hold();
    try {
      return (await editEditor(target, from, list)) ? undefined : 'stopped';
    } finally {
      release();
    }
  };

  use.addEventListener(
    'click',
    guard(async () => {
      const list = keptEdits();
      if (!composer || list.length === 0 || use.disabled) return;
      use.disabled = true;
      const problem = await apply(composer, original, list);
      if (problem) {
        warn(
          problem === 'changed'
            ? 'The message changed since you clicked Zip. Close this and click Zip again.'
            : 'The message box did not accept every change. Press Ctrl+Z in it to go back.',
        );
        return;
      }
      last = {
        composer,
        before: original,
        after: applyEdits(original, list),
        back: invertEdits(original, list),
      };
      close();
      showDone('Shortened, not sent', true);
    }),
  );

  const showDone = (message: string, canUndo: boolean) => {
    doneText.textContent = message;
    undo.hidden = !canUndo;
    done.hidden = false;
    place();
    scheduleHide(canUndo ? 10_000 : 4_000);
  };

  const scheduleHide = (delay: number) => {
    clearTimeout(doneTimer);
    doneTimer = setTimeout(() => {
      // Not while someone is about to use it.
      if (done.matches(':hover, :focus-within')) scheduleHide(2_000);
      else hideDone();
    }, delay);
  };

  /** Also forgets the original message. */
  function hideDone(): void {
    clearTimeout(doneTimer);
    done.hidden = true;
    last = undefined;
  }

  undo.addEventListener(
    'click',
    guard(async () => {
      if (!last) return;
      const { composer: target, after, back } = last;
      last = undefined;
      clearTimeout(doneTimer);
      const problem = await apply(target, after, back);
      if (problem === 'changed') showDone('The message changed. Use Ctrl+Z in it instead.', false);
      else if (problem) showDone('Could not undo everything. Use Ctrl+Z in the message.', false);
      else hideDone();
    }),
  );

  /** Keeps the button and panel next to the message box, without covering it. */
  function place(): void {
    const found = enabled ? findComposer() : undefined;
    launch.hidden = !found;
    if (!found) {
      hideDone();
      return;
    }
    const box = visibleBox(found);
    const card = composerCard(found);
    const size = launch.getBoundingClientRect();
    const right = Math.max(innerWidth - box.right, 8);
    const top = Math.max(card.top - size.height - 4, 4);
    Object.assign(launch.style, { right: `${right}px`, top: `${top}px` });
    Object.assign(done.style, { right: `${right + size.width + 6}px`, top: `${top}px` });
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

  chrome.runtime.onMessage.addListener((request: PageRequest, sender, sendResponse) => {
    if (sender.id !== chrome.runtime.id) return;
    const messageBox = enabled && findComposer() !== undefined;
    if (request.type === 'status') sendResponse({ messageBox } satisfies Status);
    if (request.type === 'toggle' && messageBox) toggle();
  });

  /** Follows the settings, also when they change in another tab. */
  const useSettings = (settings: Settings) => {
    enabled = !settings.offSites.includes(location.hostname);
    if (panel.hidden) level.value = settings.level;
    else if (!enabled) close();
    place();
  };
  try {
    loadSettings().then(useSettings, () => {});
    onSettingsChange(useSettings);
  } catch {
    // The extension was updated or removed while the page was open.
  }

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

/**
 * Keeps keys and clicks away from the site while its message is being changed: Enter would send it
 * half changed. For a moment afterwards it also stops Enter, in case it was held or pressed twice.
 * It does nothing at other times.
 */
function createShield(host: HTMLElement): { hold(): void; release(): void } {
  let holding = false;
  let noEnterUntil = 0;
  const stop = (e: Event) => {
    if (e.composedPath().includes(host)) return;
    const enter = e instanceof KeyboardEvent && e.key === 'Enter';
    const recent = enter && performance.now() < noEnterUntil;
    if (!holding && !recent) return;
    if (recent && e.repeat) noEnterUntil = performance.now() + 1_000;
    e.preventDefault();
    e.stopImmediatePropagation();
  };
  for (const type of [
    'keydown',
    'keypress',
    'pointerdown',
    'mousedown',
    'click',
    'paste',
    'drop',
  ]) {
    addEventListener(type, stop, { capture: true });
  }
  return {
    hold: () => {
      holding = true;
    },
    release: () => {
      holding = false;
      noEnterUntil = performance.now() + 1_000;
    },
  };
}

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

start();
