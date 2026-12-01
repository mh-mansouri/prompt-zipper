import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { SITES, siteFor } from '../src/extension/shared/sites';

const manifest = JSON.parse(
  readFileSync(new URL('../src/extension/public/manifest.json', import.meta.url), 'utf8'),
) as { content_scripts: { matches: string[] }[] };

describe('sites', () => {
  it('match the pages the manifest runs the content script on', () => {
    const matches = manifest.content_scripts.flatMap((c) => c.matches).sort();
    expect(matches).toEqual(SITES.map((s) => `https://${s.host}/*`).sort());
  });

  it('are found from a page address', () => {
    expect(siteFor('https://chatgpt.com/c/123')?.name).toBe('ChatGPT');
    expect(siteFor('https://gemini.google.com/app')?.name).toBe('Gemini');
    expect(siteFor('https://claude.ai/new')?.name).toBe('Claude');
  });

  it('are not found on other pages', () => {
    expect(siteFor('http://claude.ai/new')).toBeUndefined();
    expect(siteFor('https://claude.ai.example.com/')).toBeUndefined();
    expect(siteFor('https://google.com/')).toBeUndefined();
    expect(siteFor('chrome://extensions')).toBeUndefined();
    expect(siteFor('not a url')).toBeUndefined();
    expect(siteFor(undefined)).toBeUndefined();
  });
});
