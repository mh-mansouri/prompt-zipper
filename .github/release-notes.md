## New in this release

- **Casual English:** removes chat extras such as greetings ("Hey there!!"), "Hope you're doing well", "pls", "Quick question:", "So basically,", "lol", smileys at the end of a sentence and repeated "???!!!". Requests that need them ("End the tweet with lol", "Reply with :)") and code such as `a(?!b)` are kept.
- **Spoken Persian:** the Persian rules now also catch spoken forms (یه سؤال داشتم، مرسی ازت، خب، ببین). Prompt Zipper never turns spoken Persian into formal Persian or back.
- **Token counts** now use the `o200k_base` encoding of current OpenAI models, so Persian savings are no longer counted about twice as high.

## Install

1. Download **prompt-zipper-VERSION.zip** below and unzip it into a folder you will keep. Chrome loads the extension from that folder.
2. Open `chrome://extensions` and turn on **Developer mode**.
3. Click **Load unpacked** and select the unzipped folder.

To update later, unzip the new version into the same folder, then click the reload arrow on the Prompt Zipper card.

## What you can do

- **Popup:** paste a prompt and click **Zip**. Compare the methods, click any change to undo it, and copy the result.
- **Zip button** on Claude, ChatGPT, Gemini and Grok, above the message box (or press Alt+Z). Press Enter or click **Use this** to apply the result, and **Undo** to go back. It never sends your message.
- **Right-click** selected text on any page and pick **Zip selected text**.
- **Settings:** the strength, the method and the sites with a Zip button.

The rules are written for English and Persian (Farsi) prompts, formal or casual. Read the result before you send it.

## Report a problem

[Open an issue](https://github.com/mh-mansouri/prompt-zipper/issues/new/choose) and pick a form. **Meaning lost** reports matter most. Issues are public, so remove anything private first.

Everything runs locally in your browser. Prompt Zipper does not collect personal data.
