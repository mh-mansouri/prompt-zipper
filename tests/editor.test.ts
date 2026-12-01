// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { canApply, hasEditableText, readEditor, toRange } from '../src/extension/content/editor';

function editor(html: string): HTMLElement {
  const root = document.createElement('div');
  root.innerHTML = html;
  document.body.replaceChildren(root);
  return root;
}

const READ: [name: string, html: string, text: string][] = [
  ['one paragraph', '<p>Hello there</p>', 'Hello there'],
  ['paragraphs are lines', '<p>One</p><p>Two</p>', 'One\nTwo'],
  [
    'an empty paragraph is a blank line',
    '<p>One</p><p><br class="ProseMirror-trailingBreak"></p><p>Two</p>',
    'One\n\nTwo',
  ],
  ['line breaks', '<p>One<br>Two</p>', 'One\nTwo'],
  // Quill (Gemini) keeps an empty paragraph open with a <br>, and has no trailing break helper.
  ['an empty Quill editor', '<p><br></p>', ''],
  ['a Quill blank line', '<p>One</p><p><br></p><p>Two</p>', 'One\n\nTwo'],
  ['a break at the end of a line', '<p>One<br><br></p><p>Two</p>', 'One\n\nTwo'],
  [
    'a hard break at the end in ProseMirror',
    '<p>One<br><br class="ProseMirror-trailingBreak"></p>',
    'One\n',
  ],
  ['an empty editor', '<p><br class="ProseMirror-trailingBreak"></p>', ''],
  ['bold text', '<p>Be <strong>very</strong> brief</p>', 'Be very brief'],
  ['inline code', '<p>Run <code>npm test</code> now</p>', 'Run `npm test` now'],
  [
    'code blocks',
    '<p>Fix:</p><pre><code>a\n  b</code></pre><p>Ok</p>',
    'Fix:\n```\na\n  b\n```\nOk',
  ],
  ['bullets', '<ul><li><p>One</p></li><li><p>Two</p></li></ul>', '- One\n- Two'],
  ['numbers', '<ol start="3"><li><p>One</p></li><li><p>Two</p></li></ol>', '3. One\n4. Two'],
  [
    'nested bullets',
    '<ul><li><p>One</p><ul><li><p>Sub</p></li></ul></li><li><p>Two</p></li></ul>',
    '- One\n  - Sub\n- Two',
  ],
  ['headings and quotes', '<h2>Top</h2><blockquote><p>Said</p></blockquote>', '## Top\n> Said'],
  ['no-break spaces', '<p>a\u00A0b</p>', 'a b'],
  ['attachments', '<p>See <span contenteditable="false">f.pdf</span> now</p>', 'See \uFFFC now'],
];

describe('readEditor', () => {
  it.each(READ)('%s', (_name, html, text) => {
    expect(readEditor(editor(html)).text).toBe(text);
  });

  it('maps every editable character to the page', () => {
    const snapshot = readEditor(
      editor('<p>Be <strong>very</strong> brief</p><ul><li><p>One</p></li></ul>'),
    );
    for (const r of snapshot.runs) {
      const range = toRange(snapshot, r.start, r.end);
      expect(range?.toString()).toBe(snapshot.text.slice(r.start, r.end));
    }
  });
});

describe('canApply', () => {
  const check = (html: string, find: string, text = '') => {
    const snapshot = readEditor(editor(html));
    const start = snapshot.text.indexOf(find);
    expect(start).toBeGreaterThanOrEqual(0);
    return canApply(snapshot, { start, end: start + find.length, text, hunk: 0 });
  };

  it('allows edits inside one paragraph, even across bold text', () => {
    expect(check('<p>Please run it</p>', 'Please ')).toBe(true);
    expect(check('<p>Be <strong>very</strong> brief</p>', 'Be very b')).toBe(true);
    expect(check('<ul><li><p>Please run it</p></li></ul>', 'Please ')).toBe(true);
  });

  it('refuses edits that cross lines, or add one', () => {
    expect(check('<p>One</p><p>Two</p>', 'e\nT')).toBe(false);
    expect(check('<p>One<br>Two</p>', 'e\nT')).toBe(false);
    expect(check('<p>One</p>', 'One', 'a\nb')).toBe(false);
  });

  it('refuses edits that touch code, bullets or attachments', () => {
    expect(check('<p>Run <code>npm test</code> now</p>', 'npm')).toBe(false);
    expect(check('<p>Run <code>npm test</code> now</p>', 'Run `npm test` now')).toBe(false);
    expect(check('<pre><code>please</code></pre>', 'please')).toBe(false);
    expect(check('<ul><li><p>One</p></li></ul>', '- One')).toBe(false);
    expect(check('<p>See <span contenteditable="false">f</span> now</p>', 'See \uFFFC n')).toBe(
      false,
    );
  });
});

describe('a plain text box', () => {
  const box = (value: string) => {
    const textarea = document.createElement('textarea');
    textarea.value = value;
    document.body.replaceChildren(textarea);
    return readEditor(textarea);
  };

  it('is read as it is', () => {
    const snapshot = box('Please run `npm test`.\n\n- One');
    expect(snapshot).toMatchObject({ text: 'Please run `npm test`.\n\n- One', plain: true });
    expect(hasEditableText(snapshot)).toBe(true);
    expect(hasEditableText(box(' \n '))).toBe(false);
  });

  it('allows any edit, also across lines', () => {
    const snapshot = box('One\nTwo');
    expect(canApply(snapshot, { start: 2, end: 5, text: '', hunk: 0 })).toBe(true);
    expect(canApply(snapshot, { start: 0, end: 3, text: 'a\nb', hunk: 0 })).toBe(true);
  });
});
