import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const read = (path: string) =>
  JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8')) as Record<string, string>;
const pkg = read('../package.json');
const manifest = read('../src/extension/public/manifest.json');
const plugin = read('../.claude-plugin/plugin.json');

/**
 * Chrome takes only numbers in "version", and the Chrome Web Store takes only a higher one with
 * every upload. So a beta's number becomes a fourth number: 0.1.0-beta.2 is 0.1.0.2.
 */
function chromeVersion(version: string): string {
  const [numbers, pre] = version.split('-');
  if (pre === undefined) return numbers!;
  const beta = /^beta\.(\d+)$/.exec(pre);
  if (!beta) throw new Error(`Name pre-releases "-beta.N", not "-${pre}".`);
  return `${numbers}.${beta[1]}`;
}

describe('version', () => {
  it('is the same in package.json and the manifest', () => {
    expect(manifest.version_name).toBe(pkg.version);
    expect(manifest.version).toBe(chromeVersion(pkg.version!));
  });

  it('is the same in package.json and the Claude plugin', () => {
    expect(plugin.version).toBe(pkg.version);
  });

  it('goes up from beta to beta', () => {
    expect(chromeVersion('0.1.0-beta.2')).toBe('0.1.0.2');
    expect(chromeVersion('0.1.1')).toBe('0.1.1');
    expect(() => chromeVersion('0.1.0-rc1')).toThrow();
  });
});
