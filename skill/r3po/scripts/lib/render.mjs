// Renders a passport into the pre-built viewer (map.html) and a set of Markdown documents.
// The viewer is a fixed template: the agent never writes HTML, so every map looks the same.
// The documents are written from the passport alone, so a repo with no docs gets a complete set.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { STANDARD, SIGNALS, LOCKFILES } from './catalog.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const ASSETS = path.join(here, '..', '..', 'assets');
export const THREE_CDN = 'https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js';

export const strip = (v) => Array.isArray(v) ? v.map(strip) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).filter(([k]) => !k.startsWith('_')).map(([k, x]) => [k, strip(x)])) : v;

const PAD = 8;
const WHOLE = 120;

function hiddenReason(rel) {
  const base = rel.split('/').pop();
  if (/(^|\/)\.env(\.|$)/.test(rel) && !/\.(example|sample|template|dist|defaults?)$/.test(base)) return 'This file can hold secret values, so it is not shown.';
  if (LOCKFILES.includes(base)) return 'A lockfile. The map records that it exists, not what is in it.';
  return null;
}

function collectPlaces(p) {
  const places = new Map();
  const add = (filePath, line, whole) => {
    if (typeof filePath !== 'string' || !filePath || filePath.endsWith('/')) return;
    const e = places.get(filePath) || { lines: new Set(), whole: false };
    if (whole) e.whole = true;
    if (Number.isInteger(line) && line > 0) e.lines.add(line);
    places.set(filePath, e);
  };
  for (const n of p.nodes || []) {
    for (const f of n.files || []) { add(f.path, null, true); for (const s of f.symbols || []) add(f.path, s.line, false); }
    for (const r of n.routes || []) add(r.file, r.line, false);
    for (const a of n.actions || []) add(a.file, a.line, false);
    for (const t of n.tables || []) add(t.file, t.line, false);
  }
  const evid = (list) => { for (const e of list || []) add(e.path, e.line, false); };
  for (const pol of Object.values(p.policies || {})) if (pol && typeof pol === 'object') evid(pol.evidence);
  for (const f of p.flags || []) evid(f.evidence);
  for (const pt of p.scale?.points || []) evid(pt.evidence);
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
      const windows = focus.map((n) => [Math.max(1, n - PAD), Math.min(lines.length, n + PAD)]);
      windows.sort((a, b) => a[0] - b[0]);
      const merged = [];
      for (const w of windows) { const last = merged.at(-1); if (last && w[0] <= last[1] + 1) last[1] = Math.max(last[1], w[1]); else merged.push([...w]); }
      spans = merged.map(([a, b]) => ({ at: a, text: lines.slice(a - 1, b).join('\n') }));
    } else if (place.whole) spans = [{ at: 1, text: lines.slice(0, 60).join('\n') }];
    else continue;
    for (const s of spans) s.text = s.text.replace(SIGNALS.secretLiteral, '[redacted]');
    out[rel] = { lines: lines.length, spans };
  }
  return out;
}

export function renderHtml(passport, { offline = false, docs = [], root = null } = {}) {
  const tpl = fs.readFileSync(path.join(ASSETS, 'viewer.html'), 'utf8');
  const data = JSON.stringify({ passport: strip(passport), standard: STANDARD, docs, sources: buildSources(passport, root) }).replace(/</g, '\\u003c').replace(/[\u2028\u2029]/g, (c) => '\\u' + c.charCodeAt(0).toString(16));
  const three = offline
    ? `<script>${fs.readFileSync(path.join(ASSETS, 'three.min.js'), 'utf8').replace(/<\/script/gi, '<\\/script')}</script>`
    : `<script src="${THREE_CDN}"></script>`;
  const title = `${passport.repo?.name || 'Repo'} R3po`.replace(/[<>&"]/g, '');
  return tpl.replace('<!--__THREE__-->', () => three).replace('"__R3PO_DATA__"', () => data).replace(/__R3PO_TITLE__/g, () => title);
}

const LEVEL = { ok: 'Fine', attention: 'Worth a look', risk: 'Problem', unknown: 'Not known', na: 'Does not apply' };
const ACCESS = { public: 'Open to anyone', 'signed-in': 'Signed-in users', role: 'Specific roles', key: 'Secret key or signature', unknown: 'Not checked' };
const cell = (s) => String(s ?? '').replace(/\|/g, '\\|').replace(/\n+/g, ' ');
const code = (s) => '`' + s + '`';
const at = (e) => code(e.path + (e.line ? ':' + e.line : ''));

/** Every document R3po writes for a repo: [{ id, file, title, about, md }] */
export function buildDocs(passport) {
  const p = strip(passport), r = p.repo, S = STANDARD;
  const N = Object.fromEntries(p.nodes.map((n) => [n.id, n])); const name = (id) => N[id]?.name || id;
  const foot = ['', '---', `Written by R3po ${p.r3po} from the code${r.commit ? ` at ${code(r.commit)}` : ''} on ${r.generatedAt}. Source of truth: \`.r3po/passport.json\`. 3D map: \`.r3po/map.html\`.`, ''];
  const docs = [];
  const add = (id, file, title, about, lines) => docs.push({ id, file, title, about, md: [...lines, ...foot].join('\n') });

  // ---- overview
  { const L = [`# ${r.name}`, '', `> ${r.oneLiner}`, '', r.purpose, ''];
    if ((r.highlights || []).length) { L.push('## In short', ''); for (const x of r.highlights) L.push(`- ${x}`); L.push(''); }
    L.push('| | |', '|---|---|', `| Who uses it | ${cell(r.audience)} |`, `| Stage | ${cell(r.status)} |`, `| Size | ${r.stats?.files ?? '?'} files, ${r.stats?.loc ?? '?'} lines of code |`, `| Languages | ${(r.stats?.languages || []).map((l) => `${l.name} ${Math.round(l.share * 100)}%`).join(', ')} |`);
    if (r.stats?.aiCommitShare != null) L.push(`| Commits naming an AI co-author | ${Math.round(r.stats.aiCommitShare * 100)}% of ${r.stats.commits} |`);
    L.push('', '## Read next', '', '- [Architecture](docs/ARCHITECTURE.md): the parts, how they connect, and how it could grow', '- [API reference](docs/API.md): every way in and who may call it', '- [Data dictionary](docs/DATA.md): what is stored and where personal data travels', '- [Setup guide](docs/SETUP.md): how to run it, settings, and what to read first', '');
    L.push('## Checks', '', '| Question | Result | Answer | Evidence |', '|---|---|---|---|');
    for (const d of S.policies) { const v = p.policies[d.id]; if (v) L.push(`| ${d.question} | ${LEVEL[v.level]} | ${cell(v.answer)} | ${(v.evidence || []).slice(0, 3).map(at).join(' ')} |`); }
    if ((p.flags || []).length) { L.push('', '## Flags', ''); for (const f of p.flags) L.push(`- **${f.title}**${f.node ? ` (${name(f.node)})` : ''}. ${f.detail || ''}`); }
    L.push('', '## Built with', ''); const cats = {}; for (const t of p.stack) (cats[t.category] ||= []).push(t.name + (t.version ? ` ${t.version}` : '')); for (const c of S.stackCategories) if (cats[c]) L.push(`- **${c}**: ${cats[c].join(', ')}`);
    add('overview', 'R3PO.md', 'Overview', 'What it is, the checks and where to read next', L); }

  // ---- architecture
  { const L = [`# ${r.name}: architecture`, '', 'The system is described as six layers, from what people see down to what keeps it running.', ''];
    for (const layer of S.layers) { const ns = p.nodes.filter((n) => n.layer === layer.id); L.push(`## ${layer.name}`, '', `_${layer.description}_`, ''); if (!ns.length) L.push('Nothing on this layer.', '');
      for (const n of ns) { L.push(`### ${n.name}`, '', n.summary, ''); for (const d of n.does || []) L.push(`- ${d}`); if ((n.does || []).length) L.push('');
        const out = p.links.filter((l) => l.from === n.id); if (out.length) L.push(`Depends on: ${out.map((l) => `${name(l.to)} (${l.kind}${(l.data || []).length ? ', carries ' + l.data.join(', ') : ''})`).join('; ')}.`, '');
        if ((n.paths || []).length) L.push(`Code: ${n.paths.slice(0, 5).map(code).join(', ')}`, ''); } }
    if ((p.flows || []).length) { L.push('## How things happen', ''); for (const f of p.flows) { L.push(`### ${f.name}`, '', f.summary || '', ''); f.steps.forEach((s, i) => L.push(`${i + 1}. **${name(s.node)}**: ${s.note}`)); L.push(''); } }
    if (p.scale) { L.push('## How it could scale', '', p.scale.summary, ''); for (const a of S.scaleAreas) { const pts = (p.scale.points || []).filter((x) => x.area === a.id); if (!pts.length) continue; L.push(`### ${a.name}`, ''); for (const x of pts) L.push(`- **${x.title}**${x.node ? ` (${name(x.node)})` : ''}. Now: ${x.now} Next: ${x.next}${(x.evidence || []).length ? ' ' + x.evidence.slice(0, 2).map(at).join(' ') : ''}`); L.push(''); } }
    add('architecture', 'docs/ARCHITECTURE.md', 'Architecture', 'The parts, how they connect, how things happen, how it could scale', L); }

  // ---- api
  { const L = [`# ${r.name}: API reference`, '']; const groups = p.nodes.filter((n) => (n.routes || []).some((x) => x.method !== 'PAGE'));
    const callers = (n, x) => p.nodes.flatMap((m) => (m.actions || []).filter((a) => (a.triggers || []).some((t) => t.type === 'api' && t.node === n.id && t.target === `${x.method} ${x.path}`)).map((a) => `"${a.label}" in ${m.name}`));
    if (!groups.length) L.push('No routes, commands or other ways in were found in this repo.', '');
    for (const n of groups) { L.push(`## ${n.name}`, '', n.summary, '', '| Method | Path | Who may call it | What it does | Set off by | Defined in |', '|---|---|---|---|---|---|'); for (const x of n.routes.filter((y) => y.method !== 'PAGE')) L.push(`| ${x.method} | ${code(x.path)} | ${ACCESS[x.access || 'unknown']} | ${cell(x.note || '')} | ${cell(callers(n, x).join(', '))} | ${x.file ? code(x.file) : ''} |`); L.push(''); }
    const pages = p.nodes.flatMap((n) => (n.routes || []).filter((x) => x.method === 'PAGE').map((x) => ({ ...x, part: n.name })));
    if (pages.length) { L.push('## Screens', '', '| URL | Part | File |', '|---|---|---|'); for (const x of pages) L.push(`| ${code(x.path)} | ${x.part} | ${x.file ? code(x.file) : ''} |`); L.push(''); }
    const acts = p.nodes.flatMap((n) => (n.actions || []).map((a) => ({ ...a, part: n.name })));
    if (acts.length) { L.push('## Buttons and forms', '', '| Control | Part | What it sets off | Code |', '|---|---|---|---|'); for (const a of acts) L.push(`| ${cell(a.label)} (${a.kind}) | ${a.part} | ${cell(a.does)} | ${at({ path: a.file, line: a.line })} |`); L.push(''); }
    add('api', 'docs/API.md', 'API reference', 'Every way in, who may call it, and which buttons do', L); }

  // ---- data
  { const L = [`# ${r.name}: data dictionary`, '', p.policies.pii?.answer || '', '', p.policies.pii?.detail || '', '']; const withTables = p.nodes.filter((n) => (n.tables || []).length);
    if (!withTables.length) L.push('No table or model definitions were found in the code.', '');
    for (const n of withTables) for (const t of n.tables) { L.push(`## ${t.name}`, '', `Defined in ${at({ path: t.file, line: t.line })} (${n.name}).`, '', '| Field | Type | Kind |', '|---|---|---|'); for (const f of t.fields) L.push(`| ${code(f.name)} | ${cell(f.type || '')} | ${f.personal ? 'Personal data' : f.secret ? 'Credential' : ''} |`); L.push(''); }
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
    if ((o.gotchas || []).length) { L.push('## Things that will surprise you', ''); for (const g of o.gotchas) L.push(`- ${g}`); L.push(''); }
    if ((o.glossary || []).length) { L.push('## Words used here', ''); for (const g of o.glossary) L.push(`- **${g.term}**: ${g.meaning}`); L.push(''); }
    add('setup', 'docs/SETUP.md', 'Setup guide', 'How to run it, its settings, and what to read first', L); }
  return docs;
}
