import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const read = (path: string) =>
  JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8')) as Record<string, string>;
const pkg = read('../package.json');
const manifest = read('../src/extension/public/manifest.json');

describe('version', () => {
  it('is the same in package.json and the manifest', () => {
    expect(manifest.version_name).toBe(pkg.version);
    // Chrome takes only numbers in "version": the part before "-beta.1".
    expect(manifest.version).toBe(pkg.version!.split('-')[0]);
  });
});
