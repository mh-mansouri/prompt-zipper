import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const skill = readFileSync(new URL('../skills/prompt-zipper/SKILL.md', import.meta.url), 'utf8');
const frontmatter = skill.split(/^---$/m)[1] ?? '';

describe('SKILL.md frontmatter', () => {
  it('has no unquoted value that strict YAML rejects', () => {
    // "key: value" lines at the top level. In an unquoted value, ": " or " #" breaks YAML
    // ("mapping values are not allowed here"), and installers then refuse the skill.
    const lines = frontmatter.split(/\r?\n/).filter((line) => /^[a-z-]+: \S/.test(line));
    expect(lines.length).toBeGreaterThan(0);
    for (const line of lines) {
      const value = line.slice(line.indexOf(': ') + 2);
      if (/^["']/.test(value)) continue;
      expect(value, line).not.toMatch(/: | #/);
    }
  });

  it('keeps the description within the 1024-character limit', () => {
    const line = frontmatter.split(/\r?\n/).find((l) => l.startsWith('description: '));
    expect(line).toBeDefined();
    const value = line!.slice('description: '.length).replace(/^"(.*)"$/, '$1');
    expect(value.length).toBeLessThanOrEqual(1024);
  });
});
