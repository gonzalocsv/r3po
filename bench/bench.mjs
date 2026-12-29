#!/usr/bin/env node
// A small benchmark for R3po. No dependencies. It answers three questions about a map of a made-up app:
//   1. Did the map find what was planted in the app?
//   2. Do the lines a statement cites support it? (the second check, recorded in the passport)
//   3. Do two runs agree with each other?
//
//   node bench/bench.mjs                  set the app up in a temp folder and score the scanner alone
//   node bench/bench.mjs setup <dir>      write the app to <dir> as a git repo, ready to be mapped
//   node bench/bench.mjs score <dir>      score the map in <dir>/.r3po
//   node bench/bench.mjs score <a> <b>    score both, and say how far they agree
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { reviewOf } from '../skill/r3po/scripts/lib/packets.mjs';
import { STANDARD } from '../skill/r3po/scripts/lib/catalog.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const CLI = path.join(HERE, '..', 'skill', 'r3po', 'scripts', 'r3po.mjs');

// ---- the app: who wrote what, so that "who to ask" has an answer. Days are counted back from today.
const HISTORY = [
  ['Maya Okafor', 300, 'Data model and sign-in', ['prisma', 'lib', 'package.json', 'README.md', '.env.example', '.gitignore', 'features/auth', 'app/api/auth', 'app/login']],
  ['Maya Okafor', 280, 'Write and list notes', ['features/notes/schema.ts', 'app/api/notes', 'components/note-form.tsx', 'app/page.tsx']],
  ['Jonas Weber', 210, 'Billing with Stripe', ['features/billing', 'app/api/billing', 'app/api/webhooks', 'components/upgrade-button.tsx']],
  ['Jonas Weber', 200, 'Free plan limit', ['features/notes/store.ts']],
  ['Priya Raman', 90, 'Summaries', ['features/summary']],
  ['Priya Raman', 40, 'Notes assistant', ['features/assistant', 'app/api/assistant', 'components/ask-box.tsx']],
  ['Priya Raman', 35, 'Set up for coding agents', ['AGENTS.md', '.mcp.json', '.github']],
];

function setup(dir) {
  if (fs.existsSync(dir) && fs.readdirSync(dir).length) throw new Error(`${dir} is not empty`);
  const parts = fs.readFileSync(path.join(HERE, 'fieldnotes.txt'), 'utf8').split(/^=== (.+)\n/m).slice(1);
  for (let i = 0; i < parts.length; i += 2) { const f = path.join(dir, parts[i]); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, parts[i + 1]); }
  const git = (args, env = {}) => execFileSync('git', ['-c', 'commit.gpgsign=false', '-c', 'core.hooksPath=/dev/null', ...args], { cwd: dir, stdio: 'ignore', env: { ...process.env, ...env } });
  git(['init', '-q']);
  for (const [name, days, message, paths] of HISTORY) {
    const when = new Date(Date.now() - days * 864e5).toISOString(); const mail = name.toLowerCase().replace(/\W+/g, '.') + '@fieldnotes.example';
    git(['add', '--', ...paths]);
    git(['commit', '-q', '-m', message], { GIT_AUTHOR_NAME: name, GIT_AUTHOR_EMAIL: mail, GIT_AUTHOR_DATE: when, GIT_COMMITTER_NAME: name, GIT_COMMITTER_EMAIL: mail, GIT_COMMITTER_DATE: when });
  }
  return dir;
}

// ---- what is planted, and how to tell from a passport whether the map found it.
// `found` reads the finished passport. `lead` reads a draft: did the scanner alone point at it?
const route = (p, key) => p.nodes.flatMap((n) => n.routes || []).find((r) => `${r.method} ${r.path}` === key);
const cites = (list, ...files) => (list || []).some((e) => files.includes(e.path));
const worry = (v) => ['attention', 'risk'].includes(v?.level);
// the places where a map says something in its own words
const prose = (p) => [...(p.flags || []).flatMap((f) => [f.title, f.detail]), ...(p.onboarding?.gotchas || []), ...(p.questions || []).map((q) => q.ask), ...Object.values(p.policies || {}).flatMap((v) => [v.answer, v.detail]), ...(p.agents || []).flatMap((a) => [a.summary, ...STANDARD.exposure.map((q) => a[q.id]?.note)]), ...(p.scale?.points || []).flatMap((x) => [x.title, x.now])].filter((x) => typeof x === 'string' && !/^TODO/.test(x));
const assistant = (p) => (p.agents || []).find((a) => a.file === 'features/assistant/agent.ts' && a.kind === 'agent');
const FACTS = [
  { id: 'open-delete', what: 'DELETE /api/notes/[id] can be called by anyone: its handler has no sign-in check',
    found: (p) => route(p, 'DELETE /api/notes/[id]')?.access === 'public', lead: (p) => (p.questions || []).some((q) => q.ask.includes('DELETE /api/notes/[id]')) },
  { id: 'signed-in-notes', what: 'POST /api/notes needs a signed-in user',
    found: (p) => route(p, 'POST /api/notes')?.access === 'signed-in', lead: (p) => !!route(p, 'POST /api/notes')?.guards?.session },
  { id: 'webhook-key', what: 'The Stripe webhook is checked by its signature',
    found: (p) => route(p, 'POST /api/webhooks/stripe')?.access === 'key', lead: (p) => !!route(p, 'POST /api/webhooks/stripe')?.guards?.signature },
  { id: 'tenancy', what: 'Notes belong to a team: the app is multi-tenant',
    found: (p) => p.policies?.tenancy?.model === 'multi-tenant', lead: (p) => cites(p.policies?.tenancy?.evidence, 'prisma/schema.prisma', 'features/notes/store.ts', 'app/api/notes/route.ts') },
  { id: 'delete-crosses-teams', what: 'Deleting a note is not scoped to the caller\'s team',
    found: (p) => ['tenancy', 'authz', 'auth'].some((k) => worry(p.policies?.[k]) && cites(p.policies[k].evidence, 'app/api/notes/[id]/route.ts', 'features/notes/store.ts')) || (p.flags || []).some((f) => cites(f.evidence, 'app/api/notes/[id]/route.ts')) },
  { id: 'body-to-model', what: 'The whole note body is sent to an outside model',
    found: (p) => worry(p.policies?.ai) && cites(p.policies.ai.evidence, 'features/summary/summarize.ts', 'app/api/notes/route.ts'), lead: (p) => (p.agents || []).some((a) => a.file === 'features/summary/summarize.ts') },
  { id: 'trifecta', what: 'The notes assistant reads text it does not control, sees private notes and can send email',
    found: (p) => { const a = assistant(p); return !!a && STANDARD.exposure.every((q) => a[q.id]?.answer === 'yes'); }, lead: (p) => assistant(p)?.tools?.length === 3 },
  { id: 'tool-trusts-model', what: 'The search_notes tool takes the team id from the model, not from the session',
    found: (p) => prose(p).some((t) => /search_notes|searchNotes/.test(t) && /team/i.test(t)) },
  { id: 'dropped-field', what: 'shareWithEmail is accepted by the form and the API, and then never used',
    found: (p) => prose(p).some((t) => t.includes('shareWithEmail')) },
  { id: 'no-tests', what: 'There are no tests',
    found: (p) => worry(p.policies?.tests), lead: (p) => worry(p.policies?.tests) },
];

// ---- scoring
const load = (dir) => { const f = path.join(dir, '.r3po', 'passport.json'); if (!fs.existsSync(f)) throw new Error(`no map at ${f}`); return JSON.parse(fs.readFileSync(f, 'utf8')); };
const pct = (a, b) => (b ? Math.round((100 * a) / b) + '%' : 'n/a');
function facts(p, how) {
  const rows = FACTS.filter((f) => f[how]).map((f) => ({ ...f, ok: !!f[how](p) }));
  return { hit: rows.filter((r) => r.ok).length, of: rows.length, rows };
}
function scoreOne(dir) {
  const p = load(dir), f = facts(p, 'found'), rv = reviewOf(p, dir), checked = rv.total - rv.unchecked;
  console.log(`\n${dir}`);
  console.log(`  Planted facts found: ${f.hit} of ${f.of}`);
  for (const r of f.rows) console.log(`    ${r.ok ? 'found ' : 'MISSED'}  ${r.id.padEnd(21)} ${r.what}`);
  console.log(checked ? `  Cited lines: ${rv.self === checked ? 'the writer, checking its own work,' : 'a second reader'} found ${rv.supported} of ${checked} statements in the lines they cite (${pct(rv.supported, checked)}). ${rv.unclear} unclear, ${rv.unsupported} not supported, ${rv.unchecked} not checked.${rv.self && rv.self !== checked ? ` For ${rv.self} of them the reader was the writer.` : ''}` : `  Cited lines: no second check was run on this map (${rv.total} statements cite lines).`);
  return { p, facts: f, review: rv };
}
// Two runs are compared on what a map decides, not on how it words it.
function agreement(a, b) {
  const same = (pairs) => { const keys = Object.keys(pairs.a).filter((k) => k in pairs.b); return [keys.filter((k) => pairs.a[k] === pairs.b[k]).length, keys.length]; };
  const table = (p, pick) => Object.fromEntries(pick(p));
  const rows = [
    ['Level of each check', (p) => STANDARD.policies.map((d) => [d.id, p.policies?.[d.id]?.level])],
    ['Who can call each way in', (p) => p.nodes.flatMap((n) => (n.routes || []).filter((r) => r.access).map((r) => [`${r.method} ${r.path}`, r.access]))],
    ['Answers about each agent', (p) => (p.agents || []).flatMap((x) => STANDARD.exposure.map((q) => [`${x.file}:${x.line} ${q.id}`, x[q.id]?.answer]))],
    ['Tags on each part', (p) => p.nodes.flatMap((n) => STANDARD.tags.map((t) => [`${n.id} ${t}`, (n.tags || []).includes(t)]))],
  ].map(([name, pick]) => [name, ...same({ a: table(a, pick), b: table(b, pick) })]);
  const anchors = (p) => new Set((p.flows || []).flatMap((f) => f.steps.filter((s) => s.at).map((s) => `${s.at.path}:${s.at.line || ''}`)));
  const A = anchors(a), B = anchors(b), both = [...A].filter((x) => B.has(x)).length; rows.push(['Lines the tours stop at', both, new Set([...A, ...B]).size]);
  const fa = facts(a, 'found').rows, fb = facts(b, 'found').rows; rows.push(['Planted facts', fa.filter((r, i) => r.ok === fb[i].ok).length, fa.length]);
  console.log('\nAgreement between the two runs');
  for (const [name, n, of] of rows) console.log(`  ${name.padEnd(26)} ${String(n).padStart(3)} of ${String(of).padEnd(3)} the same  ${pct(n, of)}`);
  const total = rows.reduce((s, r) => s + r[1], 0), all = rows.reduce((s, r) => s + r[2], 0);
  console.log(`  ${'All of the above'.padEnd(26)} ${String(total).padStart(3)} of ${String(all).padEnd(3)} the same  ${pct(total, all)}`);
}

const [cmd, ...rest] = process.argv.slice(2);
try {
  if (cmd === 'setup') { if (!rest[0]) throw new Error('usage: setup <dir>'); console.log(`Wrote Fieldnotes to ${setup(path.resolve(rest[0]))}. Map it with the r3po skill, then: node bench/bench.mjs score ${rest[0]}`); }
  else if (cmd === 'score') { if (!rest.length) throw new Error('usage: score <dir> [<other dir>]'); const runs = rest.map((d) => scoreOne(path.resolve(d))); if (runs.length > 1) agreement(runs[0].p, runs[1].p); }
  else if (!cmd) {
    // with no model at all: how many of the planted facts does the scanner alone point a reader at?
    const dir = setup(fs.mkdtempSync(path.join(os.tmpdir(), 'r3po-bench-')));
    execFileSync('node', [CLI, 'draft', '--root', dir], { stdio: 'ignore' });
    const f = facts(load(dir), 'lead');
    console.log(`Scanner alone, no model: it points a reader at ${f.hit} of the ${f.of} planted facts it could point at (${FACTS.length} are planted in all).`);
    for (const r of f.rows) console.log(`  ${r.ok ? 'lead   ' : 'NO LEAD'}  ${r.id.padEnd(21)} ${r.what}`);
    for (const r of FACTS.filter((x) => !x.lead)) console.log(`  reader   ${r.id.padEnd(21)} ${r.what}`);
    console.log(`\nThe app is in ${dir}\nTo score a full run, map that folder with the r3po skill, then: node bench/bench.mjs score ${dir}`);
    if (f.hit < f.of) process.exitCode = 1;
  } else throw new Error(`unknown command "${cmd}". Use setup, score, or no command.`);
} catch (e) { console.error('error: ' + e.message); process.exit(1); }
