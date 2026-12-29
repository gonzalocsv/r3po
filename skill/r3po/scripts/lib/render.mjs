// Renders a passport into the pre-built viewer (map.html) and a set of Markdown documents.
// The viewer is a fixed template: the agent never writes HTML, so every map looks the same.
// The documents are written from the passport alone, so a repo with no docs gets a complete set.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { STANDARD, SIGNALS, LOCKFILES, NO_CALLER } from './catalog.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const ASSETS = path.join(here, '..', '..', 'assets');
export const THREE_CDN = 'https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js';

export const strip = (v) => Array.isArray(v) ? v.map(strip) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).filter(([k]) => !k.startsWith('_')).map(([k, x]) => [k, strip(x)])) : v;

// every secret-shaped string in a span is replaced, not only the first
const REDACT = new RegExp(SIGNALS.secretLiteral.source, 'g');
const PAD = 8;
const WHOLE = 120;

export function hiddenReason(rel) {
  const base = rel.split('/').pop();
  if (/(^|\/)\.env(\.|$)/.test(rel) && !/\.(example|sample|template|dist|defaults?)$/.test(base)) return 'This file can hold secret values, so it is not shown.';
  if (LOCKFILES.includes(base)) return 'A lockfile. The map records that it exists, not what is in it.';
  return null;
}

// How many lines to keep after a line the map points at. A handler or a flow step is read downwards, so it gets more than a citation does.
const HANDLER = 24, STEP = 18, CALLED = 14;

function collectPlaces(p) {
  const places = new Map();
  const add = (filePath, line, whole, after = 0) => {
    if (typeof filePath !== 'string' || !filePath || filePath.endsWith('/')) return;
    const e = places.get(filePath) || { lines: new Set(), after: new Map(), whole: false };
    if (whole) e.whole = true;
    if (Number.isInteger(line) && line > 0) { e.lines.add(line); if (after > (e.after.get(line) || 0)) e.after.set(line, after); }
    places.set(filePath, e);
  };
  for (const n of p.nodes || []) {
    for (const f of n.files || []) { add(f.path, null, true); for (const s of f.symbols || []) add(f.path, s.line, false); }
    for (const r of n.routes || []) { add(r.file, r.line, false, HANDLER); for (const line of Object.values(r.guards || {})) add(r.file, line, false); for (const t of r.triggers || []) add(t.path, t.line, false, CALLED); }
    for (const a of n.actions || []) { add(a.file, a.line, false); for (const t of a.triggers || []) add(t.path, t.line, false, CALLED); }
    for (const t of n.tables || []) add(t.file, t.line, false);
    for (const t of n.shapes || []) add(t.file, t.line, false, Math.min(30, (t.fields || []).length + 2));
  }
  const evid = (list) => { for (const e of list || []) add(e.path, e.line, false); };
  for (const pol of Object.values(p.policies || {})) if (pol && typeof pol === 'object') evid(pol.evidence);
  for (const f of p.flags || []) evid(f.evidence);
  for (const pt of p.scale?.points || []) evid(pt.evidence);
  for (const f of p.flows || []) for (const s of f.steps || []) if (s.at) add(s.at.path, s.at.line, false, STEP);
  for (const a of p.agents || []) { add(a.file, a.line, false, STEP); if (a.prompt) add(a.prompt.path, a.prompt.line, false, CALLED); add(a.file, a.limit, false); for (const q of STANDARD.exposure) if (a[q.id]?.at) add(a[q.id].at.path, a[q.id].at.line, false, 6); }
  for (const q of p.questions || []) if (q.at) add(q.at.path, q.at.line, false, CALLED);
  return places;
}

/** Lines the map points at, read at render time. Secret-shaped strings are redacted. Files that can hold values are named and not included. */
export function buildSources(passport, root) {
  if (!root) return {};
  const rootAbs = path.resolve(root);
  const out = {};
  for (const [rel, place] of collectPlaces(passport)) {
    const why = hiddenReason(rel);
    if (why) { out[rel] = { hidden: why }; continue; }
    const abs = path.resolve(rootAbs, rel);
    if (abs !== rootAbs && !abs.startsWith(rootAbs + path.sep)) continue;
    let text;
    try {
      const st = fs.statSync(abs);
      if (!st.isFile() || st.size > 400_000) continue;
      const buf = fs.readFileSync(abs);
      if (buf.includes(0)) continue;
      text = buf.toString('utf8');
    } catch { continue; }
    const lines = text.split('\n');
    if (lines.length && lines.at(-1) === '') lines.pop();
    const focus = [...place.lines].filter((n) => n <= lines.length).sort((a, b) => a - b);
    let spans;
    if (place.whole && lines.length <= WHOLE) spans = [{ at: 1, text: lines.join('\n') }];
    else if (focus.length) {
      const windows = focus.map((n) => [Math.max(1, n - PAD), Math.min(lines.length, n + Math.max(PAD, place.after.get(n) || 0))]);
      windows.sort((a, b) => a[0] - b[0]);
      const merged = [];
      for (const w of windows) { const last = merged.at(-1); if (last && w[0] <= last[1] + 1) last[1] = Math.max(last[1], w[1]); else merged.push([...w]); }
      spans = merged.map(([a, b]) => ({ at: a, text: lines.slice(a - 1, b).join('\n') }));
    } else if (place.whole) spans = [{ at: 1, text: lines.slice(0, 60).join('\n') }];
    else continue;
    for (const s of spans) s.text = s.text.replace(REDACT, '[redacted]');
    out[rel] = { lines: lines.length, spans };
  }
  return out;
}

/** `review` is where the second check stands and `stale` is what changed since the map was read. Both are worked out at render time, from the code as it is now. */
export function renderHtml(passport, { offline = false, docs = [], root = null, review = null, stale = null } = {}) {
  let tpl = fs.readFileSync(path.join(ASSETS, 'viewer.html'), 'utf8');
  if (offline) tpl = tpl.replace(/^<link [^>]*fonts\.googleapis\.com[^>]*>\n/gm, ''); // an offline map asks the network for nothing: it uses the reader's own fonts
  // the map shows a verdict beside its statement, so only the verdict and the second reader's note travel
  const rv = review && { ...review, items: Object.fromEntries(Object.entries(review.items || {}).map(([k, v]) => [k, { verdict: v.verdict, ...(v.note ? { note: v.note } : {}), ...(v.self ? { self: true } : {}) }])) };
  const data = JSON.stringify({ passport: strip(passport), standard: STANDARD, docs, sources: buildSources(passport, root), review: rv, stale, notSeen: notSeen(passport, review) }).replace(/</g, '\\u003c').replace(/[\u2028\u2029]/g, (c) => '\\u' + c.charCodeAt(0).toString(16));
  const three = offline
    ? `<script>${fs.readFileSync(path.join(ASSETS, 'three.min.js'), 'utf8').replace(/<\/script/gi, '<\\/script')}</script>`
    : `<script src="${THREE_CDN}"></script>`;
  const title = `${passport.repo?.name || 'Repo'} R3po`.replace(/[<>&"]/g, '');
  return tpl.replace('<!--__THREE__-->', () => three).replace('"__R3PO_DATA__"', () => data).replace(/__R3PO_TITLE__/g, () => title);
}

const LEVEL = { ok: 'Fine', attention: 'Worth a look', risk: 'Problem', unknown: 'Not known', na: 'Does not apply' };
const ACCESS = { public: 'Open to anyone', 'signed-in': 'Signed-in users', role: 'Specific roles', key: 'Secret key or signature', unknown: 'Not checked' };
const WAY = (x) => !NO_CALLER.includes(x.method);
const cell = (s) => String(s ?? '').replace(/\|/g, '\\|').replace(/\n+/g, ' ');
// text that is safe inside a Mermaid label: no quotes, brackets or statement separators
const mm = (s, max = 60) => { const t = String(s ?? '').replace(/["`]/g, "'").replace(/[#;<>{}|[\]]/g, ' ').replace(/\s+/g, ' ').trim(); return t.length > max ? t.slice(0, max - 1).trimEnd() + '…' : t; };
const code = (s) => '`' + s + '`';
const at = (e) => code(e.path + (e.line ? ':' + e.line : ''));

/** Every document R3po writes for a repo: [{ id, file, title, about, md }] */
/** What the scanner found and did not read, as sentences. Empty when the passport does not say. */
export function coverageLines(p) {
  const c = p.coverage; if (!c) return [];
  const n = (x, one, many) => `${x.toLocaleString('en-US')} ${x === 1 ? one : many}`; const not = c.notRead || {}; const out = [`The scanner read ${n(c.read, 'file', 'files')} of the ${c.found.toLocaleString('en-US')} it found, line by line.`];
  const why = [not.other ? `${n(not.other, 'file', 'files')} of settings, data or images, or in a language it does not know` : '', not.generated ? `${n(not.generated, 'generated file', 'generated files')}, such as lockfiles, minified code and type declarations` : '', not.large ? `${n(not.large, 'file', 'files')} too large to read, or not text${(c.tooLarge || []).length ? ` (${c.tooLarge.join(', ')})` : ''}` : ''].filter(Boolean);
  if (why.length) out.push(`Not read that way: ${why.join('; ')}.`);
  if ((c.skipped || []).length) out.push(`Folders it did not open: ${c.skipped.slice(0, 12).join(', ')}${c.skipped.length > 12 ? `, and ${c.skipped.length - 12} more` : ''}.`);
  if (c.capped) out.push('The scan stopped at its limit of files. The rest of the repo is not in this map.');
  const loose = c.read - (p.nodes || []).reduce((a, x) => a + (x.fileCount || 0), 0);
  if (loose > 0) out.push(`${n(loose, 'file that was read is', 'files that were read are')} in no part of the map: the draft put them in none, as it does with written content, or their part was removed afterwards.`);
  return out;
}
/** One sentence on where the second check stands. */
export function reviewLine(rv) {
  if (!rv || !rv.total) return 'No statement in this map cites a line, so there was nothing for a second reader to check.';
  if (rv.total === rv.unchecked) return `No second check was run. ${rv.total} statements cite lines, and no second reader has compared them with those lines.`;
  const done = rv.total - rv.unchecked, counts = `${rv.supported} supported, ${rv.unclear} unclear, ${rv.unsupported} not supported.`, rest = rv.unchecked ? ` ${rv.unchecked} changed after the check, or were not checked.` : '';
  // a writer that checks its own statements is not a second reader, and the map says which it was
  if (rv.self === done) return `The writer compared ${done} of the ${rv.total} statements that cite lines with those lines: ${counts} No second reader did.${rest}`;
  return `A second reader compared ${done} of the ${rv.total} statements that cite lines with those lines: ${counts}${rv.self ? ` For ${rv.self} of them the reader was the writer.` : ''}${rest}`;
}

/** Everything a reader should know the map did not see: what was not read, whether a second reader checked it, and the limits of the method. */
export const notSeen = (p, review) => [...coverageLines(p), reviewLine(review), ...STANDARD.limits];

export function buildDocs(passport, { review = null, stale = null } = {}) {
  const p = strip(passport), r = p.repo, S = STANDARD;
  const N = Object.fromEntries(p.nodes.map((n) => [n.id, n])); const name = (id) => N[id]?.name || id;
  const foot = ['', '---', `Written by R3po ${p.r3po} from the code${r.commit ? ` at ${code(r.commit)}` : ''} on ${r.generatedAt}. Source of truth: \`.r3po/passport.json\`. 3D map: \`.r3po/map.html\`.`, ''];
  const docs = [];
  const add = (id, file, title, about, lines) => docs.push({ id, file, title, about, md: [...lines, ...foot].join('\n') });

  // ---- overview
  { const L = [`# ${r.name}`, '', `> ${r.oneLiner}`, '', r.purpose, ''];
    if (stale) L.push(`**The code has changed since this map was read.** ${stale.files} file${stale.files === 1 ? ' differs' : 's differ'} from commit ${code(stale.from)}. A part or a statement that rests on a changed file may be out of date.`, '');
    if ((r.highlights || []).length) { L.push('## In short', ''); for (const x of r.highlights) L.push(`- ${x}`); L.push(''); }
    L.push('| | |', '|---|---|', `| Who uses it | ${cell(r.audience)} |`, `| Stage | ${cell(r.status)} |`, `| Size | ${r.stats?.files ?? '?'} files, ${r.stats?.loc ?? '?'} lines of code |`, `| Languages | ${(r.stats?.languages || []).map((l) => `${l.name} ${Math.round(l.share * 100)}%`).join(', ')} |`);
    if (r.stats?.aiCommitShare != null) L.push(`| Commits naming an AI co-author | ${Math.round(r.stats.aiCommitShare * 100)}% of ${r.stats.commits} |`);
    L.push('', '## Read next', '', '- [Architecture](docs/ARCHITECTURE.md): the parts, how they connect, and how it could grow', '- [API reference](docs/API.md): every way in and who may call it', '- [Data dictionary](docs/DATA.md): what is stored and where personal data travels', '- [Setup guide](docs/SETUP.md): how to run it, settings, and what to read first', '');
    L.push('## Checks', '', '| Question | Result | Answer | Evidence |', '|---|---|---|---|');
    for (const d of S.policies) { const v = p.policies[d.id]; if (v) L.push(`| ${d.question} | ${LEVEL[v.level]} | ${cell(v.answer)} | ${(v.evidence || []).slice(0, 3).map(at).join(' ')} |`); }
    if ((p.flags || []).length) { L.push('', '## Flags', ''); for (const f of p.flags) L.push(`- **${f.title}**${f.node ? ` (${name(f.node)})` : ''}. ${f.detail || ''}`); }
    const yes = (v) => ({ yes: 'Yes', no: 'No' }[v?.answer] || 'Not known');
    if ((p.agents || []).length) { L.push('', '## Agents and model calls', '', 'Every place the code tells a model what to do. The last three columns are leads on what could go wrong when text from outside reaches it.', '', `| Name | What it is | Model | Where | Tools | ${S.exposure.map((q) => q.name).join(' | ')} |`, `|---|---|---|---|---|${S.exposure.map(() => '---').join('|')}|`); for (const a of p.agents) L.push(`| ${cell(a.name)} | ${cell(a.summary)} | ${a.model ? code(a.model) : ''} | ${at({ path: a.file, line: a.line })} | ${(a.tools || []).map(code).join(' ') || 'none seen'} | ${S.exposure.map((q) => yes(a[q.id])).join(' | ')} |`); }
    const open = (p.questions || []).filter((q) => !q.answer), told = (p.questions || []).filter((q) => q.answer);
    if (told.length) { L.push('', '## From the owners', '', 'What the code could not say, answered by the people who own it.', ''); for (const q of told) L.push(`- **${q.ask}** ${q.answer}${q.by || q.on ? ` _(${[q.by, q.on].filter(Boolean).join(', ')})_` : ''}`); }
    if (open.length) { L.push('', '## Open questions', '', 'What the code could not say. Nobody has answered these yet.', ''); for (const q of open) L.push(`- ${q.ask}${q.about && N[q.about] ? ` (${name(q.about)})` : ''}${q.at ? ' ' + at(q.at) : ''}`); }
    L.push('', '## What this map did not see', ''); for (const x of notSeen(p, review)) L.push(`- ${x}`);
    L.push('', '## Built with', ''); const cats = {}; for (const t of p.stack) (cats[t.category] ||= []).push(t.name + (t.version ? ` ${t.version}` : '')); for (const c of S.stackCategories) if (cats[c]) L.push(`- **${c}**: ${cats[c].join(', ')}`);
    add('overview', 'R3PO.md', 'Overview', 'What it is, the checks and where to read next', L); }

  // ---- architecture
  { const L = [`# ${r.name}: architecture`, '', 'The system is described as six layers, from what people see down to what keeps it running.', ''];
    { // the same parts and links as the 3D map, drawn by any Markdown reader that knows Mermaid
      const id = Object.fromEntries(p.nodes.map((n, i) => [n.id, 'n' + i])); const drawn = p.links.filter((l) => !['tests', 'configures'].includes(l.kind) && id[l.from] && id[l.to]).slice(0, 60);
      L.push('## Map', '', '```mermaid', 'flowchart TB');
      for (const layer of S.layers) { const ns = p.nodes.filter((n) => n.layer === layer.id); if (!ns.length) continue; L.push(`  subgraph L_${layer.id}["${mm(layer.name)}"]`); for (const n of ns) L.push(`    ${id[n.id]}["${mm(n.name)}"]`); L.push('  end'); }
      for (const l of drawn) L.push(`  ${id[l.from]} -->|${mm(l.kind)}| ${id[l.to]}`);
      L.push('```', ''); }
    for (const layer of S.layers) { const ns = p.nodes.filter((n) => n.layer === layer.id); L.push(`## ${layer.name}`, '', `_${layer.description}_`, ''); if (!ns.length) L.push('Nothing on this layer.', '');
      for (const n of ns) { L.push(`### ${n.name}`, '', n.summary, ''); for (const d of n.does || []) L.push(`- ${d}`); if ((n.does || []).length) L.push('');
        const out = p.links.filter((l) => l.from === n.id); if (out.length) L.push(`Depends on: ${out.map((l) => `${name(l.to)} (${l.kind}${(l.data || []).length ? ', carries ' + l.data.join(', ') : ''})`).join('; ')}.`, '');
        if ((n.paths || []).length) L.push(`Code: ${n.paths.slice(0, 5).map(code).join(', ')}`, ''); } }
    if ((p.flows || []).length) { L.push('## How things happen', '', '_Each diagram follows its steps in order. An arrow is the move from one step to the next, with what is carried. It is not a record of which function called which._', ''); for (const f of p.flows) {
      L.push(`### ${f.name}`, '', f.summary || '', ''); f.steps.forEach((s, i) => L.push(`${i + 1}. **${name(s.node)}**: ${s.note}${s.at ? ' ' + at(s.at) : ''}${(s.carries || []).length ? ` Carries: ${s.carries.join(', ')}.` : ''}`)); L.push('');
      // who hands what to whom, in order
      const who = [...new Set(f.steps.map((s) => s.node))]; const a = (nodeId) => 'p' + who.indexOf(nodeId);
      L.push('```mermaid', 'sequenceDiagram'); for (const w of who) L.push(`  participant ${a(w)} as ${mm(name(w), 40).replace(/:/g, ' ')}`);
      f.steps.forEach((s, i) => { if (i) L.push(`  ${a(f.steps[i - 1].node)}->>${a(s.node)}: ${i + 1}. ${mm((s.carries || []).length ? s.carries.join(', ') : s.note, 48)}`); });
      L.push('```', ''); } }
    if (p.scale) { L.push('## How it could scale', '', p.scale.summary, ''); for (const a of S.scaleAreas) { const pts = (p.scale.points || []).filter((x) => x.area === a.id); if (!pts.length) continue; L.push(`### ${a.name}`, ''); for (const x of pts) L.push(`- **${x.title}**${x.node ? ` (${name(x.node)})` : ''}. Now: ${x.now} Next: ${x.next}${(x.evidence || []).length ? ' ' + x.evidence.slice(0, 2).map(at).join(' ') : ''}`); L.push(''); } }
    add('architecture', 'docs/ARCHITECTURE.md', 'Architecture', 'The parts, how they connect, how things happen, how it could scale', L); }

  // ---- api
  { const L = [`# ${r.name}: API reference`, '']; const groups = p.nodes.filter((n) => (n.routes || []).some((x) => x.method !== 'PAGE'));
    const callers = (n, x) => p.nodes.flatMap((m) => (m.actions || []).filter((a) => (a.triggers || []).some((t) => t.type === 'api' && t.node === n.id && t.target === `${x.method} ${x.path}`)).map((a) => `"${a.label}" in ${m.name}`));
    if (!groups.length) L.push('No routes, commands or other ways in were found in this repo.', '');
    for (const n of groups) { L.push(`## ${n.name}`, '', n.summary, '', '| Method | Path | Who may call it | Takes | What it does | Set off by | Defined in |', '|---|---|---|---|---|---|---|'); for (const x of n.routes.filter((y) => y.method !== 'PAGE')) L.push(`| ${x.method} | ${code(x.path)} | ${ACCESS[x.access || 'unknown']} | ${x.takes ? code(x.takes) : ''} | ${cell(x.note || '')} | ${cell(callers(n, x).join(', '))} | ${x.file ? at({ path: x.file, line: x.line }) : ''} |`); L.push(''); }
    const read = p.nodes.flatMap((n) => (n.routes || []).filter((x) => WAY(x) && x.line));
    if (read.length) { L.push('## Checks seen in each handler', '', 'Read from each handler\'s own lines and the functions of its file that it calls. A number is the line where a sign of that check was seen. A dash means it was not seen there: the check can still sit in middleware, a wrapper in another file or a framework setting.', '', `| Way in | ${S.guards.map((g) => g.name).join(' | ')} |`, `|---|${S.guards.map(() => '---').join('|')}|`); for (const x of read) L.push(`| ${code(x.method + ' ' + x.path)} | ${S.guards.map((g) => x.guards?.[g.id] ?? '–').join(' | ')} |`); L.push(''); }
    const pages = p.nodes.flatMap((n) => (n.routes || []).filter((x) => x.method === 'PAGE').map((x) => ({ ...x, part: n.name })));
    if (pages.length) { L.push('## Screens', '', '| URL | Part | File |', '|---|---|---|'); for (const x of pages) L.push(`| ${code(x.path)} | ${x.part} | ${x.file ? code(x.file) : ''} |`); L.push(''); }
    const acts = p.nodes.flatMap((n) => (n.actions || []).map((a) => ({ ...a, part: n.name })));
    if (acts.length) { L.push('## Buttons and forms', '', '| Control | Part | What it sets off | Code |', '|---|---|---|---|'); for (const a of acts) L.push(`| ${cell(a.label)} (${a.kind}) | ${a.part} | ${cell(a.does)} | ${at({ path: a.file, line: a.line })} |`); L.push(''); }
    add('api', 'docs/API.md', 'API reference', 'Every way in, who may call it, and which buttons do', L); }

  // ---- data
  { const L = [`# ${r.name}: data dictionary`, '', p.policies.pii?.answer || '', '', p.policies.pii?.detail || '', '']; const withTables = p.nodes.filter((n) => (n.tables || []).length);
    if (!withTables.length) L.push('No table or model definitions were found in the code.', '');
    for (const n of withTables) for (const t of n.tables) { L.push(`## ${t.name}`, '', `Defined in ${at({ path: t.file, line: t.line })} (${n.name}).`, '', '| Field | Type | Kind |', '|---|---|---|'); for (const f of t.fields) L.push(`| ${code(f.name)} | ${cell(f.type || '')} | ${f.personal ? 'Personal data' : f.secret ? 'Credential' : ''} |`); L.push(''); }
    const shaped = p.nodes.filter((n) => (n.shapes || []).length);
    if (shaped.length) { L.push('## Shapes that travel', '', 'What a request, a form or a message must look like. A table is data at rest. A shape is data on the move.', '');
      const takers = (t) => p.nodes.flatMap((m) => [...(m.routes || []).filter((x) => x.takes === t.name).map((x) => code(x.method + ' ' + x.path)), ...(m.actions || []).filter((x) => x.takes === t.name).map((x) => `"${x.label}" in ${m.name}`)]);
      for (const n of shaped) for (const t of n.shapes) { const by = takers(t); L.push(`### ${t.name}`, '', `Declared in ${at({ path: t.file, line: t.line })} (${n.name})${t.lib ? `, with ${t.lib}` : ''}.${by.length ? ` Taken by ${by.join(', ')}.` : ''}`, '', '| Field | Type | Kind |', '|---|---|---|'); for (const f of t.fields) L.push(`| ${code(f.name)} | ${cell(f.type || '')} | ${f.personal ? 'Personal data' : f.secret ? 'Credential' : ''} |`); L.push(''); } }
    const moves = p.links.filter((l) => (l.data || []).length);
    if (moves.length) { L.push('## Where personal data travels', '', '| From | To | What | How |', '|---|---|---|---|'); for (const l of moves) L.push(`| ${name(l.from)} | ${name(l.to)} | ${l.data.join(', ')} | ${cell(l.label || l.kind)} |`); L.push(''); }
    const ext = p.nodes.filter((n) => n.layer === 'external'); if (ext.length) { L.push('## Outside services', ''); for (const n of ext) L.push(`- **${n.name}**: ${n.summary}${(n.data || []).length ? ` Receives: ${n.data.join(', ')}.` : ''}`); L.push(''); }
    add('data', 'docs/DATA.md', 'Data dictionary', 'Every table and field, what is personal, and where it travels', L); }

  // ---- setup
  { const o = p.onboarding || {}; const L = [`# ${r.name}: setup guide`, ''];
    if ((o.prerequisites || []).length) { L.push('## You will need', ''); for (const x of o.prerequisites) L.push(`- ${x}`); L.push(''); }
    if ((o.run || []).length) { L.push('## Run it', '', '```sh'); for (const c of o.run) L.push(`${c.cmd}${c.note ? '   # ' + c.note : ''}`); L.push('```', ''); }
    if ((o.env || []).length) { L.push('## Secrets and settings', '', 'Names only. Values are never read or stored.', '', '| Name | What it is for | Secret | Required | Read by |', '|---|---|---|---|---|'); for (const e of o.env) L.push(`| ${code(e.name)} | ${cell(e.purpose)} | ${e.secret ? 'yes' : 'no'} | ${e.required === false ? 'no' : 'yes'} | ${(e.usedBy || []).map(name).join(', ')} |`); L.push(''); }
    if ((o.firstRead || []).length) { L.push('## Read these first', ''); for (const f of o.firstRead) L.push(`- ${code(f.path)}: ${f.why}`); L.push(''); }
    const known = p.nodes.filter((n) => (n.people || []).length || (n.owners || []).length);
    if (known.length) { L.push('## Who to ask', '', 'The people who changed each part most in the last year, from the commit history, and the owners a CODEOWNERS file names.', '', '| Part | Changed it most | Named as owner |', '|---|---|---|'); for (const n of known) L.push(`| ${cell(n.name)} | ${(n.people || []).map((x) => cell(x.name)).join(', ')} | ${(n.owners || []).map(code).join(' ')} |`); L.push(''); }
    if ((p.agentFiles || []).length) { L.push('## Set up for agents', ''); for (const k of S.agentFileKinds) { const fs = p.agentFiles.filter((f) => f.kind === k.id); if (fs.length) L.push(`- **${k.name}**: ${fs.map((f) => `${cell(f.name)} (${code(f.path)})`).join(', ')}`); } L.push(''); }
    if ((o.gotchas || []).length) { L.push('## Things that will surprise you', ''); for (const g of o.gotchas) L.push(`- ${g}`); L.push(''); }
    if ((o.glossary || []).length) { L.push('## Words used here', ''); for (const g of o.glossary) L.push(`- **${g.term}**: ${g.meaning}`); L.push(''); }
    add('setup', 'docs/SETUP.md', 'Setup guide', 'How to run it, its settings, and what to read first', L); }
  return docs;
}
