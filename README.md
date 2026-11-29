# PromptZip

A Chrome extension that shortens your prompts without losing their meaning, so they use fewer tokens.

> **Status:** Planning. See the full [plan](docs/PLAN.md).

## Why

Prompts and rule files often carry extra words that cost tokens without adding meaning. PromptZip removes them and keeps the content.

## How it works

1. Paste or select a prompt, or click **Zip** next to a chat box.
2. PromptZip shortens it and keeps code, URLs, numbers and quotes unchanged.
3. You see the token savings and what changed, and you choose whether to keep it.

Compression runs locally in your browser by default.

## Roadmap

| Phase | Who it's for | Highlights |
|---|---|---|
| **Alpha** | Developers | Core library, rule-based method, popup, benchmark set |
| **Beta** | Testers | In-page button on ChatGPT, Claude.ai and Gemini; diff view; compare and chain methods |
| **v0** | Everyone (Chrome Web Store) | Opt-in LLM rewrite, auto-select the best method, contributor guide |

Details: [docs/PLAN.md](docs/PLAN.md)

## Contributing

PromptZip is an open project and contributions are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md).

## Privacy

PromptZip does not collect personal data. We may use different methods to compress/minimize prompts in order to compare, select, or merge those methods.

## License

[MIT](LICENSE)
