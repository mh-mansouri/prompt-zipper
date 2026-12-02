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
- `src/methods/rules/rules.ts`: the rule list.
- `src/extension/popup/`: the popup.
- `src/extension/options/`: the settings page. The settings and their defaults are in `src/extension/shared/settings.ts`.
- `src/extension/content/`: the in-page button and panel.
- `src/extension/shared/sites.ts`: the supported chat sites and where their message box is. To add a site, list it there and in `content_scripts.matches` in `manifest.json` (a test checks that the two agree).
- `src/extension/background/`: compresses text for the in-page button, and runs the right-click menu (`selection.ts`).
- `scripts/build.mjs`: builds all of them into `dist/`.
- `bench/`: benchmark prompts and script. See [bench/README.md](bench/README.md).

## Adding a rule

1. Add it to the right list in `src/methods/rules/rules.ts`:
   - **Light:** exact equivalents only ("in order to" → "to").
   - **Normal:** politeness and filler that carry no instruction.
   - **Aggressive:** hedges, intensifiers and articles.
2. Add at least one example to `EXAMPLES` in `tests/rules.test.ts`. The tests fail if a rule has none.
3. If the phrase can also carry meaning ("will please the audience"), add a case to `UNCHANGED` showing it is kept.
4. Run `npm run bench -- --show=normal` and read the outputs.

## Adding a method

1. Create `src/methods/<id>/index.ts` that exports a `Compressor`, with a one-sentence `description` for the settings page.
2. Register it in `METHODS` in `src/methods/index.ts`.
3. Add tests. The benchmark picks it up automatically.

## Ideas welcome

- New compression methods
- Ways to compare methods (tokens saved vs. meaning kept)
- Test prompts and benchmarks
- UI and usability improvements

## Privacy rule

Contributions must not collect, store, or send users' personal data.
