# Casual English and spoken Persian

The owner's idea (6 December 2026): handle informal English and spoken Persian, and find the best way to shorten them.

## Result

| Item          | Result                                                                                                                |
| ------------- | --------------------------------------------------------------------------------------------------------------------- |
| Approach      | Remove chat extras; never convert spoken Persian to formal or back (see "Measured")                                   |
| New rules     | 13 English, 7 Persian, plus spoken forms added to 9 Persian rules                                                     |
| Tests         | Every new rule has an example; 25 new traps that must stay unchanged (`tests/rules.test.ts`)                          |
| Bench         | 4 new prompts (39 to 42): 10.0 to 25.3% shorter at Normal, 13.0 to 25.3% at Aggressive; every `keep.json` phrase kept |
| Token counter | `o200k_base` instead of `cl100k_base` (below)                                                                         |

## Measured

Token counts with the two OpenAI encodings, from a script run on 6 December 2026. `o200k_base` is the encoding OpenAI's `tiktoken` assigns to GPT-4o, GPT-4.1, GPT-5 and the o-series ([tiktoken/model.py](https://github.com/openai/tiktoken/blob/main/tiktoken/model.py)).

| Text                                                                                                          | cl100k_base before → after | o200k_base before → after |
| ------------------------------------------------------------------------------------------------------------- | -------------------------- | ------------------------- |
| Formal → spoken Persian, one sentence («می‌خواهم این متن را...» → «می‌خوام این متنو...»)                      | 67 → 60                    | 33 → 33                   |
| Spoken Persian filler («خب ببین، یعنی راستش من یه سؤال دارم.» → «من یک سؤال دارم.»)                           | 27 → 13                    | 13 → 6                    |
| English filler ("So basically, like, I kinda need you to just, you know, fix this bug lol" → "Fix this bug.") | 19 → 4                     | 19 → 4                    |
| Greeting ("Hey there!! Hope you are doing well :) ") removed                                                  | 10 → 0                     | 10 → 0                    |
| "Why does this fail???!!!" → "Why does this fail?"                                                            | 6 → 5                      | 6 → 5                     |
| One emoji (🙏, 🔥)                                                                                            | 3                          | 1                         |
| "pls" → "please", "can u check ur code" → "can you check your code"                                           | 1 → 1, 5 → 5               | 1 → 1, 5 → 5              |
| The same request in English                                                                                   | 21                         | 21                        |

So:

- Turning formal Persian into spoken Persian saves nothing with the newer encoding, and changes the register. Turning spoken into formal costs tokens. Published work also treats spoken-to-standard Persian as translation, because rules cover only a small part of it ([Rasooli et al. 2020](https://arxiv.org/abs/2012.05879); [AbjadNLP 2025](https://aclanthology.org/2025.abjadnlp-1.6.pdf)). Prompt Zipper leaves the register alone.
- Chat extras are where casual text gets shorter: greetings, filler, laughter, smileys, repeated punctuation.
- Short forms such as "pls", "u", "ur" already cost no more than the long ones. Only "pls" goes, because it is polite filler.
- The same text can cost very different numbers of tokens in different languages, up to 15 times ([Petrov et al., NeurIPS 2023](https://proceedings.neurips.cc/paper_files/paper/2023/hash/74bb24dca8334adce292883b4b651eda-Abstract.html)). Here Persian took 1.6 times the English tokens with `o200k_base` and 3.2 times with `cl100k_base`.

Removing polite words does not make a prompt rude: extra politeness does not reliably improve answers ([Yin et al. 2024](https://arxiv.org/abs/2402.14531)). One newer study found rude prompts slightly more accurate on GPT-4o ([Dobariya and Kumar 2025](https://arxiv.org/abs/2510.04950)); results across studies are mixed.

## The token counter

Claude's tokenizer is not public, so every count is an estimate. `cl100k_base` counted Persian about twice as high as `o200k_base` (bench prompt 36: 282 against 142 tokens), so Persian savings looked larger than they are with current models. The counter now uses `o200k_base`. The extension and the skill grow from about 1.2 MB to 2.4 MB.

## The rules

| Level                     | Rule                                                      | Before → after                                                                                                                                           | Kept on purpose                                                                            |
| ------------------------- | --------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| Light (all levels, first) | `fa/tidy/tatweel`                                         | خلاصـــه → خلاصه                                                                                                                                         |                                                                                            |
| Light                     | `fa/wordy/because-short`                                  | چون که → چون                                                                                                                                             | «چون» alone ("like")                                                                       |
| Normal                    | `polite/greeting`, `fa/polite/greeting`                   | "Hi there!!", "Hey Claude,", «سلام وقت بخیر!», «درود،» at the very start                                                                                 | "Hello world in Rust", "Hello, world!", «سلام را ترجمه کن», a greeting later in the prompt |
| Normal                    | `polite/hope-you-are-well`, `fa/polite/hope-you-are-well` | "Hope you're doing well :)", «امیدوارم حالتون خوب باشه.» right after it                                                                                  | "Hope you are well enough to travel"                                                       |
| Normal                    | `polite/pls`, `polite/pls-end`                            | pls, plz                                                                                                                                                 | "PLS regression", "playlist.pls"                                                           |
| Normal                    | `polite/thanks-at-the-end` (wider)                        | thx, ty, "Thanks a lot! 🙏", on its own line                                                                                                             | After a colon                                                                              |
| Normal                    | `fa/polite/thanks-at-the-end` (wider)                     | مچکرم, دمت گرم, قربونت, «مرسی ازت», with a smiley                                                                                                        |                                                                                            |
| Normal                    | `filler/i-have-a-question`, `fa/filler/i-have-a-question` | "Quick question:", «یه سؤال داشتم:»                                                                                                                      | «یه سؤال دارم که جوابش را نمی‌دانم»                                                        |
| Normal                    | `filler/so`                                               | "So basically,", "OK so"                                                                                                                                 | "So that it works, ...", "So far"                                                          |
| Normal                    | `filler/sentence-adverb` (wider)                          | "Well,", "Anyway,", "You know,", "I mean," at the start                                                                                                  | "Like, comment and share"                                                                  |
| Normal                    | `filler/you-know-mid`, `filler/i-mean-mid`                | "it is, like, slow" → "it is slow"; "library, I mean, pandas" → "library, pandas"                                                                        | "Avoid words such as basically, honestly, literally"                                       |
| Normal                    | `filler/lol`, `filler/emoticon`                           | "lol", "haha", ":)" at the end of a sentence                                                                                                             | "End the tweet with lol", "Explain what lol means", "Reply with :)"                        |
| Normal                    | `noise/repeated-punctuation`                              | ???!!! → ?, ؟؟ → ؟                                                                                                                                       | "a(?!b)", "sudo !!"                                                                        |
| Normal                    | `fa/filler/well`, `fa/filler/look`                        | «خب،», «خوب،», «ببین،»                                                                                                                                   | «خوب بنویس», «ببین چه خطایی می‌دهد»                                                        |
| Normal                    | Spoken forms in 7 Persian rules                           | «ازتون خواهش دارم», «ممنونت میشم اگه», «اگه زحمتت نیست», «لازم به ذکره که», «حواست باشه که», «یادت باشه که», «همون‌طور که بالا گفتم،», «راستش رو بخوای،» |                                                                                            |
| Aggressive                | `noise/stretched-word`                                    | slowwww → slow, خیلیییی → خیلی; e and o keep two (seeee → see, tooo → too)                                                                               | "xxx", "www", "#ffffff", "0xfff"                                                           |
| Aggressive                | `noise/emoji`                                             | Faces, hands, hearts, 🔥 🎉 ✨ 💯 at the end of a line                                                                                                   | ✅ ❌ ⚠️ 👍 and arrows; "Finish each title with 🔥"                                        |
| Aggressive                | `fa/hedge/i-think-that` (wider)                           | «فکر کنم», «فک کنم» → شاید                                                                                                                               |                                                                                            |

## Left out, and why

| Idea                                               | Why not now                                                                             |
| -------------------------------------------------- | --------------------------------------------------------------------------------------- |
| Formal ↔ spoken Persian (می‌خواهم ↔ می‌خوام)       | Saves no tokens with `o200k_base` (measured above) and changes the register             |
| "kinda", "sort of", "just"                         | They change degree ("kinda slow" is not "slow")                                         |
| «یعنی،», «حالا،» at the start                      | «یعنی» can start an explanation, «حالا» can mean "now"                                  |
| "Like," at the start                               | "Like, comment and share" is a list of verbs                                            |
| Thanks before a code block ("thx!!" then the code) | The rule only looks at the very end; a later version could skip a final protected block |
| Emoji at the start of a line                       | Checklists use them as status (✅ done, ❌ failed)                                      |
| Expanding "u", "ur"                                | Costs the same or more                                                                  |
