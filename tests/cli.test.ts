import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  backupDir,
  checkTexts,
  countText,
  findSecret,
  maskText,
  parseKeep,
  unmaskText,
  zipText,
} from '../src/cli/commands';
import { importsOf, sessionFiles } from '../src/cli/session';
import { DEFAULT_METHOD } from '../src/methods';

const RULES = [
  '---',
  'name: demo',
  'description: Use this skill in order to demo things.',
  '---',
  '# Rules',
  '',
  '- Run `npm test` before you push.',
  '- Never edit dist/ or @docs/setup.md.',
  '- Keep functions under 40 lines.',
  '',
  '## Links',
  '',
  'See [the guide](docs/guide.md).',
].join('\n');

describe('parseKeep', () => {
  it('reads one phrase per line, alternatives and comments', () => {
    expect(parseKeep('# comment\nnpm test\n\nrun the tests | run tests\n')).toEqual([
      'npm test',
      ['run the tests', 'run tests'],
    ]);
  });
});

describe('zipText', () => {
  it('shortens and reports tokens', async () => {
    const r = await zipText(
      'Could you please explain in order to learn.',
      DEFAULT_METHOD,
      'normal',
    );
    expect(r.ok).toBe(true);
    expect(r.tokensAfter).toBeLessThan(r.tokensBefore);
    expect(r.changes.length).toBeGreaterThan(0);
  });

  it('returns the original when a keep phrase would be lost', async () => {
    const input = 'Could you please explain this in order to learn it.';
    const r = await zipText(input, DEFAULT_METHOD, 'normal', ['in order to']);
    expect(r).toMatchObject({ ok: false, output: input, keepMissing: ['in order to'] });
  });

  it('keeps Windows line endings', async () => {
    const r = await zipText(
      'Please be brief.\r\nIn order to help, be clear.\r\n',
      DEFAULT_METHOD,
      'normal',
    );
    expect(r.output).toContain('\r\n');
    expect(r.output.replace(/\r\n/g, '')).not.toContain('\n');
  });
});

describe('checkTexts', () => {
  it('passes a rewrite that keeps every protected part', () => {
    const shorter = RULES.replace('before you push', 'before pushing').replace(
      'Use this skill in order to demo things.',
      'Demo things.',
    );
    const r = checkTexts(RULES, shorter, ['npm test']);
    expect(r.ok).toBe(true);
    expect(r.savedPct).toBeGreaterThan(0);
  });

  it('reports a lost path, keep phrase and heading', () => {
    const broken = RULES.replace('dist/', 'the build folder').replace('## Links', '## See also');
    const r = checkTexts(RULES, broken, ['Never edit']);
    expect(r.ok).toBe(false);
    expect(r.lostSpans).toContainEqual({
      kind: 'path',
      text: 'dist/',
      missing: 1,
      stillPresent: false,
    });
    expect(r.headingsMissing).toEqual(['## Links']);
    expect(
      checkTexts(RULES, RULES.replace('Never edit', 'Avoid editing'), ['Never edit']).keepMissing,
    ).toEqual(['Never edit']);
  });

  it('notices a repeated rule that was removed', () => {
    const text = '- Never edit dist/.\n- Be brief.\n- Never edit dist/.';
    const r = checkTexts(text, '- Never edit dist/.\n- Be brief.');
    expect(r.lostSpans).toContainEqual(
      expect.objectContaining({ text: 'dist/', stillPresent: true }),
    );
    expect(r.warnings[0]).toMatch(/fewer list items/);
  });

  it('flags moved headings and changed front matter keys', () => {
    const swapped = '# B\ntext\n# A\ntext';
    expect(checkTexts('# A\ntext\n# B\ntext', swapped).headingOrderChanged).toBe(true);
    const renamed = RULES.replace('name: demo', 'name: demo2');
    expect(checkTexts(RULES, renamed).frontMatterChanged).toEqual(['name']);
  });

  it('ignores headings and bullets inside code blocks', () => {
    const text = '```md\n# Not a heading\n- not a bullet\n```\nDone.';
    expect(checkTexts(text, text).ok).toBe(true);
  });
});

describe('maskText and unmaskText', () => {
  it('round-trips through an edit that keeps the markers', () => {
    const { text, data } = maskText(RULES);
    expect(text).toContain('[[pz:');
    expect(text).not.toContain('dist/');
    const edited = text.replace('before you push', 'before pushing');
    const r = unmaskText(edited, data);
    expect(r).toEqual({
      ok: true,
      text: RULES.replace('before you push', 'before pushing'),
      dropped: [],
    });
  });

  it('fails on a removed marker unless it is allowed', () => {
    const { text, data } = maskText('Never edit dist/ now.');
    const edited = text.replace(/\[\[pz:\d+\]\]/, 'the folder');
    const failed = unmaskText(edited, data);
    expect(failed.ok).toBe(false);
    if (!failed.ok) expect(failed.reason).toContain('dist/');
    expect(unmaskText(edited, data, data.top)).toMatchObject({ ok: true, dropped: data.top });
  });

  it('fails on repeated, unknown or damaged markers', () => {
    const { text, data } = maskText('Never edit dist/ now.');
    const marker = /\[\[pz:\d+\]\]/.exec(text)?.[0] ?? '';
    expect(unmaskText(`${text} ${marker}`, data).ok).toBe(false);
    expect(unmaskText(`${text} [[pz:99]]`, data).ok).toBe(false);
    expect(unmaskText(text.replace(marker, marker.replace(']]', ']')), data).ok).toBe(false);
  });

  it('refuses text that already has markers', () => {
    expect(() => maskText('Keep [[pz:1]] as it is.')).toThrow();
  });
});

describe('countText', () => {
  it('counts lines and flags long files', () => {
    expect(countText('a.md', 'one\ntwo\n')).toMatchObject({ lines: 2, overLimit: false });
    expect(countText('b.md', 'x\n'.repeat(201)).overLimit).toBe(true);
  });
});

describe('findSecret', () => {
  it('refuses secret file names and secret-looking text', () => {
    expect(findSecret('/p/.env', 'A=1')).toBeDefined();
    expect(findSecret('/p/id_rsa', '')).toBeDefined();
    expect(findSecret('a.md', 'token = abcdefghijklmnopqrstuvwxyz')).toMatch(/line 1/);
    expect(findSecret('a.md', '-----BEGIN RSA PRIVATE KEY-----')).toBeDefined();
  });

  it('allows rule files that only talk about secrets', () => {
    expect(findSecret('CLAUDE.md', 'Never commit secrets, tokens or passwords.')).toBeUndefined();
    expect(findSecret('docs/secret-santa.md', 'Draw names.')).toBeUndefined();
  });
});

describe('backupDir', () => {
  it('is outside the project', () => {
    expect(backupDir({ PZ_BACKUP_DIR: '/b' }, '/home/u', 'linux')).toBe('/b');
    expect(backupDir({ LOCALAPPDATA: 'C:\\L' }, 'C:\\U', 'win32')).toBe(
      join('C:\\L', 'prompt-zipper', 'backups'),
    );
    expect(backupDir({}, '/home/u', 'linux')).toBe(
      join('/home/u', '.local', 'share', 'prompt-zipper', 'backups'),
    );
  });
});

describe('session files', () => {
  it('finds imports outside code only', () => {
    expect(
      importsOf('See @AGENTS.md and `@not/this.md`.\n```\n@nor/this.md\n```\n@docs/a.md'),
    ).toEqual(['AGENTS.md', 'docs/a.md']);
  });

  it('lists CLAUDE.md, its imports, AGENTS.md and skill descriptions', () => {
    const root = mkdtempSync(join(tmpdir(), 'pz-'));
    const home = join(root, 'home');
    const project = join(root, 'project');
    mkdirSync(join(home, '.claude', 'skills', 's1'), { recursive: true });
    mkdirSync(join(project, 'docs'), { recursive: true });
    writeFileSync(join(home, '.claude', 'CLAUDE.md'), 'Be brief.');
    writeFileSync(
      join(home, '.claude', 'skills', 's1', 'SKILL.md'),
      '---\nname: s1\ndescription: Does s1.\n---\nBody',
    );
    writeFileSync(join(project, 'CLAUDE.md'), 'Rules. @docs/more.md');
    writeFileSync(join(project, 'docs', 'more.md'), 'More rules.');
    writeFileSync(join(project, 'AGENTS.md'), 'Agents.');
    // Folders above the temp folder may hold real CLAUDE.md files: only look at this test's.
    const files = sessionFiles(project, home).filter((f) => f.file.startsWith(root));
    expect(files.map((f) => f.why)).toEqual([
      'your own CLAUDE.md, in every project',
      'CLAUDE.md',
      'imported by CLAUDE.md',
      'AGENTS.md, for agents that read it',
      'skill list entry (name and description only)',
    ]);
    expect(files.at(-1)?.text).toBe('name: s1\ndescription: Does s1.');
  });
});

describe('the built script', () => {
  const script = join(import.meta.dirname, '..', 'skills', 'prompt-zipper', 'scripts', 'pz.mjs');
  const pz = (args: string[], input?: string) =>
    spawnSync(process.execPath, [script, ...args], { input, encoding: 'utf8' });

  it('runs with plain Node.js', () => {
    expect(pz(['--help']).status).toBe(0);
    const r = pz(['zip', '-'], 'Could you please explain this in order to learn it.');
    expect(r.status).toBe(0);
    expect(r.stdout).toContain('to learn');
  });

  it('exits 2 on bad arguments and secrets', () => {
    expect(pz(['zip']).status).toBe(2);
    expect(pz(['count', '-'], 'api_key: abcdefghijklmnopqrstuvwx').status).toBe(2);
  });
});
