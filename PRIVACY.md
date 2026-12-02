# Privacy policy

_Last updated: 2 December 2026_

Prompt Zipper is a Chrome extension that shortens prompts for AI chat tools. Everything it does happens in your browser. It does not collect, store or send your prompts or any other personal data.

## What it reads, and when

- **The message box on Claude, ChatGPT, Gemini and Grok** (claude.ai, chatgpt.com, gemini.google.com, grok.com). Prompt Zipper reads your message only when you click **Zip** or press the shortcut (Alt+Z). It changes the message only when you click **Use this** or press Enter in its panel. It never sends your message.
- **Text you select on any page**, only when you right-click it and pick **Zip selected text**. It reads that selection in that tab, once, and shows it in the popup.
- **Text you paste into the popup.**

This text is shortened and counted on your device. It is not sent to us or to anyone else. Prompt Zipper makes no network requests of its own.

## What it keeps

- **Your settings** (strength, method and the sites with a Zip button), in Chrome's storage for extensions, in this browser. Uninstalling the extension removes them.
- **Text from the right-click menu** is passed to the popup in memory (`chrome.storage.session`) and removed as soon as the popup opens. Text older than a minute is never shown.

Your prompts are not saved. Closing the popup or the panel discards them.

## What it shares

Nothing. There are no analytics, ads, trackers or remote logging, and no data is sold or transferred.

## Permissions

| Permission                                                    | Why                                                                                   |
| ------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| Access to claude.ai, chatgpt.com, gemini.google.com, grok.com | Show the **Zip** button next to the message box, and change the message when you ask. |
| `contextMenus`                                                | Add **Zip selected text** to the right-click menu.                                    |
| `activeTab`, `scripting`                                      | Read the text you selected, in that tab, when you click **Zip selected text**.        |
| `storage`                                                     | Keep your settings, and pass selected text to the popup.                              |

## Changes

If this policy changes, the new version will be published here, with a new date. If Prompt Zipper ever offers to share anonymous numbers (such as how many tokens were saved), it will be off by default, it will never include your text, and this policy will say so before it ships.

## Contact

Questions or concerns: [open an issue](https://github.com/mh-mansouri/prompt-zipper/issues/new/choose) on GitHub.

Prompt Zipper is open source: [github.com/mh-mansouri/prompt-zipper](https://github.com/mh-mansouri/prompt-zipper). It is not affiliated with Anthropic, OpenAI, Google or xAI.
