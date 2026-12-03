/**
 * What the command-line script (pz) does, as pure functions: no files, no process. The script in
 * pz.ts reads the files, calls these and prints the result. Tests call these directly.
 */
import {
  countTokens,
  frontMatterLength,
  hideMarkers,
  markerIndexes,
  protect,
  showMarkers,
  unmask,
  VISIBLE_MARKER,
  zip,
} from '../core';
import type { Compressor, Level, ProtectedSpan } from '../core';
import { join } from 'node:path';

/** Where backups go: outside any project, so they are never committed. */
export function backupDir(
  env: Record<string, string | undefined>,
  home: string,
  platform: string,
): string {
  if (env.PZ_BACKUP_DIR) return env.PZ_BACKUP_DIR;
  if (platform === 'win32' && env.LOCALAPPDATA) {
    return join(env.LOCALAPPDATA, 'prompt-zipper', 'backups');
  }
  return join(env.XDG_DATA_HOME || join(home, '.local', 'share'), 'prompt-zipper', 'backups');
}

/** A phrase that must survive, or a list of wordings where any one will do (as in bench/keep.json). */
export type Keep = string | string[];

/** Rule-file lines longer than this cost context and adherence (Claude Code docs, Memory). */
export const LINE_LIMIT = 200;

/**
 * Reads a keep list: one phrase per line; "a | b" means either wording will do. Blank lines and
 * lines that start with # are skipped.
 */
export function parseKeep(text: string): Keep[] {
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line !== '' && !line.startsWith('#'))
    .map((line) => {
      const options = line.split(' | ').map((s) => s.trim());
      return options.length > 1 ? options : line;
    });
}

/** Case is ignored, as in the benchmark. */
export function hasPhrase(text: string, phrase: Keep): boolean {
  const lower = text.toLowerCase();
  return [phrase].flat().some((p) => lower.includes(p.toLowerCase()));
}

const label = (phrase: Keep): string => [phrase].flat().join(' | ');

export function savedPct(before: number, after: number): number {
  return before ? Math.round(((before - after) / before) * 1000) / 10 : 0;
}

// ---------- zip ----------

export interface ZipReport {
  ok: boolean;
  /** The shorter text, or the original when ok is false. */
  output: string;
  tokensBefore: number;
  tokensAfter: number;
  savedPct: number;
  intact: boolean;
  keepMissing: string[];
  /** Keep phrases that were not in the input to begin with. */
  keepNotInInput: string[];
  changes: { source: string; before: string; after: string }[];
  reason?: string;
}

export async function zipText(
  input: string,
  method: Compressor,
  level: Level,
  keep: Keep[] = [],
): Promise<ZipReport> {
  const crlf = input.includes('\r\n');
  const text = crlf ? input.replace(/\r\n/g, '\n') : input;
  const r = await zip(text, method, { level });
  const keepNotInInput = keep.filter((k) => !hasPhrase(text, k)).map(label);
  const keepMissing = keep.filter((k) => hasPhrase(text, k) && !hasPhrase(r.output, k)).map(label);
  const ok = r.intact && keepMissing.length === 0;
  const output = ok ? r.output : text;
  return {
    ok,
    output: crlf ? output.replace(/\n/g, '\r\n') : output,
    tokensBefore: r.tokensBefore,
    tokensAfter: ok ? r.tokensAfter : r.tokensBefore,
    savedPct: ok ? savedPct(r.tokensBefore, r.tokensAfter) : 0,
    intact: r.intact,
    keepMissing,
    keepNotInInput,
    changes: ok ? r.changes.map(({ source, before, after }) => ({ source, before, after })) : [],
    ...(ok
      ? {}
      : {
          reason: r.intact
            ? `a keep phrase was lost: ${keepMissing.join('; ')}`
            : 'a protected part was damaged',
        }),
  };
}

// ---------- check ----------

/** Lines inside fenced code blocks don't count as headings or bullets. */
function linesOutsideCode(text: string): string[] {
  const out: string[] = [];
  let fence: string | undefined;
  for (const line of text.split(/\r?\n/)) {
    const open = /^[ \t]*(`{3,}|~{3,})/.exec(line)?.[1];
    if (fence) {
      if (open && open[0] === fence[0] && open.length >= fence.length) fence = undefined;
      continue;
    }
    if (open) {
      fence = open;
      continue;
    }
    out.push(line);
  }
  return out;
}

export function headings(text: string): string[] {
  return linesOutsideCode(text)
    .map((line) => /^[ \t]{0,3}#{1,6}[ \t]+(.*?)[ \t#]*$/.exec(line)?.[0].trim())
    .filter((h): h is string => h !== undefined);
}

export function bulletCount(text: string): number {
  return linesOutsideCode(text).filter((line) => /^[ \t]*(?:[-*+]|\d+[.)])[ \t]+\S/.test(line))
    .length;
}

/** Top-level keys of YAML front matter, each with its lines (key line and indented lines). */
export function frontMatterKeys(text: string): Map<string, string> {
  const length = frontMatterLength(text);
  const keys = new Map<string, string>();
  if (!length) return keys;
  const body = text.slice(0, length).replace(/\r\n/g, '\n').split('\n').slice(1, -1);
  let current: string | undefined;
  for (const line of body) {
    const key = /^([\w.-]+)[ \t]*:/.exec(line)?.[1];
    if (key) {
      current = key;
      keys.set(key, line);
    } else if (current) {
      keys.set(current, `${keys.get(current)}\n${line}`);
    }
  }
  return keys;
}

/** Front-matter keys whose text may change: the ones meant to be read by the model. */
const FREE_KEYS = new Set(['description', 'when_to_use']);

/** Every protected span's full text, counted. Front matter is compared key by key instead. */
function spanCounts(text: string): Map<string, { kind: string; count: number }> {
  const { spans } = protect(text.replace(/\r\n/g, '\n'));
  const counts = new Map<string, { kind: string; count: number }>();
  for (const span of spans) {
    if (span.kind === 'front-matter' || span.kind === 'private-use') continue;
    const full = unmask(span.text, spans);
    const entry = counts.get(full);
    if (entry) entry.count += 1;
    else counts.set(full, { kind: span.kind, count: 1 });
  }
  return counts;
}

export interface LostSpan {
  kind: string;
  text: string;
  /** How many of its copies are gone. */
  missing: number;
  /** True if another copy is still there, as when a repeated rule was removed. */
  stillPresent: boolean;
}

export interface CheckReport {
  ok: boolean;
  tokensBefore: number;
  tokensAfter: number;
  savedPct: number;
  lostSpans: LostSpan[];
  keepMissing: string[];
  headingsMissing: string[];
  headingOrderChanged: boolean;
  frontMatterChanged: string[];
  bullets: { before: number; after: number };
  warnings: string[];
}

/** Checks a rewrite (by a method, by Claude or by any tool) against the original. */
export function checkTexts(original: string, candidate: string, keep: Keep[] = []): CheckReport {
  const before = spanCounts(original);
  const after = spanCounts(candidate);
  const lostSpans: LostSpan[] = [];
  for (const [text, { kind, count }] of before) {
    const left = after.get(text)?.count ?? 0;
    if (left < count) lostSpans.push({ kind, text, missing: count - left, stillPresent: left > 0 });
  }

  const keepMissing = keep
    .filter((k) => hasPhrase(original, k) && !hasPhrase(candidate, k))
    .map(label);

  const hBefore = headings(original);
  const hAfter = headings(candidate);
  const headingsMissing = hBefore.filter((h) => !hAfter.includes(h));
  const kept = hAfter.filter((h) => hBefore.includes(h));
  const expected = hBefore.filter((h) => hAfter.includes(h));
  const headingOrderChanged = kept.join('\n') !== expected.join('\n');

  const fmBefore = frontMatterKeys(original);
  const fmAfter = frontMatterKeys(candidate);
  const frontMatterChanged = [...new Set([...fmBefore.keys(), ...fmAfter.keys()])].filter(
    (key) => !FREE_KEYS.has(key) && fmBefore.get(key) !== fmAfter.get(key),
  );
  const descriptionGone = [...FREE_KEYS].filter((k) => fmBefore.has(k) && !fmAfter.has(k));
  frontMatterChanged.push(...descriptionGone);

  const bullets = { before: bulletCount(original), after: bulletCount(candidate) };
  const warnings: string[] = [];
  if (bullets.after < bullets.before) {
    warnings.push(
      `${bullets.before - bullets.after} fewer list items: check that no rule was lost`,
    );
  }

  const tokensBefore = countTokens(original);
  const tokensAfter = countTokens(candidate);
  return {
    ok:
      lostSpans.length === 0 &&
      keepMissing.length === 0 &&
      headingsMissing.length === 0 &&
      !headingOrderChanged &&
      frontMatterChanged.length === 0,
    tokensBefore,
    tokensAfter,
    savedPct: savedPct(tokensBefore, tokensAfter),
    lostSpans,
    keepMissing,
    headingsMissing,
    headingOrderChanged,
    frontMatterChanged,
    bullets,
    warnings,
  };
}

// ---------- mask and unmask ----------

/** Saved next to a masked file, so unmask can put the protected parts back. */
export interface MaskData {
  version: 1;
  /** Markers that appear in the masked text itself (others are nested inside spans). */
  top: number[];
  spans: ProtectedSpan[];
}

/** Hides every protected part behind [[pz:N]], so a rewrite can't change it. */
export function maskText(input: string): { text: string; data: MaskData } {
  if (new RegExp(VISIBLE_MARKER.source).test(input)) {
    throw new Error('the text already contains [[pz:N]] markers');
  }
  const { masked, spans } = protect(input.replace(/\r\n/g, '\n'));
  return { text: showMarkers(masked), data: { version: 1, top: markerIndexes(masked), spans } };
}

export type UnmaskResult =
  { ok: true; text: string; dropped: number[] } | { ok: false; reason: string };

/**
 * Puts the protected parts back into an edited masked text. Fails if a marker was invented,
 * repeated or broken, or removed without being named in allowDrop (the parts the user agreed to
 * cut, such as a repeated rule).
 */
export function unmaskText(edited: string, data: MaskData, allowDrop: number[] = []): UnmaskResult {
  const text = edited.replace(/\r\n/g, '\n');
  const seen = new Map<number, number>();
  for (const m of text.matchAll(VISIBLE_MARKER)) {
    const i = Number(m[1]);
    seen.set(i, (seen.get(i) ?? 0) + 1);
  }
  const unknown = [...seen.keys()].filter((i) => !data.top.includes(i));
  if (unknown.length) return { ok: false, reason: `unknown markers: ${unknown.join(', ')}` };
  const repeated = [...seen].filter(([, n]) => n > 1).map(([i]) => i);
  if (repeated.length) return { ok: false, reason: `markers used twice: ${repeated.join(', ')}` };
  if (/\[\[\s*pz|pz:\d+\]\]/.test(text.replace(VISIBLE_MARKER, ''))) {
    return { ok: false, reason: 'a marker was damaged' };
  }
  const dropped = data.top.filter((i) => !seen.has(i));
  const notAllowed = dropped.filter((i) => !allowDrop.includes(i));
  if (notAllowed.length) {
    const list = notAllowed.map((i) => {
      const span = data.spans[i];
      return `[[pz:${i}]] ${JSON.stringify(span ? unmask(span.text, data.spans).slice(0, 60) : '')}`;
    });
    return { ok: false, reason: `protected parts removed: ${list.join('; ')}` };
  }
  return { ok: true, text: unmask(hideMarkers(text), data.spans), dropped };
}

// ---------- count ----------

export interface CountRow {
  file: string;
  why?: string;
  lines: number;
  tokens: number;
  overLimit: boolean;
}

export function countText(file: string, text: string, why?: string): CountRow {
  const lines = text === '' ? 0 : text.replace(/\r?\n$/, '').split(/\r?\n/).length;
  return {
    file,
    ...(why ? { why } : {}),
    lines,
    tokens: countTokens(text),
    overLimit: lines > LINE_LIMIT,
  };
}

// ---------- secrets ----------

const SECRET_NAME =
  /(?:^|[\\/])(?:\.env(?:\.[\w.-]+)?|[^\\/]+\.(?:pem|key|p12|pfx|keystore)|id_(?:rsa|dsa|ecdsa|ed25519)|credentials(?:\.\w+)?|secrets?(?:\.\w+)?|\.npmrc|\.pypirc|\.netrc)$/i;

const SECRET_TEXT: [what: string, regex: RegExp][] = [
  ['a private key', /-----BEGIN [A-Z ]*PRIVATE KEY-----/],
  ['an AWS access key', /\bAKIA[0-9A-Z]{16}\b/],
  ['a GitHub token', /\bgh[pousr]_[A-Za-z0-9]{36,}\b|\bgithub_pat_[A-Za-z0-9_]{40,}/],
  ['an API key', /\bsk-(?:ant-|proj-)?[A-Za-z0-9_-]{20,}/],
  ['a Slack token', /\bxox[abprs]-[A-Za-z0-9-]{10,}/],
  ['a Google API key', /\bAIza[0-9A-Za-z_-]{35}\b/],
  [
    'a key, token or password value',
    /\b(?:api[_-]?key|secret|token|passw(?:or)?d)\b["']?[ \t]*[:=][ \t]*["']?[A-Za-z0-9_\-/+=]{16,}/i,
  ],
];

/**
 * Why a file looks like it holds a secret, or undefined. The secret itself is never returned, so
 * it can't end up in a log or a chat.
 */
export function findSecret(file: string, text: string): string | undefined {
  if (SECRET_NAME.test(file)) return 'its name is one used for secrets';
  for (const [what, regex] of SECRET_TEXT) {
    const m = regex.exec(text);
    if (m) {
      const line = text.slice(0, m.index).split('\n').length;
      return `line ${line} looks like ${what}`;
    }
  }
  return undefined;
}
