---
name: prompt-zipper
description: "Shortens prompts, CLAUDE.md, AGENTS.md, rule files and skill descriptions without losing their meaning, and proves it. A local script counts tokens, applies safe rules, hides code, paths and numbers while you rewrite, and checks the result against the original before anything is written. Use it whenever the user wants to shorten, compress, trim or tighten a prompt or rule file, even a single prompt pasted in the chat, to cut the tokens a project loads every session, or to check that a rewrite kept every rule. Don't shorten such text by hand: the script's check is what shows nothing was lost."
license: MIT
compatibility: Needs Node.js 18 or later. Runs offline; nothing is sent anywhere.
metadata:
  source: https://github.com/mh-mansouri/prompt-zipper
---

# Prompt Zipper

Shorten text that a model reads, keep its meaning, and prove it. You suggest the cuts that need
judgment. The script counts tokens, applies safe rules, hides the parts that must not change while
you rewrite, and checks the result before anything is written.

**Script:** `node <this skill's folder>/scripts/pz.mjs`. In Claude Code:
`node "${CLAUDE_SKILL_DIR}/scripts/pz.mjs"`. Below, `pz` means that command; `pz --help` lists
every option.

## Rules

- Change the user's file only after they say yes to your list of cuts, and only with `pz apply`
  (it checks the new text and backs the file up outside the project first).
- If `pz` refuses a file because it looks like it holds a secret (exit code 2), stop. Tell the
  user the line number it gave. Don't open the file yourself, and never print a secret.
- Keep working files (keep list, masked text, drafts) in a temp folder outside the project.
- Keep every `[[pz:N]]` marker exactly as it is. A marker may move with its sentence. Remove one
  only as part of a cut the user agreed to.
- Token counts are approximate (`o200k_base`). Report the percentage saved.
- If `node` is not installed, say so, and point to the Prompt Zipper Chrome extension for single
  prompts.

## Steps

```mermaid
flowchart LR
  A[1 Measure] --> B[2 Safe rules] --> C[3 Keep list] --> D[4 Propose cuts]
  D -->|user says yes| E[5 Rewrite masked] --> F[6 Restore] --> G[7 Check] --> H[8 Apply] --> I[9 Report]
  D -->|no| J[Stop]
```

1. **Measure.** `pz count <file>`. For "what does this project load every session", run
   `pz count --session`. Note files over 200 lines: Anthropic advises keeping each CLAUDE.md under
   200 lines.
2. **Safe rules first.** `pz zip <file> --out <tmp>/step1.md`. Use `--level aggressive` only if
   the user wants telegraphic text. Exit code 1 means no safe change; copy the file to step1.md.
3. **Keep list.** Read step1.md and write `<tmp>/keep.txt`, one entry per line, copied exactly:
   every rule as a whole phrase, with its rule word and what it applies to ("never log card
   numbers", "do not include commits that only change tests"), every number with its unit, every
   name of a tool, file or person, and every trigger phrase of a skill description. No single
   common words ("_", "comment", "Added"): they always match, so they guard nothing. When a cut
   will reword an entry, write `original | new wording`, and only if both mean exactly the same.
4. **Propose cuts.** Show a numbered list; for each, what goes and why. Look for:
   - the same rule twice, in one file or across CLAUDE.md, AGENTS.md and rule files
   - text the model already knows ("This file provides guidance to Claude Code...")
   - long explanations that a short rule can replace
   - sections needed only now and then: suggest moving them into a skill or a linked file, so
     they stop loading every session
   - wordy sentences that can become short phrases (keep the rule words)

   Ask which numbers to apply, and stop if the user says none.

5. **Rewrite masked.** `pz mask <tmp>/step1.md --out <tmp>/masked.md`, then edit masked.md to
   apply only the approved cuts. Note the number of any marker you removed as part of a cut.
6. **Restore.** `pz unmask <tmp>/masked.md --out <tmp>/new.md`, adding `--allow-drop N,M` for the
   markers you noted. Exit code 1 means a marker was changed, repeated or lost: fix masked.md and
   run it again.
7. **Check.** `pz check <file> <tmp>/new.md --keep <tmp>/keep.txt`. If it lists a lost part, show
   it to the user. Only parts of approved cuts may be lost ("another copy is still there" means a
   repeated rule was removed). A warning about fewer list items needs a look, not a stop.
8. **Apply.** `pz apply <file> <tmp>/new.md --keep <tmp>/keep.txt`. Add `--force` only if the
   user agreed to each loss the check listed.
9. **Report** in a table: file, tokens before and after, percentage saved, cuts applied, check
   result, and the backup path that `pz apply` printed.

**Skill descriptions:** front matter is hidden when masked, so edit `description:` directly in
new.md after step 6. Keep every trigger phrase from the keep list; the other keys must not change,
and `pz check` reports them if they do.

**A single prompt the user pastes:** use the script here too, even for a short prompt. Save the
prompt to `<tmp>/prompt.txt`, run steps 2, 3 and 5 to 7 on it (skip the list of cuts unless the
user asked to see them first), then show the short version and the percentage saved instead of
applying it. Write nothing in the project.

## Exit codes

| Code | Meaning                                                                        |
| ---- | ------------------------------------------------------------------------------ |
| 0    | Done                                                                           |
| 1    | A check failed; nothing was written                                            |
| 2    | Could not run: bad arguments, unreadable file, or the file looks like a secret |
