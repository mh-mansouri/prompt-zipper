# Chrome Web Store listing

Everything to paste into the [Developer Dashboard](https://chrome.google.com/webstore/devconsole), tab by tab. The images are in this folder. For Microsoft Edge Add-ons, see [edge.md](edge.md).

## 1. Upload

1. Click **New item**.
2. Upload `prompt-zipper-<version>.zip` from the [latest release](https://github.com/mh-mansouri/prompt-zipper/releases). Every upload needs a higher version than the last one (see [Releasing](../../CONTRIBUTING.md#releasing)).

## 2. Store listing tab

**Description** (the summary under the name comes from the manifest):

```text
Prompt Zipper shortens your prompts for AI chat tools without changing what they ask. Fewer tokens, the same meaning, and it all runs in your browser.

WHAT IT DOES
• Removes wordy phrases ("in order to" → "to") and polite filler ("I would like you to please", "Thanks in advance!").
• Merges rules that repeat ("Do not add opinions. Do not use jargon." → "Do not: add opinions; use jargon.").
• Cleans up chat extras: greetings, "lol", smileys and "!!!".
• Leaves code, links, numbers, quotes and data exactly as they are.
• Shows every change. Click any change to undo it.

WHERE YOU CAN USE IT
• The popup: paste a prompt and click Zip. Compare the methods and copy the result.
• Claude, ChatGPT, Gemini and Grok: a Zip button appears above the message box (or press Alt+Z). Review the changes and press Enter. It changes your message only when you say so, and never sends it.
• Any page: select text, right-click it and pick "Zip selected text".

YOUR CHOICE
In Settings, pick the strength (Light, Normal or Aggressive), the method, and the sites with a Zip button.

PRIVATE BY DESIGN
Everything runs locally. Prompt Zipper does not collect, store or send your prompts or any personal data. No analytics, no ads, no account.

OPEN SOURCE
Code, plan and issue tracker: https://github.com/mh-mansouri/prompt-zipper

The rules are written for English and Persian (Farsi) prompts, formal or casual. Read the result before you send it.

Prompt Zipper is not affiliated with Anthropic, OpenAI, Google or xAI. Claude, ChatGPT, Gemini and Grok are trademarks of their owners.
```

| Field            | Value                                                                          |
| ---------------- | ------------------------------------------------------------------------------ |
| Category         | Productivity › Tools                                                           |
| Language         | English                                                                        |
| Store icon       | `src/extension/public/icons/icon128.png`                                       |
| Screenshots      | `screenshot-1-popup.png`, `screenshot-2-chat.png`, `screenshot-3-settings.png` |
| Small promo tile | `promo-tile-440x280.png`                                                       |
| Homepage URL     | https://github.com/mh-mansouri/prompt-zipper                                   |
| Support URL      | https://github.com/mh-mansouri/prompt-zipper/issues/new/choose                 |

## 3. Privacy tab

**Single purpose:**

```text
Prompt Zipper shortens prompts for AI chat tools without changing their meaning: in its popup, in the message box of supported chat sites, or from text the user selects.
```

**Permission justifications:**

| Permission       | Justification                                                                                                                                                                                                                 |
| ---------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `storage`        | Keeps the user's settings (strength, method, sites with a Zip button) in this browser, and passes text selected with the right-click menu to the popup in memory (storage.session). No prompts are kept.                      |
| `contextMenus`   | Adds "Zip selected text" to the right-click menu, so the user can shorten text selected on any page.                                                                                                                          |
| `activeTab`      | When the user clicks "Zip selected text", reads the selected text in that tab only, so line breaks are kept (Chrome's own copy of a selection drops them).                                                                    |
| `scripting`      | Runs one function in the current tab, only when the user clicks "Zip selected text" (with activeTab), to read the selection. No other code is injected this way.                                                              |
| Host permissions | claude.ai, chatgpt.com, gemini.google.com and grok.com: shows a Zip button above the message box. It reads the message only when the user clicks Zip or presses Alt+Z, changes it only when they confirm, and never sends it. |

**Remote code:** only if the dashboard asks (it may not show the question at all), pick "No, I am not using remote code". All code is in the package.

**Data usage:** tick none of the data types: nothing leaves the browser. The message text is read and shortened on the device only. Then tick all three certifications (not sold, not used for unrelated purposes, not used for creditworthiness).

**Privacy policy URL:** https://github.com/mh-mansouri/prompt-zipper/blob/main/PRIVACY.md

## 4. Distribution tab

| Field      | Value                                                                                            |
| ---------- | ------------------------------------------------------------------------------------------------ |
| Payments   | Free                                                                                             |
| Visibility | **Public** (anyone can find it). Unlisted = only people with the link. Both get the same review. |
| Regions    | All regions                                                                                      |

## 5. Account page (once)

It is not a tab inside the item. Leave the item (back to the list of items), then open **Account** (in newer dashboards: **Settings**) in the left menu.

- **Contact email** is shown publicly on the listing. Use an address you are happy to publish.
- **Trader status** (an EU requirement): state whether you publish as a trader. For a free, open-source project with no income this is usually "non-trader", but it is your legal choice.

## 6. Submit

Click **Submit for review**. Reviews usually take a few days; the host permissions and `scripting` can make them longer. If the reviewer asks how to test, paste:

```text
No account is needed. Click the Prompt Zipper icon, paste "I would like you to please write a short summary in order to help my team." and click Zip. For the in-page button, open https://chatgpt.com (works signed out), type the same sentence and press Alt+Z (or click Zip above the message box), then press Enter. For the right-click menu, select text on any page, right-click it and pick "Zip selected text".
```
