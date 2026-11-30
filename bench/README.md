# Benchmark

Real-world style prompts used to measure every compression method.

Run it with:

```sh
npm run bench
```

For each prompt and each level, the script prints the token savings. It fails if any method damages protected text (code, data, URLs, quotes or numbers), or loses a phrase listed for that prompt in `keep.json`.

## Adding a prompt

1. Add a `.txt` file to `bench/prompts/`, named `NN-short-description.txt`.
2. Use a realistic prompt: a coding request, a system prompt, a rule file, a writing request and so on.
3. **Remove all personal data first**: names, emails, company names, keys and private URLs. Use `example.com` for links.

4. List the phrases that must survive in `keep.json`: the task, limits, negations and facts. Copy them from the prompt. If a method may reword a phrase, use a list: the prompt's own wording first, then the accepted ones.

Write prompts the way people really write them. Do not add filler to raise the score.

The beta target is a median saving of at least 15% at the Normal level.
