/** A chat site that gets a Zip button next to its message box. */
export interface Site {
  host: string;
  /** Shown in the popup. */
  name: string;
  /**
   * Where the message box is. More specific selectors come first. It may be a rich editor
   * (contenteditable) or a plain text box (textarea).
   */
  composers: string[];
}

/** Keep in step with content_scripts.matches in manifest.json (a test checks this). */
export const SITES: readonly Site[] = [
  {
    host: 'claude.ai',
    name: 'Claude',
    composers: [
      '[data-testid="chat-input"][contenteditable="true"]',
      'fieldset .ProseMirror[contenteditable="true"]',
      '.ProseMirror[contenteditable="true"]',
      '[contenteditable="true"][role="textbox"]',
      '[contenteditable="true"]',
    ],
  },
  {
    host: 'chatgpt.com',
    name: 'ChatGPT',
    composers: [
      // Signed in: a rich editor. Signed out: a plain text box.
      '#prompt-textarea[contenteditable="true"]',
      '.ProseMirror[contenteditable="true"]',
      'textarea#prompt-textarea',
      'textarea',
    ],
  },
  {
    host: 'grok.com',
    name: 'Grok',
    composers: [
      'form .ProseMirror[contenteditable="true"]',
      '.ProseMirror[contenteditable="true"]',
      '[contenteditable="true"][role="textbox"]',
    ],
  },
  {
    host: 'gemini.google.com',
    name: 'Gemini',
    composers: [
      'rich-textarea .ql-editor[contenteditable="true"]',
      '.ql-editor[contenteditable="true"]',
      '[contenteditable="true"][role="textbox"]',
    ],
  },
];

/** The supported site a page address belongs to, if any. */
export function siteFor(url: string | undefined): Site | undefined {
  if (!url) return undefined;
  try {
    const { protocol, hostname } = new URL(url);
    return protocol === 'https:' ? SITES.find((s) => s.host === hostname) : undefined;
  } catch {
    return undefined;
  }
}
