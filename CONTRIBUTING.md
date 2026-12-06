# Contributing to Prompt Zipper

Thanks for your interest in helping.

## Reporting a problem

Open an [issue](https://github.com/mh-mansouri/prompt-zipper/issues/new/choose) and pick a form:

- **Meaning lost:** a shortened prompt means something different. These matter most.
- **Bug:** something doesn't work.
- **Rule suggestion:** a wordy phrase Prompt Zipper could shorten.

Issues are public, so remove anything private from prompts and screenshots first.

## How to contribute

1. Fork the repo and create a branch from `main`.
2. Make your change. Keep each pull request focused on one thing.
3. Run `npm run check` (types, lint, formatting, tests, build and benchmark). CI runs the same checks.
4. Describe what you changed and why in the pull request.

## Commands

| Command                          | What it does                                      |
| -------------------------------- | ------------------------------------------------- |
| `npm install`                    | Install dependencies                              |
| `npm run build`                  | Build the extension into `dist/`                  |
| `npm run dev`                    | Rebuild `dist/` on every change                   |
| `npm test`                       | Run the tests                                     |
| `npm run bench`                  | Show token savings on the benchmark prompts       |
| `npm run bench -- --show=normal` | Also print each output, to check meaning was kept |
| `npm run check`                  | Everything CI runs                                |

## Where things live

- `src/core/`: the pipeline, protected spans and token counting. No browser APIs, so it also runs in Node.
- `src/methods/`: compression methods. Each method implements `Compressor` from `src/core/types.ts`.
- `src/methods/rules/rules.ts`: the English rules. Persian (Farsi) rules are in `persian.ts`, and the smiley and emoji patterns both use are in `chat.ts`.
- `src/cli/pz.ts` and `skills/prompt-zipper/`: the Claude skill. `npm run build:skill` bundles the CLI, `core` and the methods into `skills/prompt-zipper/scripts/pz.mjs`.
- `src/extension/popup/`: the popup.
- `src/extension/options/`: the settings page. The settings and their defaults are in `src/extension/shared/settings.ts`.
- `src/extension/content/`: the in-page button and panel.
- `src/extension/shared/sites.ts`: the supported chat sites and where their message box is. To add a site, list it there and in `content_scripts.matches` in `manifest.json` (a test checks that the two agree).
- `src/extension/background/`: compresses text for the in-page button, and runs the right-click menu (`selection.ts`).
- `scripts/build.mjs`: builds all of them into `dist/`.
- `bench/`: benchmark prompts and script. See [bench/README.md](bench/README.md).

## Adding a rule

1. Add it to the right list. English rules go in `src/methods/rules/rules.ts`, Persian rules in `src/methods/rules/persian.ts`:

   | Level      | English list  | Persian list     | What goes in it                                  |
   | ---------- | ------------- | ---------------- | ------------------------------------------------ |
   | Light      | `WORDY`       | `FA_WORDY`       | Exact equivalents only ("in order to" → "to")    |
   | Normal     | `FILLER`      | `FA_FILLER`      | Politeness, greetings and filler with no request |
   | Aggressive | `TELEGRAPHIC` | `FA_TELEGRAPHIC` | Hedges, intensifiers and articles                |

   The comment above `Rule` in `rules.ts` explains `find`, `replace` and `startOnly`.

2. Add at least one example to `EXAMPLES` in `tests/rules.test.ts`. The tests fail if a rule has none.
3. If the phrase can also carry meaning ("will please the audience"), add a case to `UNCHANGED` showing it is kept.
4. Run `npm run bench -- --show=normal` and read the outputs.
5. Run `npm run build:skill` and commit `skills/prompt-zipper/scripts/pz.mjs` too. CI fails if that file is out of date. This applies to any change in `src/core/`, `src/methods/` or `src/cli/`.

## Adding a method

1. Create `src/methods/<id>/index.ts`. This template passes the type check and lint; replace its body with your method:

   ```ts
   import type { Change, Compressor } from '../../core/types';

   /** Example: one line on what it shortens, and what it never touches. */
   export const exampleCompressor: Compressor = {
     id: 'example',
     name: 'Example',
     description: 'One sentence for the settings page: what it changes.',
     async compress(input, { level }) {
       const changes: Change[] = [];
       // Code, quotes, URLs and numbers arrive masked: move them along, never edit or drop them.
       const before = 'in order to';
       const after = level === 'light' ? before : 'to';
       const output = input.replaceAll(before, after);
       // Record every edit, so the diff shows it and the user can undo it.
       if (output !== input) changes.push({ source: 'example/in-order-to', before, after });
       return { output, changes };
     },
   };
   ```

2. Register it in `METHODS` in `src/methods/index.ts`.
3. Add tests in `tests/<id>.test.ts`. The benchmark picks the method up automatically and fails if it damages protected text or drops a phrase in `bench/keep.json`.
4. Run `npm run build:skill` and commit `skills/prompt-zipper/scripts/pz.mjs` too.

## Adding a benchmark prompt

Add a `.txt` file to `bench/prompts/` and list the phrases that must survive in `bench/keep.json`. Remove all personal data first. The steps are in [bench/README.md](bench/README.md#adding-a-prompt).

## Releasing

1. Set the new version: `npm version 0.1.0-beta.3 --no-git-tag-version`, then the same version in `src/extension/public/manifest.json`: `version_name` as it is, and `version` in numbers only, with the beta number as a fourth number (`0.1.0.3`). The Chrome Web Store takes only a higher `version` with every upload, so after the 0.1.0 betas, the next stable version is 0.1.1 or higher. Set the same version in `.claude-plugin/plugin.json` too, so the Claude plugin directory sees the update. A test checks that the three files agree.
2. Commit and push.
3. Push a tag with the same version: `git tag v0.1.0-beta.3 && git push origin v0.1.0-beta.3`.

The Release workflow then runs the checks, zips `dist/` and publishes the release with the notes in `.github/release-notes.md`. A version with `-` in it (beta, rc) is marked as a pre-release.

## Ideas welcome

- New compression methods
- Ways to compare methods (tokens saved vs. meaning kept)
- Test prompts and benchmarks
- UI and usability improvements

## Privacy rule

Contributions must not collect, store, or send users' personal data.
