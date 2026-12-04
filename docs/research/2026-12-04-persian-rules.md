# Persian (Farsi) prompts: rules and right-to-left text

Written: 4 December 2026. Covers PLAN.md "Next aim 2". Code: [`src/methods/rules/persian.ts`](../../src/methods/rules/persian.ts).

## Result

| Item             | Result                                                                                                                        |
| ---------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| Rules            | 26 Persian rules: 13 at Light, 11 at Normal, 2 at Aggressive                                                                  |
| Tests            | Every rule has an example; 16 traps that must stay unchanged (`tests/rules.test.ts`)                                          |
| Bench            | 3 Persian prompts (36 to 38): 3.9 to 4.6% shorter at Light, 8.9 to 14.9% at Normal; every `keep.json` phrase kept             |
| Protected text   | Persian digits (۰ to ۹, ٫ ٬ ٪) are numbers; bold Persian rule words (**هرگز**, **فقط**, **نباید**...) are kept, as in English |
| Diff view        | `dir="auto"` plus `unicode-bidi: plaintext`: each line takes its own direction                                                |
| Popup text boxes | `dir="auto"`                                                                                                                  |

**Needs review:** a native speaker checks the rule list below before the next release. Only one phrase (است for می‌باشد) has a written style-guide source; the rest rest on everyday usage.

## How Persian text differs, and what the code does

| Fact                                                                                                                | Source                                                                                                             | What the code does                                                                           |
| ------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------- |
| Persian uses ی (U+06CC) and ک (U+06A9), not Arabic ي (U+064A) and ك (U+0643); some keyboards type the Arabic ones   | [r12a: Persian script notes](https://r12a.github.io/scripts/arab/pes)                                              | Every rule matches both forms (and ى)                                                        |
| The half-space (ZWNJ, U+200C) stops letters joining, as in plurals with ‌ها                                         | [r12a](https://r12a.github.io/scripts/arab/pes)                                                                    | Phrases match "می‌خواهم", "می خواهم" and "میخواهم"; ZWNJ counts as part of a word            |
| Persian punctuation: ، ؛ ؟ and « »                                                                                  | [r12a](https://r12a.github.io/scripts/arab/pes)                                                                    | ؟ ends a sentence; » can close one; no space before ، (tidy rule); « » was already protected |
| Persian digits ۰ to ۹ and the Arabic percent sign ٪                                                                 | [r12a](https://r12a.github.io/scripts/arab/pes)                                                                    | Protected like other numbers                                                                 |
| JavaScript's `\b` only knows A to Z                                                                                 | ECMAScript: `\b` is defined by `\w`, which is ASCII                                                                | Persian rules write word edges out (`START`, `END`)                                          |
| `dir="auto"` picks direction from the first strong letter; "should be used for data with an unknown directionality" | [MDN: dir](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Global_attributes/dir)                      | Set on the diff view and both text boxes                                                     |
| Browsers give `textarea[dir=auto]` and `pre[dir=auto]` `unicode-bidi: plaintext` (direction per paragraph)          | [HTML spec: rendering, bidirectional text](https://html.spec.whatwg.org/multipage/rendering.html)                  | The diff view is a `div`, so it sets `unicode-bidi: plaintext` itself                        |
| W3C: use `dir=auto` (or `bdi`) for text whose direction is not known in advance                                     | [W3C: inline bidi markup](https://www.w3.org/International/articles/inline-bidi-markup/)                           | Same as above                                                                                |
| Persian style guides: avoid redundant words (حشو); write «است», not «می‌باشد»                                       | [Persian Wikipedia style guide: درست‌نویسی](https://fa.wikipedia.org/wiki/ویکی‌پدیا:درست‌نویسی), sections 1 and 11 | Light rules below                                                                            |
| «در صورتی که» can mean "if" and also "whereas"                                                                      | [abadis: whereas](https://abadis.ir/entofa/whereas/)                                                               | Replaced by «اگر» only at the start of a sentence                                            |

## The rules

| Level      | Rule                                      | Before → after                                                                 | Kept on purpose                                   |
| ---------- | ----------------------------------------- | ------------------------------------------------------------------------------ | ------------------------------------------------- |
| Light      | `fa/wordy/in-order-to`                    | به منظور → برای                                                                | «به منظور من» (my meaning)                        |
| Light      | `fa/wordy/because`                        | به دلیل / علت / سبب اینکه → چون                                                | «به خاطر اینکه»: can mean "so that"               |
| Light      | `fa/wordy/although`                       | علی‌رغم / به رغم / با وجود اینکه → با اینکه                                    |                                                   |
| Light      | `fa/wordy/now`                            | در حال حاضر → اکنون                                                            | «در حال حاضرِ خود» (its present state)             |
| Light      | `fa/wordy/except`                         | به استثنای → به جز                                                             |                                                   |
| Light      | `fa/wordy/many`                           | تعداد زیادی از → بسیاری از                                                     | «تعداد زیادی» without «از»                        |
| Light      | `fa/wordy/daily`                          | به صورت / به طور روزانه، هفتگی... → روزانه...                                  |                                                   |
| Light      | `fa/wordy/is`, `are`, `is-not`, `are-not` | می‌باشد → است, می‌باشند → هستند, نمی‌باشد → نیست, نمی‌باشند → نیستند           |                                                   |
| Light      | `fa/wordy/if`                             | در صورتی که → اگر, sentence start only                                         | Mid-sentence "whereas"                            |
| Light      | `fa/wordy/for-example`                    | به عنوان / برای / به طور مثال → مثلاً, sentence start only                      | «این را به عنوان مثال استفاده کن» (as an example) |
| Normal     | `fa/polite/please`, `please-end`          | لطفاً, لطفا, لطفن, خواهشاً: removed anywhere                                     | Inside «quotes» and code                          |
| Normal     | `fa/polite/i-want-you-to`                 | از شما / ازت می‌خواهم (که), از شما خواهش می‌کنم (که)... → removed at the start | «می‌خواهم ...» alone: the user's own goal         |
| Normal     | `fa/polite/grateful-if`                   | ممنون / خوشحال می‌شوم اگر (بتوانید) → removed at the start                     |                                                   |
| Normal     | `fa/polite/no-trouble`                    | بی‌زحمت, اگر زحمتی نیست → removed at the start                                 | «یک روش بی‌زحمت» (effortless)                     |
| Normal     | `fa/polite/i-beg`                         | خواهش می‌کنم → removed at the start                                            |                                                   |
| Normal     | `fa/polite/thanks-at-the-end`             | ممنون, متشکرم, مرسی, با تشکر, پیشاپیش ممنون... at the very end                 | After a colon: «متن:\nممنون» is text to write     |
| Normal     | `fa/filler/worth-noting`                  | لازم به ذکر است که, شایان ذکر است که                                           |                                                   |
| Normal     | `fa/filler/note-that`                     | توجه داشته باشید که, دقت کنید که                                               |                                                   |
| Normal     | `fa/filler/as-mentioned`                  | همان‌طور که قبلاً گفتم،                                                         |                                                   |
| Normal     | `fa/filler/sentence-adverb`               | در واقع، راستش، اساساً،                                                         |                                                   |
| Aggressive | `fa/hedge/i-think-that`                   | فکر می‌کنم که → شاید (keeps the doubt)                                         |                                                   |
| Aggressive | `fa/hedge/in-my-opinion`                  | به نظر من، → removed                                                           | «به نظرم می‌رسد» (a verb)                         |

## Left out, and why

| Idea                                            | Why not now                                                                                                                                     |
| ----------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| Intensifiers (خیلی, واقعاً, کاملاً)               | «خیلی خوب نیست» (not very good) and «خیلی از کاربران» (many users) change meaning: negation sits on the verb at the end, so a rule can't see it |
| «میشه ...؟», «آیا می‌توانید ...؟» (can you...?) | The verb comes last, so a rule can't tell a request from a real question                                                                        |
| «با توجه به اینکه» → «چون»                      | Often a condition ("given that"), not a cause                                                                                                   |
| «در مورد», «در رابطه با» → «درباره»             | «در رابطه با» can mean "related to"; «در مورد» saves one letter                                                                                 |
| A greeting line («سلام»)                        | English rules keep "Hi" too. A request on the line after it is not at a sentence start, so «از شما می‌خواهم» stays there                        |
| Merging repeated rules («... نکن. ... نکن.»)    | The structure method is English-only; a Persian version is a separate task                                                                      |
| Store listing text                              | The description in [docs/store](../store/README.md) now says English and Persian; the owner pastes it into the dashboard at the next upload     |
