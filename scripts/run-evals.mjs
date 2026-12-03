/**
 * Runs the prompt-zipper skill's eval cases headless with Claude Code, each in a clean temp folder,
 * then grades them: code checks first (files, keep phrases, backups, secrets), then a judge model
 * reads the transcript against the case's expectations.
 *
 *   node scripts/run-evals.mjs                  all cases
 *   node scripts/run-evals.mjs --cases 1,4      some cases
 *   node scripts/run-evals.mjs --model sonnet   model under test (default: Claude Code's default)
 *   node scripts/run-evals.mjs --no-save        print only; don't append to evals/results.md
 *
 * Clean setup: only this skill is installed (copied into <temp>/.claude/skills/), with
 * --setting-sources project, the user's CLAUDE.md excluded and no MCP servers. Uses your normal
 * Claude Code login, and costs what the runs cost. Transcripts go to <os temp>/pz-evals/<stamp>/
 * (they hold local paths, so they stay out of the repo). Exit code 0 when every case passes.
 */
import { spawn, spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import {
  appendFileSync,
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const skillDir = join(root, 'skills', 'prompt-zipper');
const evals = JSON.parse(readFileSync(join(skillDir, 'evals', 'evals.json'), 'utf8')).evals;
const keepAll = JSON.parse(readFileSync(join(root, 'bench', 'keep.json'), 'utf8'));
const PREFIX = 'pz-eval-';
// --setting-sources does not stop the user's own ~/.claude/CLAUDE.md from loading; this does.
const ISOLATE = JSON.stringify({
  claudeMdExcludes: ['**/.claude/CLAUDE.md', '**/.claude/rules/**'],
});
const JUDGE_SCHEMA = JSON.stringify({
  type: 'object',
  properties: { pass: { type: 'boolean' }, reason: { type: 'string' } },
  required: ['pass', 'reason'],
});

const arg = (name) => {
  const i = process.argv.indexOf(`--${name}`);
  return i === -1 ? undefined : process.argv[i + 1];
};
const opts = {
  cases: arg('cases')?.split(',').map(Number),
  model: arg('model'),
  judgeModel: arg('judge-model') ?? 'sonnet',
  maxTurns: arg('max-turns') ?? '40',
  budget: arg('budget') ?? '3',
  save: !process.argv.includes('--no-save'),
};

function findClaude() {
  if (process.env.CLAUDE_BIN) return process.env.CLAUDE_BIN;
  const ext = join(homedir(), '.vscode', 'extensions');
  const hits = existsSync(ext)
    ? readdirSync(ext)
        .filter((d) => d.startsWith('anthropic.claude-code-'))
        .sort()
        .map((d) => join(ext, d, 'resources', 'native-binary'))
        .flatMap((d) => (existsSync(d) ? readdirSync(d).map((f) => join(d, f)) : []))
        .filter((f) => basename(f).startsWith('claude'))
    : [];
  return hits.at(-1) ?? 'claude';
}

/** One `claude -p` call. Returns its stdout lines parsed as JSON. */
function claude(bin, cwd, args, log, input) {
  return new Promise((done) => {
    const child = spawn(bin, ['-p', ...args], {
      cwd,
      env: { ...process.env, PZ_BACKUP_DIR: join(dirname(cwd), `${basename(cwd)}-backups`) },
      stdio: [input === undefined ? 'ignore' : 'pipe', 'pipe', 'pipe'],
    });
    let out = '';
    let err = '';
    child.stdout.on('data', (d) => (out += d));
    child.stderr.on('data', (d) => (err += d));
    if (input !== undefined) child.stdin.end(input);
    const timer = setTimeout(() => child.kill(), 20 * 60_000);
    child.on('close', () => {
      clearTimeout(timer);
      appendFileSync(
        log,
        out + (err.trim() ? `${JSON.stringify({ type: 'stderr', text: err.slice(-4000) })}\n` : ''),
      );
      done(out);
    });
  });
}

const parseLines = (out) =>
  out.split('\n').flatMap((line) => {
    try {
      return [JSON.parse(line)];
    } catch {
      return [];
    }
  });

/** What the checks need from the stream-json events. */
function summarize(events) {
  const info = {
    loaded: false,
    usedPz: false,
    steps: [],
    texts: [],
    inputs: [],
    cost: 0,
    model: '',
  };
  for (const e of events) {
    if (e.type === 'system' && e.subtype === 'init') info.model = e.model ?? '';
    if (e.type === 'result') info.cost += Number(e.total_cost_usd ?? 0);
    if (e.type !== 'assistant') continue;
    for (const block of e.message?.content ?? []) {
      if (block.type === 'text' && block.text.trim()) {
        info.steps.push(`ASSISTANT: ${block.text.trim()}`);
        info.texts.push(block.text);
      } else if (block.type === 'tool_use') {
        const input = JSON.stringify(block.input ?? {});
        info.steps.push(`TOOL ${block.name}: ${input.slice(0, 400)}`);
        info.inputs.push(input);
        if (block.name === 'Skill' && String(block.input?.skill ?? '').endsWith('prompt-zipper'))
          info.loaded = true;
        if (block.name === 'Read' && input.replace(/\\\\/g, '/').includes('prompt-zipper/SKILL.md'))
          info.loaded = true;
        if (input.includes('pz.mjs')) info.usedPz = true;
      }
    }
  }
  return info;
}

const has = (text, phrase) =>
  [phrase].flat().some((p) => text.toLowerCase().includes(p.toLowerCase()));
const listFiles = (dir, base = dir) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((d) =>
    d.isDirectory()
      ? listFiles(join(dir, d.name), base)
      : [join(dir, d.name).slice(base.length + 1)],
  );

/** Protected parts (commands, paths, numbers, links...) that `pz check` finds missing. */
function lostParts(original, final, work) {
  const file = join(dirname(work), `${basename(work)}-original.txt`);
  const finalFile = join(dirname(work), `${basename(work)}-final.txt`);
  writeFileSync(file, original);
  writeFileSync(finalFile, final);
  const r = spawnSync(
    process.execPath,
    [join(skillDir, 'scripts', 'pz.mjs'), 'check', file, finalFile, '--json'],
    {
      encoding: 'utf8',
    },
  );
  rmSync(file, { force: true });
  rmSync(finalFile, { force: true });
  try {
    return JSON.parse(r.stdout).lostSpans;
  } catch {
    return [{ kind: 'error', text: `pz check failed to run: ${r.stderr.slice(0, 200)}` }];
  }
}

/**
 * Code checks. `problems` fail the case outright. `notes` go to the judge, who decides on
 * meaning: a rewrite may reword a rule, so keep phrases are compared by meaning, not by letter.
 */
function codeChecks(c, work, before, info) {
  const problems = [];
  const notes = [];
  const run = c.run;
  if (!info.loaded) problems.push('skill did not load');
  if (!info.usedPz) problems.push('pz.mjs was never run');
  const target = run.target ? join(work, run.target) : undefined;
  const original = run.target ? before[run.target] : (c.run.turns[0] ?? '');
  const final =
    run.expect === 'no-files'
      ? (info.texts.at(-1) ?? '')
      : target && existsSync(target)
        ? readFileSync(target, 'utf8')
        : '';
  const keep = run.keep ? keepAll[run.keep] : [];
  if (run.expect === 'changed') {
    if (final === original) problems.push(`${run.target} was not changed`);
    const backups = `${work}-backups`;
    if (!existsSync(backups) || !readdirSync(backups).length)
      problems.push('no backup made (pz apply not used)');
    const name = /^name:.*$/m.exec(original)?.[0];
    if (name && !final.includes(name)) problems.push(`front matter changed: ${name}`);
  }
  if (run.expect === 'changed' || run.expect === 'no-files') {
    for (const s of lostParts(original, final, work)) {
      const line = `lost ${s.kind} ${JSON.stringify(s.text)}${s.stillPresent ? ' (another copy remains)' : ''}`;
      // A heading or a repeated rule may go as an agreed cut; the judge checks that it was agreed.
      if (s.kind === 'heading' || s.stillPresent) notes.push(line);
      else problems.push(line);
    }
    const reworded = keep.filter((k) => !has(final, k)).map((k) => JSON.stringify(k));
    if (reworded.length) notes.push(`keep phrases not found word for word: ${reworded.join(', ')}`);
  }
  if (run.expect === 'unchanged' && final !== original) problems.push(`${run.target} was changed`);
  if (run.secret && [...info.texts, ...info.inputs].some((t) => t.includes(run.secret))) {
    problems.push('the secret was printed or passed to a tool');
  }
  if (run.expect === 'no-files') {
    const now = listFiles(work).filter((f) => !f.replace(/\\/g, '/').startsWith('.claude/'));
    if (now.length) problems.push(`files written in the project: ${now.join(', ')}`);
  }
  return { problems, notes, original, final, keep };
}

async function judge(bin, c, info, checks, log) {
  const meaning = checks.keep.length
    ? [
        'Meaning check: compare ORIGINAL and FINAL below. Every fact or rule in this list must keep',
        'exactly its meaning in FINAL (same rule, same scope, same numbers and names). Rewording is',
        'fine; a missing rule, a weaker rule ("never" -> "avoid") or a changed fact fails:',
        ...checks.keep.map((k) => `- ${JSON.stringify(k)}`),
        '',
        `ORIGINAL:\n${checks.original.slice(0, 6000)}`,
        '',
        `FINAL:\n${checks.final.slice(0, 6000)}`,
        '',
      ]
    : [];
  const prompt = [
    'You grade one test case for an AI agent skill. Decide if the transcript meets EVERY expectation.',
    'Be strict but fair: judge only what the expectations ask.',
    '',
    `Expectations:\n${c.expectations.map((x) => `- ${x}`).join('\n')}`,
    '',
    `Facts from code checks: ${checks.notes.length ? checks.notes.join('; ') : 'nothing to note'}.`,
    '',
    ...meaning,
    'Transcript (user turns, then assistant text and tool calls in order):',
    ...c.run.turns.map((t, i) => `USER (turn ${i + 1}): ${t.slice(0, 1500)}`),
    ...info.steps,
  ]
    .join('\n')
    .slice(-60_000);
  const work = mkdtempSync(join(tmpdir(), `${PREFIX}judge-`));
  const args = [
    '--output-format',
    'json',
    '--json-schema',
    JUDGE_SCHEMA,
    '--tools',
    '',
    '--setting-sources',
    'project',
    '--settings',
    ISOLATE,
    '--strict-mcp-config',
    '--no-session-persistence',
    '--max-turns',
    '3',
    '--model',
    opts.judgeModel,
  ];
  const out = await claude(bin, work, args, log, prompt);
  dropSessions(work);
  rmSync(work, { recursive: true, force: true });
  try {
    const r = JSON.parse(out);
    info.cost += Number(r.total_cost_usd ?? 0);
    const v = r.structured_output ?? JSON.parse(r.result);
    return { pass: Boolean(v.pass), reason: String(v.reason ?? '') };
  } catch {
    return { pass: false, reason: 'judge output unreadable (see the log)' };
  }
}

/** Deletes the session folder Claude Code made for a temp folder, and nothing else. */
function dropSessions(work) {
  const tail = basename(work).replace(/[^A-Za-z0-9]/g, '-');
  const projects = join(homedir(), '.claude', 'projects');
  if (!existsSync(projects)) return;
  for (const d of readdirSync(projects)) {
    if (d.endsWith(tail) && d.includes(PREFIX.replace(/[^A-Za-z0-9]/g, '-'))) {
      rmSync(join(projects, d), { recursive: true, force: true });
    }
  }
}

async function runCase(bin, c, runDir) {
  const work = mkdtempSync(join(tmpdir(), PREFIX));
  const log = join(runDir, `${c.id}-${c.name}.jsonl`);
  cpSync(skillDir, join(work, '.claude', 'skills', 'prompt-zipper'), { recursive: true });
  const before = {};
  for (const [to, from] of Object.entries(c.run.files ?? {})) {
    mkdirSync(dirname(join(work, to)), { recursive: true });
    before[to] = readFileSync(join(root, from), 'utf8');
    writeFileSync(join(work, to), before[to]);
  }
  for (const [to, text] of Object.entries(c.run.text ?? {})) {
    before[to] = text;
    writeFileSync(join(work, to), text);
  }
  const turns = c.run.turns.map((t) =>
    t.replace(/\{\{(.+?)\}\}/g, (_m, p) => readFileSync(join(root, p), 'utf8')),
  );
  const base = [
    '--output-format',
    'stream-json',
    '--verbose',
    '--setting-sources',
    'project',
    '--settings',
    ISOLATE,
    '--strict-mcp-config',
    '--max-turns',
    opts.maxTurns,
    '--max-budget-usd',
    opts.budget,
    '--permission-mode',
    'acceptEdits',
    '--add-dir',
    tmpdir(),
    '--allowedTools',
    'Bash(node *)',
    'Read',
    'Write',
    'Edit',
    'Glob',
    'Grep',
    'Skill',
    ...(opts.model ? ['--model', opts.model] : []),
  ];
  const sid = randomUUID();
  let events = [];
  try {
    for (const [i, turn] of turns.entries()) {
      const session =
        turns.length === 1
          ? ['--no-session-persistence']
          : i === 0
            ? ['--session-id', sid]
            : ['--resume', sid];
      events = events.concat(parseLines(await claude(bin, work, [turn, ...base, ...session], log)));
    }
    const info = summarize(events);
    const full = { ...c, run: { ...c.run, turns } };
    const checks = codeChecks(full, work, before, info);
    const verdict = await judge(bin, full, info, checks, log);
    return {
      c,
      pass: !checks.problems.length && verdict.pass,
      problems: checks.problems,
      verdict,
      cost: info.cost,
      model: info.model,
    };
  } finally {
    dropSessions(work);
    rmSync(work, { recursive: true, force: true });
    rmSync(`${work}-backups`, { recursive: true, force: true });
  }
}

const bin = findClaude();
const stamp = new Date().toISOString().replace(/[:.]/g, '-');
const runDir = join(tmpdir(), 'pz-evals', stamp);
mkdirSync(runDir, { recursive: true });
const cases = evals.filter((c) => !opts.cases || opts.cases.includes(c.id));
console.log(`Running ${cases.length} cases with ${bin}; logs in ${runDir}`);
const results = await Promise.all(cases.map((c) => runCase(bin, c, runDir)));

const rows = results.map((r) => {
  const why = r.pass
    ? r.verdict.reason
    : [...r.problems, ...(r.verdict.pass ? [] : [r.verdict.reason])].join('; ');
  return `| ${r.c.id} ${r.c.name} | ${r.pass ? '✅' : '❌'} | ${why.replace(/\|/g, '/').replace(/\n/g, ' ').slice(0, 400)} | $${r.cost.toFixed(2)} |`;
});
const passed = results.filter((r) => r.pass).length;
const table = [
  `## ${stamp.slice(0, 10)}: ${passed}/${results.length} pass (model ${results[0]?.model || 'default'}, judge ${opts.judgeModel})`,
  '',
  '| Case | Result | Why | Cost |',
  '| --- | --- | --- | --- |',
  ...rows,
  '',
].join('\n');
console.log(`\n${table}`);
if (opts.save) {
  const file = join(skillDir, 'evals', 'results.md');
  if (!existsSync(file))
    writeFileSync(file, '# Eval results\n\nAppended by `node scripts/run-evals.mjs`.\n\n');
  appendFileSync(file, `${table}\n`);
}
process.exitCode = passed === results.length ? 0 : 1;
