/**
 * pz: Prompt Zipper on the command line. Built into one file with no dependencies
 * (skills/prompt-zipper/scripts/pz.mjs) by scripts/build-skill.mjs. Run `pz --help`.
 */
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, join, resolve } from 'node:path';
import { version } from '../../package.json';
import { LEVELS } from '../core';
import type { Level } from '../core';
import { DEFAULT_METHOD, getMethod, METHODS } from '../methods';
import {
  backupDir,
  checkTexts,
  countText,
  findSecret,
  LINE_LIMIT,
  maskText,
  parseKeep,
  unmaskText,
  zipText,
} from './commands';
import type { CheckReport, CountRow, Keep, MaskData } from './commands';
import { sessionFiles } from './session';

const HELP = `pz ${version}: Prompt Zipper on the command line. Shortens prompts and rule files
without losing their meaning. Runs offline; nothing is sent anywhere.

  pz zip <file|-> [--level light|normal|aggressive] [--method <id>] [--keep <file>] [--out <file>]
      Shortens the text with the safe rules and prints it (or writes --out).
  pz check <original> <new> [--keep <file>]
      Checks a rewrite: protected parts (code, paths, numbers, links...), keep phrases,
      headings and their order, front matter. Fewer list items is a warning.
  pz mask <file> --out <masked>
      Hides protected parts behind [[pz:N]] markers for a rewrite; writes <masked>.pz.json.
  pz unmask <masked> --out <file> [--allow-drop 3,7]
      Puts the protected parts back. Fails if a marker was changed, repeated or removed,
      unless its number is in --allow-drop (parts the user agreed to cut).
  pz apply <target> <new> [--keep <file>] [--force]
      Runs check, backs <target> up outside the project, then writes <new> into it.
      Without --force it stops if the check fails.
  pz count [files...] [--session [dir]]
      Tokens and lines per file. --session lists what Claude Code loads every session.

  --json      print the full result as JSON
  Keep file:  one phrase per line; "a | b" means either wording will do; # starts a comment.
  Methods:    ${METHODS.map((m) => m.id).join(', ')} (default ${DEFAULT_METHOD.id})

Exit codes: 0 done, 1 a check failed and nothing was written, 2 could not run (bad arguments,
unreadable file, or the file looks like it holds a secret).
Token counts are approximate (cl100k_base): compare the percentages.`;

class UsageError extends Error {}

interface Args {
  positional: string[];
  flags: Map<string, string | true>;
}

const VALUE_FLAGS = new Set(['level', 'method', 'keep', 'out', 'allow-drop']);
const BOOLEAN_FLAGS = new Set(['json', 'force', 'help', 'version']);

function parseArgs(argv: string[]): Args {
  const positional: string[] = [];
  const flags = new Map<string, string | true>();
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i] ?? '';
    if (arg === '-h') flags.set('help', true);
    else if (arg.startsWith('--')) {
      const [name = '', inline] = arg.slice(2).split(/=(.*)/s);
      if (VALUE_FLAGS.has(name)) {
        const value = inline ?? argv[++i];
        if (value === undefined) throw new UsageError(`--${name} needs a value`);
        flags.set(name, value);
      } else if (name === 'session') {
        const next = argv[i + 1];
        flags.set(name, inline ?? (next && !next.startsWith('--') ? (i++, next) : true));
      } else if (BOOLEAN_FLAGS.has(name)) flags.set(name, true);
      else throw new UsageError(`unknown option --${name}`);
    } else positional.push(arg);
  }
  return { positional, flags };
}

const str = (args: Args, name: string): string | undefined => {
  const v = args.flags.get(name);
  return typeof v === 'string' ? v : undefined;
};

/** Reads a file (or stdin for "-"), refusing anything that looks like a secret. */
function readText(path: string): string {
  let text: string;
  try {
    text = path === '-' ? readFileSync(0, 'utf8') : readFileSync(path, 'utf8');
  } catch {
    throw new UsageError(`can't read ${path}`);
  }
  const secret = findSecret(path === '-' ? '' : path, text);
  if (secret) throw new UsageError(`refused ${path}: ${secret}. Remove the secret first.`);
  return text;
}

function readKeep(args: Args): Keep[] {
  const file = str(args, 'keep');
  return file ? parseKeep(readText(file)) : [];
}

const out = (text: string): void =>
  void process.stdout.write(text.endsWith('\n') ? text : `${text}\n`);
const note = (text: string): void => void process.stderr.write(`${text}\n`);
const json = (value: unknown): void => out(JSON.stringify(value, null, 2));

function tokensLine(r: { tokensBefore: number; tokensAfter: number; savedPct: number }): string {
  return `${r.tokensBefore} -> ${r.tokensAfter} tokens (${r.savedPct}% saved, approx.)`;
}

function printCheck(r: CheckReport): void {
  out(`pz check: ${r.ok ? 'passed' : 'FAILED'}, ${tokensLine(r)}`);
  for (const s of r.lostSpans) {
    const copies = s.stillPresent ? `; another copy is still there` : '';
    out(`  lost ${s.kind}: ${JSON.stringify(s.text.slice(0, 80))} (${s.missing} gone${copies})`);
  }
  for (const k of r.keepMissing) out(`  keep phrase missing: ${JSON.stringify(k)}`);
  for (const h of r.headingsMissing) out(`  heading missing: ${JSON.stringify(h)}`);
  if (r.headingOrderChanged) out('  headings are in a different order');
  for (const k of r.frontMatterChanged) out(`  front matter changed: ${k}`);
  for (const w of r.warnings) out(`  warning: ${w}`);
}

function printCount(rows: CountRow[]): void {
  const total = rows.reduce((sum, r) => sum + r.tokens, 0);
  for (const r of rows) {
    const flag = r.overLimit ? `  over ${LINE_LIMIT} lines` : '';
    out(
      `${String(r.tokens).padStart(7)} tokens ${String(r.lines).padStart(5)} lines  ${r.file}${r.why ? `  (${r.why})` : ''}${flag}`,
    );
  }
  out(`${String(total).padStart(7)} tokens in all (approx.)`);
}

async function run(argv: string[]): Promise<number> {
  const args = parseArgs(argv);
  const [command, ...files] = args.positional;
  const asJson = args.flags.has('json');
  if (args.flags.has('version')) return (out(version), 0);
  if (!command || args.flags.has('help') || command === 'help') return (out(HELP), 0);

  switch (command) {
    case 'zip': {
      const [file] = files;
      if (!file || files.length > 1) throw new UsageError('usage: pz zip <file|-> [options]');
      const level = (str(args, 'level') ?? 'normal') as Level;
      if (!LEVELS.includes(level))
        throw new UsageError(`--level must be one of ${LEVELS.join(', ')}`);
      const methodId = str(args, 'method');
      const method = methodId ? getMethod(methodId) : DEFAULT_METHOD;
      if (!method) throw new UsageError(`unknown method ${methodId}`);
      const target = str(args, 'out');
      if (target && file !== '-' && resolve(target) === resolve(file)) {
        throw new UsageError('to change a file in place, use pz apply (it makes a backup first)');
      }
      const r = await zipText(readText(file), method, level, readKeep(args));
      if (target) writeFileSync(target, r.output);
      if (asJson) json(r);
      else {
        if (!target) out(r.output);
        note(
          `pz zip: ${r.ok ? `${tokensLine(r)}, ${r.changes.length} changes` : `no change: ${r.reason}`}`,
        );
        if (r.keepNotInInput.length) note(`  not in the input: ${r.keepNotInInput.join('; ')}`);
      }
      return r.ok ? 0 : 1;
    }

    case 'check': {
      const [original, candidate] = files;
      if (!original || !candidate || files.length > 2) {
        throw new UsageError('usage: pz check <original> <new> [--keep <file>]');
      }
      const r = checkTexts(readText(original), readText(candidate), readKeep(args));
      if (asJson) json(r);
      else printCheck(r);
      return r.ok ? 0 : 1;
    }

    case 'mask': {
      const [file] = files;
      const target = str(args, 'out');
      if (!file || !target || files.length > 1)
        throw new UsageError('usage: pz mask <file> --out <masked>');
      const { text, data } = maskText(readText(file));
      writeFileSync(target, text);
      writeFileSync(`${target}.pz.json`, JSON.stringify(data));
      const result = {
        ok: true,
        masked: target,
        data: `${target}.pz.json`,
        markers: data.top.length,
      };
      if (asJson) json(result);
      else
        out(
          `pz mask: ${data.top.length} protected parts hidden in ${target}; keep every [[pz:N]] as it is`,
        );
      return 0;
    }

    case 'unmask': {
      const [file] = files;
      const target = str(args, 'out');
      if (!file || !target || files.length > 1) {
        throw new UsageError('usage: pz unmask <masked> --out <file> [--allow-drop 3,7]');
      }
      let data: MaskData;
      try {
        data = JSON.parse(readFileSync(`${file}.pz.json`, 'utf8')) as MaskData;
      } catch {
        throw new UsageError(`can't read ${file}.pz.json (made by pz mask)`);
      }
      const allow = (str(args, 'allow-drop') ?? '')
        .split(',')
        .filter((s) => s.trim() !== '')
        .map(Number);
      if (allow.some((n) => !Number.isInteger(n)))
        throw new UsageError('--allow-drop takes numbers: 3,7');
      const r = unmaskText(readText(file), data, allow);
      if (r.ok) writeFileSync(target, r.text);
      if (asJson) json(r.ok ? { ok: true, out: target, dropped: r.dropped } : r);
      else
        out(
          r.ok
            ? `pz unmask: wrote ${target}${r.dropped.length ? `; cut as agreed: ${r.dropped.join(', ')}` : ''}`
            : `pz unmask: FAILED, ${r.reason}`,
        );
      return r.ok ? 0 : 1;
    }

    case 'apply': {
      const [target, candidate] = files;
      if (!target || !candidate || files.length > 2) {
        throw new UsageError('usage: pz apply <target> <new> [--keep <file>] [--force]');
      }
      const before = readText(target);
      const after = readText(candidate);
      const check = checkTexts(before, after, readKeep(args));
      if (!check.ok && !args.flags.has('force')) {
        if (asJson) json({ ok: false, applied: false, check });
        else {
          printCheck(check);
          out(
            'pz apply: nothing written. If the user agreed to these losses, run again with --force.',
          );
        }
        return 1;
      }
      const dir = backupDir(process.env, homedir(), process.platform);
      mkdirSync(dir, { recursive: true });
      const stamp = new Date().toISOString().replace(/[:.]/g, '-');
      const backup = join(dir, `${stamp}-${basename(target)}`);
      copyFileSync(target, backup);
      writeFileSync(target, after);
      if (asJson) json({ ok: true, applied: true, backup, target, check });
      else {
        printCheck(check);
        out(`pz apply: wrote ${target}; the original is in ${backup}`);
      }
      return 0;
    }

    case 'count': {
      const session = args.flags.get('session');
      const rows: CountRow[] = [];
      if (session) {
        const dir = session === true ? process.cwd() : session;
        for (const f of sessionFiles(dir, homedir())) {
          const secret = findSecret(f.file, f.text);
          if (secret)
            throw new UsageError(`refused ${f.file}: ${secret}. Remove the secret first.`);
          rows.push(countText(f.file, f.text, f.why));
        }
      }
      for (const file of files) rows.push(countText(file, readText(file)));
      if (!rows.length && !session)
        throw new UsageError('usage: pz count [files...] [--session [dir]]');
      if (asJson) json(rows);
      else printCount(rows);
      return 0;
    }

    default:
      throw new UsageError(`unknown command ${command}; run pz --help`);
  }
}

run(process.argv.slice(2)).then(
  (code) => (process.exitCode = code),
  (error: unknown) => {
    note(`pz: ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 2;
  },
);
