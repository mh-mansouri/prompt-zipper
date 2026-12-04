import { applyDiff, hunkText, type Diff } from '../../core/diff';
import { segments } from './segments';

export interface DiffViewOptions {
  /** Called after the user undoes or redoes something. */
  onChange(): void;
  /** Called with a message to show, or '' to clear it. */
  onWarning(message: string): void;
}

/** Shows a diff and lets the user undo any change. Used by the popup and the in-page panel. */
export class DiffView {
  private diff: Diff | undefined;
  private undone = new Set<number>();
  /** Changes that cannot be applied where the text lives. They stay undone. */
  private blocked: ReadonlySet<number> = new Set();

  constructor(
    private readonly root: HTMLElement,
    private readonly options: DiffViewOptions,
  ) {
    // Persian and other right-to-left prompts: each line takes the direction of its own text.
    root.dir = 'auto';
    root.addEventListener('click', (e) => {
      const index = this.changeAt(e);
      // Selecting text in the diff is not a click on a change.
      if (index !== undefined && getSelection()?.isCollapsed !== false) this.toggle(index);
    });
    root.addEventListener('keydown', (e) => {
      const index = this.changeAt(e);
      if (index === undefined || (e.key !== 'Enter' && e.key !== ' ')) return;
      e.preventDefault();
      this.toggle(index);
    });
  }

  show(diff: Diff, blocked: ReadonlySet<number> = new Set()): void {
    this.diff = diff;
    this.blocked = blocked;
    this.undone = new Set(blocked);
    this.render();
  }

  clear(): void {
    this.diff = undefined;
    this.undone = new Set();
    this.blocked = new Set();
    this.root.replaceChildren();
  }

  get undoneChanges(): ReadonlySet<number> {
    return this.undone;
  }

  /** The prompt with the undone changes left out, or undefined if that is not possible. */
  get text(): string | undefined {
    if (!this.diff) return undefined;
    const r = applyDiff(this.diff, this.undone);
    return r.ok ? r.text : undefined;
  }

  get counts(): { all: number; kept: number; blocked: number; allUndone: boolean } {
    const all = this.changes().length;
    const kept = all - this.undone.size;
    return { all, kept, blocked: this.blocked.size, allUndone: kept === 0 };
  }

  /** Undoes everything, or applies everything again if all is undone. */
  toggleAll(): void {
    this.setUndone(this.counts.allUndone ? new Set(this.blocked) : new Set(this.changes()));
  }

  private changes(): number[] {
    return (this.diff?.hunks ?? []).flatMap((h, i) => (h.kind === 'change' ? [i] : []));
  }

  private changeAt(event: Event): number | undefined {
    const target = event.target as Element | null;
    const node = target?.closest<HTMLElement>('.change');
    return node ? Number(node.dataset.index) : undefined;
  }

  private toggle(index: number): void {
    if (this.blocked.has(index)) return;
    const next = new Set(this.undone);
    if (!next.delete(index)) next.add(index);
    this.setUndone(next);
    // Rendering replaced the element, so keep keyboard users where they were.
    this.root.querySelector<HTMLElement>(`[data-index="${index}"]`)?.focus();
  }

  private setUndone(next: Set<number>): void {
    if (!this.diff) return;
    if (!applyDiff(this.diff, next).ok) {
      this.options.onWarning(
        'This change can only be undone together with others. Use "Undo all".',
      );
      return;
    }
    this.options.onWarning('');
    this.undone = next;
    this.render();
    this.options.onChange();
  }

  private render(): void {
    const { diff } = this;
    if (!diff) return;
    const nodes = diff.hunks.map((h, i): Node | string => {
      if (h.kind === 'same') return hunkText(diff, h.text);
      const before = hunkText(diff, h.before);
      const after = hunkText(diff, h.after);
      const isUndone = this.undone.has(i);
      const isBlocked = this.blocked.has(i);

      const node = document.createElement('span');
      node.className = `change${isUndone ? ' undone' : ''}${isBlocked ? ' blocked' : ''}`;
      node.dataset.index = String(i);
      node.tabIndex = 0;
      node.setAttribute('role', 'button');
      node.setAttribute('aria-pressed', String(isUndone));
      if (isBlocked) node.setAttribute('aria-disabled', 'true');
      const summary = after.trim() ? `"${before}" to "${after}"` : `removed "${before}"`;
      node.setAttribute('aria-label', `Undo change: ${summary}`);
      node.title = isBlocked
        ? 'Left as it is: this change crosses a line or formatting.'
        : isUndone
          ? 'Undone. Click to apply again.'
          : 'Click to undo this change.';

      if (isUndone) {
        node.textContent = visible(before);
      } else {
        const { removed, added, shared } = segments(before, after);
        const del = document.createElement('del');
        del.textContent = visible(removed);
        const ins = document.createElement('ins');
        ins.textContent = added;
        node.append(del, ins, shared);
      }
      return node;
    });
    this.root.replaceChildren(...nodes);
  }
}

/** Makes removed spaces and line breaks visible. Other text is shown as it is. */
function visible(text: string): string {
  return /\S/.test(text) ? text : text.replace(/[^\S\n]/g, '·').replace(/\n/g, '↵\n');
}

export function tokenSummary(
  before: number,
  after: number,
  counts: { all: number; kept: number },
): string {
  if (counts.all === 0) return `Nothing to shorten at this strength (about ${before} tokens)`;
  const kept = counts.kept < counts.all ? ` · ${counts.kept} of ${counts.all} changes kept` : '';
  if (after === before) return `Same length (about ${before} tokens)${kept}`;
  const percent = percentShorter(before, after);
  const share =
    after > before
      ? 'Not shorter'
      : percent < 1
        ? 'Less than 1% shorter'
        : `About ${percent}% shorter`;
  return `${share} (${before} → ${after} tokens)${kept}`;
}

/** The saving in a few words, to compare methods: "28% shorter". */
export function savingText(before: number, after: number): string {
  if (after === before) return 'Same length';
  if (after > before) return 'Not shorter';
  const percent = percentShorter(before, after);
  return percent < 1 ? 'Less than 1% shorter' : `${percent}% shorter`;
}

function percentShorter(before: number, after: number): number {
  return before ? Math.round(((before - after) / before) * 100) : 0;
}
