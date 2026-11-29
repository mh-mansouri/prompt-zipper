# Benchmark

Real-world style prompts used to measure every compression method.

Run it with:

```sh
npm run bench
```

For each prompt and each level, the script prints the token savings. It fails if any method damages protected text (code, URLs, quotes or numbers).

## Adding a prompt

1. Add a `.txt` file to `bench/prompts/`, named `NN-short-description.txt`.
2. Use a realistic prompt: a coding request, a system prompt, a rule file, a writing request and so on.
3. **Remove all personal data first**: names, emails, company names, keys and private URLs. Use `example.com` for links.

The alpha target is at least 30 prompts and a median saving of at least 15% at the Normal level.
