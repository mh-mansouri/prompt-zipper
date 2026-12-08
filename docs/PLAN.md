# Prompt Zipper Plan

This document covers what Prompt Zipper is, how it will be built, and the three phases leading up to the first public release: alpha, beta, and v0.

---

## 1. Overview

### The problem

Prompts, system prompts and rule files are full of words that cost tokens but add no meaning: politeness ("Could you please..."), filler ("It is important to note that..."), wordy phrases ("in order to") and repetition. Every extra token costs money, slows responses, and uses up the context window.

### Where the idea came from

While working on another project, asking Claude to compress the project rules showed that many words could be removed without losing any meaning. Prompt Zipper turns that into a tool anyone can use.

### What Prompt Zipper does

Prompt Zipper is a Chrome extension that shortens a prompt before you send it. It:

1. Takes your prompt (pasted into the popup, selected on a page, or typed into a chat box).
2. Produces a shorter version with the same meaning.
3. Shows the before and after token counts and highlights what changed.
4. Lets you accept, edit or undo the result. It never sends anything on your behalf.

### Principles

| Principle               | What it means                                                                                                                          |
| ----------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| **Meaning first**       | A shorter prompt that changes what you asked for is a failure. Code, data rows, URLs, numbers, tags and quoted text are never changed. |
| **You stay in control** | Every change is visible and reversible, and nothing is sent automatically.                                                             |
| **Local by default**    | Compression runs in your browser. No accounts, no analytics, no Prompt Zipper servers.                                                 |
| **Many methods**        | Compression methods are plugins. We compare them, pick the best one for each prompt, or chain them together.                           |
| **Open**                | Anyone can add a method, a rule or a test prompt.                                                                                      |

---

## 2. Implementation plan

### 2.1 Tech stack

| Area           | Choice                                    | Why                                                                                                                                                                                                                                  |
| -------------- | ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Language       | TypeScript                                | Type safety makes contributors' code easier to review                                                                                                                                                                                |
| Extension      | Chrome Manifest V3                        | Required by the Chrome Web Store                                                                                                                                                                                                     |
| Build          | Vite                                      | Fast builds, simple config                                                                                                                                                                                                           |
| Tests          | Vitest                                    | Same config as Vite; runs the core library in Node                                                                                                                                                                                   |
| Token counting | `js-tiktoken` (`o200k_base`), run locally | An approximation that works offline. Claude's tokenizer is not public, so counts are labelled "approx." `o200k_base` (GPT-4o and later) replaced `cl100k_base` on 6 December 2026: the older one counted Persian about twice as high |
| Quality        | ESLint, Prettier, GitHub Actions CI       | Every PR is linted, tested and benchmarked                                                                                                                                                                                           |

### 2.2 Repository layout

```
prompt-zipper/
├── src/
│   ├── core/            # Pure library with no browser APIs; runs in Node and the extension
│   │   ├── types.ts     # Compressor interface and result types
│   │   ├── protect.ts   # Finds spans that must not change (code, URLs, numbers, quotes)
│   │   ├── pipeline.ts  # Runs, compares, selects or chains methods
│   │   └── tokens.ts    # Token counting
│   ├── methods/         # One file per compression method (plugins)
│   │   └── rules/       # Rule-based method and its rule lists
│   └── extension/
│       ├── manifest.json
│       ├── popup/       # Paste, zip, copy
│       ├── content/     # In-page "Zip" button for chat sites (beta)
│       ├── background/  # Service worker and context menu
│       └── options/     # Settings page
├── bench/               # Benchmark prompts and the script that scores methods
├── tests/
└── docs/
```

### 2.3 The method interface

Every compression method implements one small interface, so methods can be added, compared and combined:

```ts
interface Compressor {
  id: string; // e.g. "rules"
  name: string; // shown in the UI
  compress(input: string, opts: CompressOptions): Promise<MethodResult>;
}

interface MethodResult {
  output: string;
  changes: Change[]; // used to show the diff and to undo
}
```

A method only does the compressing. The pipeline (`zip()` in `src/core/pipeline.ts`) does everything else:

1. Masks protected spans, so the method never sees them.
2. Runs the method.
3. Restores the spans. If any span was removed, duplicated or altered, it returns the original text unchanged and sets `intact: false`.
4. Counts tokens before and after.
5. Builds a word-level diff (`src/core/diff.ts`). Each change can be undone on its own, and a protected span is never split. A change that would mean something else when half undone, such as merged rules, is marked `atomic` and undone as a whole.

See [`src/core/types.ts`](../src/core/types.ts) for the full types.

### 2.4 Compression methods

| #   | Method                       | How it works                                                                                                                                     | Runs          | Phase    |
| --- | ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ | ------------- | -------- |
| 1   | **Rules**                    | Deterministic find-and-replace: filler phrases, politeness, wordy phrases ("in order to" → "to"), extra whitespace and blank lines               | Locally       | Alpha    |
| 2   | **Structure**                | Merges neighboring rules that share an opening ("Do not a. Do not b." → "Do not: a; b.") and removes a rule repeated in the same list            | Locally       | Beta     |
| 3   | **LLM rewrite** (opt-in)     | Asks an LLM to compress the prompt, using **your own** API key. The text goes straight from your browser to the provider you choose, never to us | Your provider | v0       |
| 4   | **Token pruning** (research) | A small model running in the browser drops low-information tokens (similar to LLMLingua)                                                         | Locally       | After v0 |

**Comparing, selecting and merging:** the pipeline can run several methods on the same prompt, score each result (tokens saved, protected spans kept, similarity to the original), and either show them side by side, pick the best automatically, or chain them (for example, Rules followed by Structure).

### 2.5 Measuring quality

- **Benchmark set** (`bench/`): real-world prompts such as coding requests, system prompts and rule files, each with notes on what must be kept.
- **Metrics** per method:
  - Token reduction (%)
  - Protected-span integrity (must be 100%)
  - Meaning similarity (manual review at first; a local embedding check later)
- CI runs the benchmark on every PR and posts the results, so a new rule can't quietly make things worse.

### 2.6 Privacy and permissions

- No analytics, telemetry or remote logging.
- Token counting is local. The tokenizer vocabulary (about 1 MB) is bundled with the extension and never downloaded at runtime.
- Prompts are never stored. Settings (strength, method and the sites with a Zip button) stay on the user's device, in `chrome.storage.local`.
- Minimal permissions: access to `claude.ai`, `chatgpt.com`, `gemini.google.com` and `grok.com` only, for the in-page button; `contextMenus`, `activeTab` and `scripting` for "Zip selected text", which reads the selection in that tab only when the menu item is clicked; and `storage` for the settings. The selected text goes to the popup through `chrome.storage.session` (memory only) and is removed when the popup takes it.
- The in-page button reads the message only when clicked, changes it only on "Use this" (or Enter in the panel), and never sends it. While it changes the message, and for a moment after, it keeps Enter from reaching the site. The shortcut (Alt+Z) is handled by Chrome, so no page is watched for keys. Compression runs in the extension's background worker.
- LLM rewrite is off by default. When it's on, a clear notice says the prompt will be sent to the chosen provider.

---

## 3. Phases

### Alpha: it works (developers, installed with "Load unpacked")

**Goal:** prove that the core compression is useful and safe.

- [x] Project scaffold: TypeScript, Vite, Vitest, ESLint, Prettier, CI
- [x] `core`: compressor interface, protected spans, pipeline, token counting
- [x] Method 1: **Rules**, with three strength levels (light, normal, aggressive), first set of rules
- [x] Popup: paste text, click "Zip", see the result with token counts, copy it
- [x] Benchmark script (with `--show=<level>` to read outputs)
- [x] Benchmark set v1: 30 prompts, each with a list of phrases that must survive (`bench/keep.json`)
- [x] Unit tests for every rule and for protected spans
- [x] Measure savings on the benchmark: 8.2% median at Normal (Light 3.9%, Aggressive 13.9%)
- [x] Extension icon
- [x] Loads in Chrome with "Load unpacked"
- [x] Zip and copy a prompt in the installed extension

**Done when:** protected spans stay 100% intact, every phrase in `bench/keep.json` survives, all tests pass, and the extension works when loaded in Chrome.

### Beta: it fits your workflow (testers, installed from a GitHub release zip)

**Goal:** use Prompt Zipper where people actually write prompts, and compare methods.

- [x] In-page "Zip" button on Claude.ai, tested on the live site
- [x] In-page "Zip" button on ChatGPT and Gemini, tested on the live sites
- [x] In-page "Zip" button on Grok, tested on the live site
- [x] Right-click menu: "Zip selected text" opens the popup with the selection, already zipped
- [x] Diff view in the popup that highlights removed and changed words. Click a change to undo it
- [x] Method 2: **Structure**. Turning paragraphs into bullets was dropped: it made 20 of 21 benchmark paragraphs longer
- [x] Comparison view in the popup: run every method, see each saving, pick a result, and make it the default
- [x] Chaining: run methods in sequence (the popup uses Rules, then Structure)
- [x] Options page: method, strength level, sites the button appears on. The strength picked in the popup or the Zip panel is remembered
- [x] Report savings on the benchmark: 8.9% median at Normal with Rules + Structure (7.9% with Rules alone, since "in order to" is kept where it can mean sorted). Structure mostly helps rule files
- [x] GitHub issue templates for bugs, new rules and meaning-loss reports
- [x] Release zip for testers, built and published by CI from a version tag (first: 0.1.0-beta.1)

A 15% median saving was a target for alpha, then beta, and was dropped as a requirement: short, direct prompts have little to remove, and safe local methods should not be pushed to remove more. The benchmark still reports savings.

**Done when:** it works reliably on all three sites, the issues testers report are triaged, and no confirmed meaning-loss bugs remain open.

### v0: first public release (everyone, via the Chrome Web Store)

**Goal:** a stable, documented release that other people can build on.

- [ ] Method 3: **LLM rewrite** (opt-in, uses your own key)
- [ ] Auto-select: pick the best result based on the benchmark metrics
- [x] Privacy policy page, as required by the Chrome Web Store ([PRIVACY.md](../PRIVACY.md))
- [x] Store listing: icon, screenshots, description. Public on the Chrome Web Store since 3 December 2026 (see [docs/store](store/README.md))
- [ ] **Next aim 1:** raise the shortening rate. Test new methods on the benchmark and keep only those that keep every `keep.json` phrase
- [x] **Next aim 2:** Persian (Farsi) prompts: rules for Persian filler and wordy phrases, and right-to-left text in the diff (started and built 4 December 2026: 26 rules, 3 bench prompts at 9 to 15% shorter at Normal, see [the research note](research/2026-12-04-persian-rules.md)). The owner reviewed and approved the rule list on 4 December 2026; ideas left for later are in the note. Live on the Chrome Web Store as 0.1.0-beta.5 (owner confirmed Google's approval on 7 December 2026).
- [x] **Next aim 3:** casual English and spoken Persian (owner's idea, 6 December 2026; built the same day, see [the research note](research/2026-12-06-casual-text.md)): chat extras (greetings, "hope you're well", "lol", smileys, "!!!", stretched words, tone-only emoji), spoken spellings of the Persian rules, the Persian stretch mark, and 4 bench prompts (39 to 42) at 10 to 25% shorter at Normal. Formal and spoken Persian are not converted into each other: it saves almost no tokens.
- [x] **Claude Skill, step 1: review** (target 4 December 2026; done 3 December, findings in [docs/research](research/2026-12-03-claude-skill-review.md)). What a Prompt Zipper skill could do that Claude can't do alone (the same rules every time, the `keep.json` check, token counts), where it helps (prompts, `CLAUDE.md` and `AGENTS.md`, rule files, skill descriptions), which features to add or improve, and where the skill should live. Write the findings in `docs/research/`. The owner approves them before step 2.
- [x] **Claude Skill, step 2: build** (after the owner approves step 1; target 8 December 2026; done 3 December, see [the skill](../skills/prompt-zipper/SKILL.md) and the review's step 2 result). `SKILL.md`, a command-line script that runs `core`, and evals taken from `bench/`. Step 1's decisions were approved on 3 December; the fusion ideas F1 to F3 and the borrowed ideas B1 to B3 are part of this step (see the review).
- [x] Contributor guide: how to add a rule, how to add a method (with a template), how to add a benchmark prompt (done 6 December 2026, see [CONTRIBUTING.md](../CONTRIBUTING.md))
- [x] `good first issue` labels for new contributors (6 December 2026: issues #1 to #3)

**Done when:** it's published on the Chrome Web Store, the docs are complete, and an outside contributor has merged at least one PR.

### After v0 (ideas)

- Fusion ideas from the Claude Skill review (owner's idea, 3 December 2026; details in [docs/research](research/2026-12-03-claude-skill-review.md)): **F4** learn new local rules from AI rewrites of the bench files; **F5** a meaning test that asks the same questions of the original and the short version; **F6** offer `pz check` to caveman-compress as a PR (public post: needs the owner's typed OK at that time)
- Method 4: token pruning with a small model running in the browser
- Firefox version. Edge needs no separate version: the same zip works in Edge 158 (tested 6 December 2026), and the Edge Add-ons listing steps are in [docs/store/edge.md](store/edge.md) (owner's OK 6 December 2026). Live on [Microsoft Edge Add-ons](https://microsoftedge.microsoft.com/addons/detail/prompt-zipper/hcckafkdghoniebaglfiilkcjdllaoih) as 0.1.0-beta.5 since 8 December 2026
- Shareable rule packs (for example, "coding prompts" or "rule files")
- A command-line tool and npm package built on `core`, for compressing files such as `CLAUDE.md`
- Phones and tablets: Gboard and Samsung Keyboard have no public plug-in API. The route is an Android app that adds **Zip** to the text-selection menu (`ACTION_PROCESS_TEXT`) and replaces the selected text, so it works with any keyboard. A first test could be an installable web app that receives shared text (Web Share Target). iOS still needs checking: a custom keyboard extension is possible, but it replaces the user's keyboard.

### Ideas saved for later

- A view with only the short text, and the changes behind a button. Open question: seeing what was removed is what makes it safe.
- The Zip button inside the site's own toolbar. Open question: it could break whenever the site changes.
- Shorten while typing. Open question: it conflicts with reading the message only on click.

---

## 4. How to help right now

- Suggest rules: share wordy phrases and their shorter versions in an issue.
- Contribute benchmark prompts. Remove any personal data first.
- Pick an unchecked alpha item and open a draft PR.
