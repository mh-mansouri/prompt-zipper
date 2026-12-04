// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { DiffView } from '../src/extension/shared/diff-view';

describe('DiffView', () => {
  it('lets each line take the direction of its own text, for Persian prompts', () => {
    const root = document.createElement('div');
    new DiffView(root, { onChange: () => undefined, onWarning: () => undefined });
    expect(root.dir).toBe('auto');
  });
});
