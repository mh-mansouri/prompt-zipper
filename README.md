# Prompt Zipper

A Chrome extension that shortens your prompts without losing their meaning, so they use fewer tokens.

![Prompt Zipper in a chat box: it shows each change before you send the message](docs/store/screenshot-2-chat.png)

> **Status:** Beta, now on the [Chrome Web Store](https://chromewebstore.google.com/detail/prompt-zipper/mnfejhkpacnipaejbpchcenbigefefnh) and [Microsoft Edge Add-ons](https://microsoftedge.microsoft.com/addons/detail/prompt-zipper/hcckafkdghoniebaglfiilkcjdllaoih). [Install it](#install) and tell us what you find. See the full [plan](docs/PLAN.md).

## Why

Prompts and rule files often carry extra words that cost tokens without adding meaning. Prompt Zipper removes them and keeps the content.

## How it works

1. Paste or select a prompt, or click **Zip** next to a chat box.
2. Prompt Zipper shortens it and keeps code, data rows, URLs, numbers and quotes unchanged.
3. You see the token savings and what changed, and you choose what to keep. Click any change to undo it. In the popup, you can also compare the methods and pick the result you like best.

The rules are written for English and Persian (Farsi) prompts, formal or casual: they also remove chat extras such as greetings, "lol", "!!!" and «دمت گرم». Text you paste in without quotes or a code block is treated as part of the prompt, so review the result before you send it.

Compression runs locally in your browser by default. Token counts are local too: the tokenizer (about 2 MB, OpenAI's `o200k_base`) is bundled with the extension, so counting needs no network access. Counts are approximate, because Claude's tokenizer is not public.

## Roadmap

| Phase     | Who it's for                | Highlights                                                                                  |
| --------- | --------------------------- | ------------------------------------------------------------------------------------------- |
| **Alpha** | Developers                  | Core library, rule-based method, popup, benchmark set                                       |
| **Beta**  | Testers                     | In-page button on ChatGPT, Claude.ai, Gemini and Grok; diff view; compare and chain methods |
| **v0**    | Everyone (Chrome Web Store) | Opt-in LLM rewrite, auto-select the best method, contributor guide                          |

Details: [docs/PLAN.md](docs/PLAN.md)

## Install

Add Prompt Zipper from the [Chrome Web Store](https://chromewebstore.google.com/detail/prompt-zipper/mnfejhkpacnipaejbpchcenbigefefnh), or in Edge from [Microsoft Edge Add-ons](https://microsoftedge.microsoft.com/addons/detail/prompt-zipper/hcckafkdghoniebaglfiilkcjdllaoih). The browser keeps it up to date.

To try a build that isn't in the store yet, install it by hand:

1. Download `prompt-zipper-<version>.zip` from the [latest release](https://github.com/mh-mansouri/prompt-zipper/releases) and unzip it into a folder you will keep. Chrome loads the extension from that folder.
2. Open `chrome://extensions` and turn on **Developer mode**.
3. Click **Load unpacked** and select the unzipped folder.

To update, unzip the new version into the same folder, then click the reload arrow on the Prompt Zipper card.

## Use it

1. Click the Prompt Zipper icon, paste a prompt, and click **Zip**. Each method shows how much it saves; click one to see its result.
2. Or type a message on Claude, ChatGPT, Gemini or Grok and click **Zip** above the message box (or press Alt+Z). Press Enter or click **Use this** to apply the result, and **Undo** to go back.
3. On any page, select text, right-click it and pick **Zip selected text**. The popup opens with it, already zipped.
4. To change the strength, the method or the sites with a **Zip** button, click **Settings** at the bottom of the popup.

## Claude skill

The [`prompt-zipper` skill](skills/prompt-zipper/SKILL.md) shortens `CLAUDE.md`, `AGENTS.md`, rule files, skill descriptions and prompts with Claude. Claude suggests the cuts. A local script ([`pz.mjs`](skills/prompt-zipper/scripts/pz.mjs), one file, needs Node.js 18+) counts tokens, applies the safe rules, hides code, paths and numbers while Claude rewrites, and checks the result before it writes the file. The original goes to a backup folder outside the project.

| Where                                   | How                                                                                                                                                                |
| --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Claude Code, as a plugin (all projects) | `/plugin marketplace add mh-mansouri/prompt-zipper`, then `/plugin install prompt-zipper@prompt-zipper`                                                            |
| Claude Code, copy the folder            | `skills/prompt-zipper/` → `.claude/skills/` (one project) or `~/.claude/skills/` (all projects)                                                                    |
| Any agent, with the skills CLI          | `npx skills add mh-mansouri/prompt-zipper` (Node.js 22.20+; Claude Code, Codex, Cursor, Copilot and 70+ more, see [skills](https://github.com/vercel-labs/skills)) |
| Other agents                            | Any agent that supports [Agent Skills](https://agentskills.io): copy the folder where it looks for skills                                                          |
| Command line only                       | `node skills/prompt-zipper/scripts/pz.mjs --help`                                                                                                                  |

## Build it yourself

You need [Node.js](https://nodejs.org/) 22.13 or newer.

```sh
npm install
npm run build
```

Then load the `dist` folder with **Load unpacked**, as above. To publish a release, see [CONTRIBUTING.md](CONTRIBUTING.md#releasing).

## Contributing

Prompt Zipper is an open project and contributions are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md). If a shortened prompt means something different from yours, please [report it](https://github.com/mh-mansouri/prompt-zipper/issues/new?template=1-meaning-lost.yml).

## Privacy

The extension asks for:

- Access to claude.ai, chatgpt.com, gemini.google.com and grok.com, to show a **Zip** button next to the message box. It reads your message only when you click **Zip** or press Alt+Z, changes it only when you click **Use this** or press Enter in the panel, and never sends it.
- `contextMenus`, `activeTab` and `scripting`, for **Zip selected text** in the right-click menu. Only when you click it, it reads the text you selected in that tab and hands it to the popup, in memory.
- `storage`, to keep your settings in this browser.

It has no other permissions. Your prompts are not stored and do not leave your browser. See the full [privacy policy](PRIVACY.md).

Prompt Zipper does not collect personal data. We may use different methods to compress/minimize prompts in order to compare, select, or merge those methods.

## License

[MIT](LICENSE)
