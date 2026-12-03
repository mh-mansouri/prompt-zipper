/**
 * Finds the text Claude Code loads at the start of every session in a project: the CLAUDE.md
 * files of the project, its parent folders and the user, the files they import with @path, and
 * the name and description of each skill. AGENTS.md is listed too, for agents that read it.
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { basename, dirname, isAbsolute, join, resolve } from 'node:path';
import { frontMatterKeys } from './commands';

export interface SessionFile {
  file: string;
  why: string;
  text: string;
}

/** Imports nest at most this deep (Claude Code docs, Memory). */
const MAX_IMPORT_DEPTH = 4;

const IMPORT = /(?<![\w@./\\-])@([\w~./\\-]*[./\\][\w~./\\-]*[\w/])/g;

/** Imports inside code are not expanded, so code is removed before looking. */
export function importsOf(text: string): string[] {
  const noCode = text
    .replace(/^[ \t]*(`{3,}|~{3,})[\s\S]*?^[ \t]*\1[`~]*[ \t]*$/gm, '')
    .replace(/`[^`\n]*`/g, '');
  return [...noCode.matchAll(IMPORT)].map((m) => m[1] ?? '');
}

const isFile = (path: string): boolean => existsSync(path) && statSync(path).isFile();

export function sessionFiles(dir: string, home: string): SessionFile[] {
  const out: SessionFile[] = [];
  const seen = new Set<string>();

  const add = (path: string, why: string, depth = 0): void => {
    const full = resolve(path);
    if (seen.has(full.toLowerCase()) || !isFile(full)) return;
    seen.add(full.toLowerCase());
    const text = readFileSync(full, 'utf8');
    out.push({ file: full, why, text });
    if (depth >= MAX_IMPORT_DEPTH) return;
    for (const target of importsOf(text)) {
      const where = target.startsWith('~')
        ? join(home, target.slice(1))
        : isAbsolute(target)
          ? target
          : resolve(dirname(full), target);
      add(where, `imported by ${basename(full)}`, depth + 1);
    }
  };

  add(join(home, '.claude', 'CLAUDE.md'), 'your own CLAUDE.md, in every project');
  const folders: string[] = [];
  for (let d = resolve(dir); ; d = dirname(d)) {
    folders.unshift(d);
    if (dirname(d) === d) break;
  }
  for (const folder of folders) {
    add(join(folder, 'CLAUDE.md'), 'CLAUDE.md');
    add(join(folder, '.claude', 'CLAUDE.md'), 'CLAUDE.md');
    add(join(folder, 'CLAUDE.local.md'), 'CLAUDE.local.md');
  }
  add(join(dir, 'AGENTS.md'), 'AGENTS.md, for agents that read it');

  for (const skills of [join(dir, '.claude', 'skills'), join(home, '.claude', 'skills')]) {
    if (!existsSync(skills)) continue;
    for (const name of readdirSync(skills)) {
      const file = join(skills, name, 'SKILL.md');
      if (!isFile(file) || seen.has(file.toLowerCase())) continue;
      seen.add(file.toLowerCase());
      const keys = frontMatterKeys(readFileSync(file, 'utf8'));
      const text = ['name', 'description', 'when_to_use']
        .map((k) => keys.get(k))
        .filter(Boolean)
        .join('\n');
      out.push({ file, why: 'skill list entry (name and description only)', text });
    }
  }
  return out;
}
