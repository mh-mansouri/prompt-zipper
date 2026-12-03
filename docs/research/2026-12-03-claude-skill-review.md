# Claude Skill review (step 1)

Written 3 December 2026 for the plan item "Claude Skill, step 1: review". The owner approves it before step 2 (build).

## Recommendation

Build one skill, `prompt-zipper`, in this repo under `skills/prompt-zipper/`. It ships a single-file
script built from `core` and uses it as a **meter and a guard**: Claude suggests the cuts that need
judgment, and the script counts tokens, applies the safe rules, and proves that nothing protected
was lost.

```mermaid
flowchart LR
  A[File or prompt] --> B[Script: count tokens]
  B --> C[Script: safe rules, light or normal]
  C --> D[Claude: suggests cuts that need judgment, as a list]
  D --> E{User OK?}
  E -- yes --> F[Apply]
  E -- no --> G[Keep the original]
  F --> H[Script: check the new text against the original]
  H -- pass --> I[Report: tokens before and after, changes]
  H -- fail --> G
```

## 1. What the skill adds that Claude can't do alone

| Need                                 | Claude alone                                                                                   | With the script                                                                                       |
| ------------------------------------ | ---------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| The same result every time           | A rewrite differs from run to run                                                              | Tested rules give the same output every time                                                          |
| Proof that nothing important is lost | Claude's own word                                                                              | Protected spans (code, URLs, numbers, quotes, data) and a keep list are checked; on damage, no change |
| Token counts                         | Claude can't count tokens in its own context                                                   | A local count (approx.), before and after                                                             |
| A change list with undo              | One rewritten file                                                                             | Each change with the rule that made it                                                                |
| Cost                                 | Claude writes the whole file out again, so a long file costs that many output tokens           | The script writes the file; Claude reads a short summary                                              |
| Cuts that need judgment              | **Good at this:** repeated rules across files, text that belongs in a skill, long explanations | Can't do this; it only applies rules                                                                  |

So the two work best together: Claude finds the big cuts, the script keeps them safe.

## 2. Where it helps: what a test showed

The current engine (Rules + Structure) was run on five real rule files from public repos (`AGENTS.md`,
`CLAUDE.md`, two `SKILL.md`, `CONTRIBUTING.md`, 453 to 1,797 tokens each):

| Level                     | Saving                | What changed                                                                      |
| ------------------------- | --------------------- | --------------------------------------------------------------------------------- |
| Normal                    | 0% on all 5           | Nothing: these files have no politeness or filler                                 |
| Aggressive                | 0.6% to 4.9%          | 87 dropped articles ("the", "a"); bold removed from **me** and **you** in a table |
| (Benchmark, chat prompts) | 8.9% median at Normal | For comparison, from the beta results                                             |

All results stayed intact. The lesson: today's rules are made for chat prompts. Rule files written
tersely have little of that, and their big savings need judgment, which is Claude's part above.
Removing bold from a rule file can also weaken a rule, so rule files need their own protections
(see 4).

| Text                                 | When it's loaded                                                                                                                                                                                   | Value of the skill                                    |
| ------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------- |
| `CLAUDE.md`, `AGENTS.md`, rule files | Every session, in full. Anthropic: "target under 200 lines per CLAUDE.md file. Longer files consume more context and reduce adherence" [1]                                                         | **High**: a saving repeats every session              |
| Files pulled in with `@path`         | With the file that imports them: imports "don't reduce its context cost" [1]                                                                                                                       | High, same as above                                   |
| Skill descriptions                   | Always: about 100 tokens per skill [2]. Claude Code's skill list has a budget of 1% of the context window and "drops some descriptions" when over it; each entry is capped at 1,536 characters [3] | Medium: shorter descriptions keep every skill visible |
| `SKILL.md` body                      | Only when the skill runs; Anthropic suggests under 5k tokens [2]                                                                                                                                   | Medium                                                |
| One-off chat prompts                 | Once                                                                                                                                                                                               | Low here: the Chrome extension already covers them    |

## 3. Similar skills

| Skill                                                                    | How it works                                                                                                                                                                   | Saving                                                      | Note                                                                                                                                    |
| ------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| caveman-compress (JuliusBrussee/caveman, 124.6k stars on 3 Dec 2026) [4] | An LLM rewrites the file (Anthropic API key, or `claude --print`); then a script checks headings, code blocks, URLs, paths and bullets; overwrites the file and keeps a backup | 33.2% over 5 sample files (o200k tokenizer)                 | Sends the whole file to the model provider. Its README says the checks "did not establish general semantic or task-quality equivalence" |
| optimize-claude-md [5]                                                   | "Audits CLAUDE.md files and `.claude/rules/` for context bloat and emits ranked fixes"; modes audit, trim and extract (moves text to linked files)                             | Not stated                                                  | Triggers on Claude Code's "Large CLAUDE.md will impact performance (Xk chars > 40.0k)" warning                                          |
| Token Optimizer (alexgreensh/token-optimizer) [6]                        | Measures where tokens go (configs, skills, memory) and compresses command output with hooks                                                                                    | Per feature, e.g. "~10%" for shell output (its own figures) | A measuring tool, not a rule-file rewriter                                                                                              |

Prompt Zipper should not compete on the size of the saving. Its place is **safe and checked**: local,
the same every time, each change visible, nothing overwritten without an OK. A `check` command
(see 4) would even guard rewrites made by Claude or by other tools.

### Learning from caveman-compress (owner's idea, 3 December 2026)

The owner named two more uses of the closest similar skill [4]: see how Prompt Zipper must differ,
and find how to **improve it or build a fusion** of both approaches.

**Ideas to borrow** (all go into step 2; they are small and about safety):

| Idea                        | In caveman-compress                                                              | For Prompt Zipper                                                                               |
| --------------------------- | -------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| B1. Structure checks        | After compressing, it checks headings, code blocks, URLs, file paths and bullets | Part of the rule-file protections (decision 3); add headings and bullets to the check           |
| B2. Backup outside the repo | The original is saved outside the project before the file is overwritten         | The skill saves the original to a backup folder outside the repo before it writes               |
| B3. Refuse secret files     | It refuses files with secret-like names and text that holds a key or token       | The script checks the file name and text for secrets first, and the skill stops if it finds any |
| B4. Fixed sample files      | Savings are measured on 5 fixed sample files                                     | The 5 rule-file bench prompts in step 2                                                         |

**Fusion ideas** (the owner's OK on 3 December 2026: F1 to F3 in step 2, F4 to F6 after v0):

| #   | Idea                                    | How it works                                                                                                                                                                                                            | Size | When                                                                            |
| --- | --------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---- | ------------------------------------------------------------------------------- |
| F1  | **Masked AI rewrite**                   | `protect()` hides code, URLs, numbers and quotes behind markers; Claude rewrites only the prose in a terse style; `restore()` puts them back and fails if any marker was touched. The AI never sees the protected parts | S    | Step 2                                                                          |
| F2  | **Keep list first**                     | Before the rewrite, Claude lists every "never", "must", number and name in the file into a keep list; `check` confirms each one survived. This covers the meaning check that caveman-compress says it lacks             | S    | Step 2                                                                          |
| F3  | **Rules first, AI second**              | The free local rules run first, then the AI rewrites what's left: less text for the AI, lower cost                                                                                                                      | S    | Step 2                                                                          |
| F4  | **Learn rules from rewrites**           | Compare AI rewrites of the bench files; a cut that repeats safely becomes a new local rule, so the extension improves too, still offline                                                                                | M    | After v0                                                                        |
| F5  | **Meaning test**                        | Ask Claude the same questions (e.g. "what must you never do?") from the original and from the short version; different answers mean meaning was lost                                                                    | M    | After v0                                                                        |
| F6  | **Offer our check to caveman-compress** | A PR so its users can run `pz check original new`. Its licences (MIT and Apache-2.0) fit ours                                                                                                                           | S    | After v0, and only with the owner's typed OK at that time (it is a public post) |

## 4. Features to add or improve

| #   | Feature                                                                                                                                                          | Why                                                                                                   | Size |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- | ---- |
| 1   | **Command-line script** `pz.mjs`, built from `core` as one file with no install: `zip`, `check`, `count`, `--level`, `--keep`, `--json`, exit codes 0/1/2        | The skill needs it; also useful in CI                                                                 | M    |
| 2   | **`check <original> <new>`**: reports any protected span or keep phrase that the new text lost                                                                   | Guards Claude's cuts and any other rewrite. No similar skill found does this locally with a keep list | M    |
| 3   | **Rule-file protections**: YAML front matter, `@path` imports, relative links `[x](path)`, file paths (`scripts/x.py`), headings, and bold or CAPS on rule words | The test removed bold in a rule file; a changed path or import breaks the file                        | M    |
| 4   | **Keep list per file** (`--keep keep.txt`), like `bench/keep.json`                                                                                               | Lets users name the phrases that must survive                                                         | S    |
| 5   | **`count`**: tokens per file for what loads every session (`CLAUDE.md` chain with imports, `AGENTS.md`, skill descriptions), files over 200 lines flagged        | Shows where a saving pays off before changing anything                                                | S    |
| 6   | **Rule-file benchmark**: 5 more prompts in `bench/` (rule files, skill descriptions) with keep phrases                                                           | New rules for rule files need their own test set                                                      | S    |
| 7   | Optional exact count with the user's own API key                                                                                                                 | Token counting is free but rate-limited and needs a key; the result is itself "an estimate" [7]       | S    |

Notes on counts: the local count uses `cl100k_base`. Claude 4.7 and later models use a tokenizer
that gives "approximately 30 percent more tokens" for the same text [7], so the skill should report
the **percentage** saved, which carries over, and label absolute counts "approx.".

Not recommended: overwriting files without an OK, a hook that changes prompts on its own (against
"You stay in control"), and LLM calls from the script (inside the skill, Claude is already the LLM).

## 5. Where the skill should live

| Option                                                    | For                                                                                                                                                          | Against                                     |
| --------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------- |
| **A. `skills/prompt-zipper/` in this repo (recommended)** | One source for `core`; CI builds the script and tests it with every change; one release tag; a plugin marketplace file at the repo root makes it installable | The repo holds two products                 |
| B. A separate repo                                        | Clean                                                                                                                                                        | The script's copy of `core` drifts; two CIs |
| C. Inside another skills repo                             | Shared audience                                                                                                                                              | Mixes products; a link is enough            |

**Runtimes:**

| Where       | What it needs                                                                                  | Status                                                                                |
| ----------- | ---------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| Claude Code | Node.js 22+ (this repo's `engines`); skills have the same network access as other programs [2] | The skill checks for `node` first; without it, it says so and points to the extension |
| Claude API  | No network, no package installs [2]; one bundled file fits that                                | Unverified that Node.js is in the container: test in step 2                           |
| claude.ai   | Network depends on settings [2]                                                                | Unverified: test an upload in step 2                                                  |

## 6. Step 2 checklist (target 8 December 2026)

- [x] `scripts/build-skill.mjs`: bundle `core`, the methods and the `cl100k_base` ranks into `skills/prompt-zipper/scripts/pz.mjs`
- [x] CLI: `zip`, `check`, `count`, `--level`, `--keep`, `--json`, exit codes 0/1/2, with tests
- [x] Rule-file protections (feature 3), with tests; they also apply in the extension
- [x] `SKILL.md` (under 500 lines) with the flow above; Claude's cuts are a numbered list the user approves
- [x] Evals: 3 to 5 cases taken from `bench/`, at least two of them rule files (5 in `skills/prompt-zipper/evals/evals.json`, run with `node scripts/run-evals.mjs`: 5/5 pass on 3 December, see `evals/results.md`)
- [x] Bench: 5 rule-file prompts with keep phrases
- [x] `.claude-plugin/marketplace.json` for plugin install
- [x] CI builds the script and fails if it is out of date
- [x] F1 masked AI rewrite, F2 keep list first, F3 rules first, AI second: in `SKILL.md`'s flow, using `protect()`, `restore()` and `check`
- [x] B1 to B3: heading and bullet checks, backup outside the repo, refuse secret files

### Step 2 result (3 December 2026)

| Check                                                                      | Result                                                                                                                       |
| -------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| Tests                                                                      | 298 pass (21 new for the command line, 7 new for rule-file protections)                                                      |
| Benchmark, the 30 earlier prompts                                          | Unchanged: 8.9% median at Normal. The new protections cost no saving                                                         |
| Benchmark, 35 prompts with the 5 rule files                                | 7.3% median at Normal; the rule files alone save 0.6% to 8.0%; every keep phrase survives                                    |
| The whole flow on `31-claude-md` (rules, keep list, masked rewrite, check) | Rules alone 5.8%; with Claude's approved cuts on the masked text **27.8%**, check passed, backup written outside the project |
| A removed path in a masked rewrite                                         | `unmask` fails and names it, unless the cut was agreed (`--allow-drop`); `check` reports it too                              |
| A file with a key in it                                                    | Refused with exit code 2 and the line number; the key is not printed                                                         |
| Agent Skills spec check                                                    | Passes (description 460 characters, `SKILL.md` 86 lines)                                                                     |
| Behaviour change in the extension                                          | Bold that marks a rule (`**Never**`, `**IMPORTANT:**`) is no longer removed at Aggressive; plain bold still is               |

## Decisions for the owner

Approved by the owner on 3 December 2026: all four as recommended.

| #   | Question                                                          | Recommended     |
| --- | ----------------------------------------------------------------- | --------------- |
| 1   | Where the skill lives                                             | A: this repo    |
| 2   | The skill's job: guard and meter, with Claude suggesting the cuts | Yes             |
| 3   | Rule-file protections in `core` (they change the extension too)   | Yes             |
| 4   | Optional exact count with the user's own API key                  | Later, after v0 |

## Sources

Checked 3 December 2026.

1. Claude Code docs, Memory: https://code.claude.com/docs/en/memory
2. Claude docs, Agent Skills overview: https://platform.claude.com/docs/en/agents-and-tools/agent-skills/overview
3. Claude Code docs, Skills: https://code.claude.com/docs/en/skills
4. caveman-compress README and SKILL.md: https://github.com/JuliusBrussee/caveman/blob/main/skills/caveman-compress/README.md
5. optimize-claude-md: https://tessl.io/registry/skills/github/mthines/agent-skills/optimize-claude-md
6. Token Optimizer: https://github.com/alexgreensh/token-optimizer
7. Claude docs, Token counting: https://platform.claude.com/docs/en/build-with-claude/token-counting
