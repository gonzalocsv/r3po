#!/usr/bin/env node
// R3po CLI. Zero dependencies, Node 18+.
// The tools do the mechanical work so that the agent only has to supply judgment.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { scan } from './lib/scan.mjs';
import { draft } from './lib/draft.mjs';
import { validate, collectTodos } from './lib/validate.mjs';
import { renderHtml, buildDocs } from './lib/render.mjs';
import { flowSeeds, seedToFlow, entries, outliers } from './lib/flows.mjs';
import { units, leftForLead, workPackets, checkPackets, claims, reviewOf, hasTodo, agentLines } from './lib/packets.mjs';
import { staleness } from './lib/stale.mjs';
import { STANDARD, OLDER_VERSIONS } from './lib/catalog.mjs';

const args = process.argv.slice(2);
const flags = {}; const pos = [];
for (let i = 0; i < args.length; i++) {
  const a = args[i];
  if (a.startsWith('--')) { const k = a.slice(2); if (['root', 'agent', 'out', 'data', 'by'].includes(k)) flags[k] = args[++i]; else flags[k] = true; }
  else pos.push(a);
}
const cmd = pos.shift();
const ROOT = path.resolve(flags.root || process.cwd());
const OUT = path.join(ROOT, flags.out || '.r3po');
const P_SCAN = path.join(OUT, 'scan.json'); const P_PASS = path.join(OUT, 'passport.json');
// how to call this script again, as printed in hints: the short relative path, or the full one when the script lives outside the folder being mapped
const SELF = ((abs) => { const r = path.relative(process.cwd(), abs) || 'r3po.mjs'; return r.startsWith('..' + path.sep + '..') ? abs : r; })(fileURLToPath(import.meta.url));
// `capture` returns what a command would print, so a packet can carry the same text as `brief`
let sink = null;
const say = (...s) => (sink ? sink.push(s.join(' ')) : console.log(...s));
const capture = (fn) => { const keep = sink; sink = []; try { fn(); return sink.join('\n'); } finally { sink = keep; } };
// inside `soft`, a bad path in a helper's reply is reported and skipped instead of ending the run
let softDie = false;
const soft = (fn) => { softDie = true; try { fn(); return null; } catch (e) { return e.message; } finally { softDie = false; } };
const die = (msg) => { if (softDie) throw new Error(msg); console.error('error: ' + msg); process.exit(1); };
const rel = (f) => path.relative(process.cwd(), f) || '.';
const load = (p, what) => { if (!fs.existsSync(p)) die(`${what} not found at ${path.relative(process.cwd(), p)}. Run \`node ${SELF} draft\` first.`); try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch (e) { die(`${path.relative(process.cwd(), p)} is not valid JSON: ${e.message}`); } };
const save = (p, obj) => { fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, JSON.stringify(obj, null, 2) + '\n'); };
// an older passport is read as the current version: nothing it uses was removed
const passport = () => { const doc = load(P_PASS, 'passport'); if (OLDER_VERSIONS.includes(doc.r3po)) doc.r3po = STANDARD.version; return doc; };

// ---- path addressing: nodes.exp-app.summary, policies.pii.level, nodes.x.files[app/page.tsx].summary
const splitPath = (s) => { const out = []; let cur = ''; let depth = 0; for (const ch of s) { if (ch === '[') { if (depth === 0 && cur) { out.push(cur); cur = ''; } depth++; if (depth === 1) continue; } if (ch === ']') { depth--; if (depth === 0) { out.push(cur); cur = ''; continue; } } if (ch === '.' && depth === 0) { if (cur) out.push(cur); cur = ''; continue; } cur += ch; } if (cur) out.push(cur); return out; };
const stepInto = (obj, seg, full) => {
  if (Array.isArray(obj)) {
    if (/^\d+$/.test(seg)) return [obj, +seg];
    // a way in is named by its method and path, a button by its label, everything else by id, name or path
    const way = (e) => (e?.method && e?.path ? `${e.method} ${e.path}` : null);
    let i = obj.findIndex((e) => e && typeof e === 'object' && way(e) === seg);
    if (i < 0) i = obj.findIndex((e) => e && typeof e === 'object' && (e.id === seg || e.name === seg || e.label === seg || e.path === seg));
    if (i < 0) die(`"${seg}" not found in ${full}. Available: ${obj.map((e) => e?.id || e?.name || e?.label || way(e) || e?.path).filter(Boolean).slice(0, 40).join(', ')}`);
    return [obj, i];
  }
  if (obj == null || typeof obj !== 'object') die(`cannot go into "${seg}" in ${full}: parent is not an object`);
  return [obj, seg];
};
const locate = (root, p) => { const segs = splitPath(p); let obj = root; for (let i = 0; i < segs.length - 1; i++) { const [o, k] = stepInto(obj, segs[i], p); obj = o[k]; if (obj === undefined) die(`"${segs[i]}" does not exist in ${p}`); } return stepInto(obj, segs.at(-1), p); };
const parseVal = (s) => { if (s === undefined) die('missing value'); try { return JSON.parse(s); } catch { return s; } };

function report(p, { quiet = false } = {}) {
  const res = validate(p, { root: ROOT });
  // a statement the second reader could not find in its cited lines is the lead's to fix
  for (const [where, v] of Object.entries(reviewOf(p, ROOT).items)) if (v.verdict === 'unsupported') res.warnings.push({ path: where, msg: `the second check did not find this in the lines it cites${v.note ? ': ' + v.note : ''}. Fix the statement or its evidence.` });
  if (!quiet) {
    for (const e of res.errors) say(`ERROR  ${e.path}: ${e.msg}`);
    for (const w of res.warnings) say(`warn   ${w.path}: ${w.msg}`);
  }
  return res;
}

const posix = (f) => f.split(path.sep).join('/');
/** Files that can hold a check for many ways in at once, from the scan: a list, or null when there is no scan to read. */
const middlewareOf = (s) => (s ? (s.files || []).map((f) => f.path).filter((x) => /(^|\/)middlewares?(\.\w+$|\/)|^(src\/)?proxy\.(ts|js|mjs)$/.test(x)).slice(0, 6) : null);
/** Where the second check stands, with every statement that was not found in its cited lines. */
function secondCheck(p) {
  const rv = reviewOf(p, ROOT);
  say(`\nSecond check: ${rv.total} statement${rv.total === 1 ? ' cites' : 's cite'} lines. ${rv.supported} supported, ${rv.unclear} unclear, ${rv.unsupported} not supported, ${rv.unchecked} not checked.`);
  for (const [where, v] of Object.entries(rv.items)) if (v.verdict !== 'supported') say(`  ${v.verdict === 'unsupported' ? 'NOT SUPPORTED' : 'unclear'}  ${where}\n      ${v.text.length > 170 ? v.text.slice(0, 168) + '…' : v.text}\n      second reader: ${v.note || ''}`);
  if (rv.unsupported || rv.unclear) say(`Open each one. Fix the statement or point it at the lines that show it, then run \`node ${SELF} packets --check\` again. Only statements with no verdict are sent.`);
  else if (rv.unchecked) say(`Run \`node ${SELF} packets --check\` for the ${rv.unchecked} with no verdict.`);
  return rv;
}

const commands = {
  scan() {
    const s = scan(ROOT, { people: !flags['no-people'] }); save(P_SCAN, s);
    say(`Scanned ${s.totals.files} files, ${s.totals.loc} lines of code, ${s.stack.length} technologies.`);
    say(`Wrote ${path.relative(process.cwd(), P_SCAN)}`);
    return s;
  },
  draft() {
    if (fs.existsSync(P_PASS) && !flags.force) die(`${path.relative(process.cwd(), P_PASS)} already exists. Use --force to overwrite it and lose its edits.`);
    const s = commands.scan(); const p = draft(s); save(P_PASS, p);
    say(`Wrote ${path.relative(process.cwd(), P_PASS)}: ${p.nodes.length} nodes, ${p.links.length} links, ${collectTodos(p).length} TODOs to fill in.`);
    say(`Next: node ${SELF} status`);
  },
  status() {
    const p = passport(); const res = report(p, { quiet: true });
    const groups = {};
    for (const t of res.todos) { const g = t.path.split(/[.[]/)[0]; (groups[g] ||= []).push(t); }
    say(`Passport for ${p.repo.name}: ${p.nodes.length} nodes, ${p.links.length} links, ${p.flows.length} flows.`);
    say(`${res.todos.length} TODOs, ${res.errors.length} errors, ${res.warnings.length} warnings.\n`);
    const order = ['repo', 'nodes', 'policies', 'flows', 'agents', 'scale', 'onboarding', 'flags', 'questions'];
    for (const g of order) if (groups[g]) { say(`${g} (${groups[g].length})`); for (const t of groups[g].slice(0, flags.all ? 999 : 12)) say(`  ${t.path}\n      ${t.text}`); if (!flags.all && groups[g].length > 12) say(`  ... ${groups[g].length - 12} more (use --all)`); }
    const us = units(p); if (us.length) say(`\n${us.length} of these are packet work (${us.length === 1 ? 'one part, policy, flow or agent' : 'parts, policies, flows, agents'}): node ${SELF} packets`);
    if (!res.todos.length && !res.errors.length) { say(`Nothing left to fill in. Run: node ${SELF} render`); if (p.review) secondCheck(p); else if (claims(p, ROOT).length) say(`The second check has not been run: node ${SELF} packets --check`); }
    else say(`\nFix with:  node ${SELF} set <path> <value>     Details for one node:  node ${SELF} brief <node-id>`);
  },
  brief() {
    const p = passport(); const s = fs.existsSync(P_SCAN) ? load(P_SCAN, 'scan') : null;
    const target = pos[0];
    if (!target) {
      say(`${p.repo.name}: ${p.repo._hints?.description || ''}`);
      if (p.repo._hints?.readme) say('\nREADME excerpt:\n' + p.repo._hints.readme);
      say('\nNodes (id | layer | kind | lines | name):');
      for (const n of p.nodes) say(`  ${n.id} | ${n.layer} | ${n.kind} | ${n.loc || 0} | ${n.name}${/^TODO/.test(n.summary) ? '   [TODO]' : ''}`);
      if (p._hints?.routes?.length) say('\nRoutes:\n  ' + p._hints.routes.join('\n  '));
      const seeds = flowSeeds(p).length; if (seeds) say(`\nFlow seeds: ${seeds} path${seeds > 1 ? 's' : ''} could be followed from a button or a way in. List them with: node ${SELF} brief flows`);
      if ((p.agents || []).length) say(`\nAgents and model calls: ${p.agents.length}. List them with: node ${SELF} brief agents`);
      return;
    }
    if (target === 'agents') {
      const list = p.agents || [], files = p.agentFiles || [];
      if (!list.length) say('No place where the code tells a model what to do was found.');
      for (const a of list) { say(`${a.id} | ${a.kind === 'agent' ? 'agent' : 'model call'} | ${a.name}${a.node ? ' | in ' + a.node : ''}${hasTodo(a) ? '   [TODO]' : ''}`); for (const l of agentLines(p, a)) say('  ' + l.replace(/`/g, '')); for (const q of STANDARD.exposure) say(`  ${q.id}: ${a[q.id]?.answer}  ${q.question}`); say(''); }
      if (files.length) { say('Files that tell an agent what to do or give it tools:'); for (const f of files) say(`  ${f.kind.padEnd(8)}  ${f.path}  ${f.name}${f.note ? '  (' + f.note + ')' : ''}`); }
      if (list.length) say(`\nThese are leads. Open the lines, then set agents.<id>.summary and the three answers: references/passport-spec.md#agents`);
      return;
    }
    if (target === 'flows') {
      const seeds = flowSeeds(p); const have = new Set(p.flows.map((f) => f.id)); const w = Math.max(...p.nodes.map((n) => n.id.length));
      say(`Flows in the passport: ${p.flows.length ? p.flows.map((f) => `${f.id} (${f.steps.length} steps, ${f.steps.filter((x) => x.at).length} pointing at code)`).join(', ') : 'none'}`);
      if (!seeds.length) { say('\nNo path could be followed from a button, a way in and what it calls. Write the flows by hand: references/passport-spec.md#flows'); return; }
      say(`\nFlow seeds (${seeds.length}). Each is a path the scanner could follow. They are leads, not facts: open the lines before you describe them.`);
      seeds.forEach((x, i) => { say(`\n${i + 1}. ${x.title}${have.has(x.id) ? '   [already added]' : ''}`); for (const st of x.steps) say(`     ${st.node.padEnd(w)}  ${(st.at ? st.at.path + (st.at.line ? ':' + st.at.line : '') : '(no file)').padEnd(34)}  ${st.seen}${st.carries ? '  | carries: ' + st.carries.join(', ') : ''}`); });
      say(`\nAdd one, with its code anchors filled in:  node ${SELF} seed <number>`);
      say('Then write its name, its summary and one note per step. Remove a step that is not part of the story and add the ones the scanner could not see.');
      return;
    }
    if (target === 'policy') {
      const id = pos[1]; const def = STANDARD.policies.find((d) => d.id === id); if (!def) die(`unknown policy "${id}". Use one of: ${STANDARD.policies.map((d) => d.id).join(', ')}`);
      const key = { secrets: 'secretLiteral' }[id] || id;
      say(`${def.name}: ${def.question}`); say(`Current: [${p.policies[id]?.level}] ${p.policies[id]?.answer}`);
      const hits = s?.signals?.[key] || [];
      say(`\nKeyword hits (${s?.signalCounts?.[key] ?? 0} total, showing ${hits.length}). Hits are leads, not proof:`);
      for (const h of hits) say(`  ${h.path}:${h.line}  ${h.match}`);
      if (id === 'secrets' && s) say(`\nEnv files: ${s.envFiles.join(', ') || 'none'} | committed: ${s.committedEnv.join(', ') || 'none'} | .env git-ignored: ${s.envIgnored}`);
      const wanted = { auth: ['session', 'signature', 'limit', 'input'], authz: ['role'], tenancy: ['tenant'] }[id]; const rows = wanted ? entries(p) : [];
      if (rows.length) {
        const G = STANDARD.guards.map((g) => g.id); const w = Math.max(...rows.map((r) => (r.method + ' ' + r.path).length), 12);
        say(`\nWays in, and the line where each check was seen in the handler itself ("-" means not seen there):`);
        say(`  ${'way in'.padEnd(w)}  ${'access'.padEnd(9)}  ${G.map((g) => g.padEnd(9)).join(' ')}  defined in`);
        for (const r of rows) say(`  ${(r.method + ' ' + r.path).padEnd(w)}  ${(r.access || 'unknown').padEnd(9)}  ${G.map((g) => String(r.guards?.[g] ?? '-').padEnd(9)).join(' ')}  ${r.file || ''}${r.line ? ':' + r.line : ''}  (${r.node})`);
        say('Seen means a sign of the check is on that line. Not seen means it is not in the handler: it can still sit in middleware, a wrapper in another file or a framework setting.');
        const mid = middlewareOf(s);
        if (mid) say(mid.length ? `Files that can check many ways in at once. Open them before you call one open: ${mid.join(', ')}` : 'No file named middleware was seen in the repo.');
        const odd = outliers(p).filter((o) => wanted.includes(o.guard));
        if (odd.length) { say('\nStand out from their peers. Open these first:'); for (const o of odd) say(`  ${o.method} ${o.path}  ${o.file || ''}${o.line ? ':' + o.line : ''}  no ${o.name.toLowerCase()} seen, while ${o.have} of the ${o.of} ways in ${o.peers} show one`); }
      }
      say(`\nDecision table: references/policies.md#${id}`);
      return;
    }
    const n = p.nodes.find((x) => x.id === target); if (!n) die(`no node "${target}". Run \`brief\` with no argument to list node ids.`);
    say(`${n.id} | ${n.layer} | ${n.kind} | ${n.fileCount ?? n.files.length} files | ${n.loc} lines`);
    say(`name: ${n.name}\nsummary: ${n.summary}\npaths: ${n.paths.join(', ')}\ntags: ${JSON.stringify(n.tags)}  data: ${JSON.stringify(n.data || [])}`);
    if (n._hints) for (const [k, v] of Object.entries(n._hints)) say(`hint.${k}: ${typeof v === 'string' ? v : JSON.stringify(v)}`);
    const ways = (n.routes || []).filter((r) => r.method !== 'PAGE'), screens = (n.routes || []).filter((r) => r.method === 'PAGE');
    if (ways.length) say('routes:\n' + ways.map((r) => `  "${r.method} ${r.path}" [${r.method === 'TOOL' ? 'called by a model' : r.access || 'unknown'}]${r.file ? '  ' + r.file + (r.line ? ':' + r.line : '') : ''}${r.takes ? '  takes ' + r.takes : ''}${r.guards ? '  checks seen: ' + Object.entries(r.guards).map(([k, v]) => `${k}@${v}`).join(' ') : ''}${(r.triggers || []).length ? '  calls ' + r.triggers.map((t) => (t.type === 'function' ? t.target + '()' : t.target)).join(', ') : ''}`).join('\n'));
    if (screens.length) say('screens: ' + screens.map((r) => r.path).join(', '));
    const mine = (p.agents || []).filter((a) => a.node === n.id); if (mine.length) say('agents and model calls: ' + mine.map((a) => `${a.id} (${a.file}:${a.line})`).join(', ') + `\n  Details: node ${SELF} brief agents`);
    if ((n.actions || []).length) say('buttons and forms:\n' + n.actions.map((a) => `  "${a.label}" (${a.kind}, ${a.file}:${a.line}) -> ${a.does}`).join('\n'));
    if ((n.tables || []).length) say('tables: ' + n.tables.map((t) => `${t.name}(${t.fields.map((f) => f.name + (f.personal ? '*' : f.secret ? '!' : '')).join(', ')})`).join('; ') + '\n  * = guessed personal data, ! = guessed credential. Confirm both.');
    if ((n.shapes || []).length) say('shapes: ' + n.shapes.map((t) => `${t.name}(${t.fields.map((f) => f.name + (f.personal ? '*' : f.secret ? '!' : '')).join(', ')})`).join('; '));
    say('\nFiles (most important first). Read the first 2-3, not all:');
    for (const f of n.files) say(`  ${f.path} (${f.loc} lines)${f.symbols?.length ? '  ' + f.symbols.map((x) => x.name).join(', ') : ''}`);
    if (!n.files.length) {
      // an outside service or a database has no files of its own: point at the files that import its package, or the parts linked to it
      const pk = new Set(n._hints?.packages || []); const first = (id) => p.nodes.find((x) => x.id === id)?.files?.[0]?.path;
      const used = [...new Set([...(s?.files || []).filter((f) => (f.packages || []).some((x) => pk.has(x))).map((f) => f.path), ...p.links.filter((l) => l.to === n.id || l.from === n.id).map((l) => first(l.to === n.id ? l.from : l.to))].filter(Boolean))].slice(0, 5);
      say(used.length ? `  It has no files of its own. It is used from: ${used.join(', ')}` : '  It has no files of its own.');
    }
    const nm = (id) => p.nodes.find((x) => x.id === id)?.name || id;
    say('\nLinks out: ' + (p.links.filter((l) => l.from === n.id).map((l) => `${l.kind} ${l.to} (${nm(l.to)})`).join('; ') || 'none'));
    say('Links in:  ' + (p.links.filter((l) => l.to === n.id).map((l) => `${l.from} (${nm(l.from)}) ${l.kind}`).join('; ') || 'none'));
  },
  set() {
    const p = passport(); const [where, ...rest] = pos; if (!where) die('usage: set <path> <value>');
    const [obj, key] = locate(p, where); obj[key] = parseVal(rest.join(' ')); save(P_PASS, p); say(`set ${where}`);
  },
  add() {
    const p = passport(); const [where, ...rest] = pos; if (!where) die('usage: add <array-path> <json-or-string>');
    const [obj, key] = locate(p, where); if (obj[key] === undefined) obj[key] = [];
    if (!Array.isArray(obj[key])) die(`${where} is not an array`);
    const item = parseVal(rest.join(' ')); obj[key].push(item); save(P_PASS, p); const label = item && typeof item === 'object' ? item.id || item.name || item.title || item.ask : null; say(`added ${label ? JSON.stringify(String(label).slice(0, 60)) + ' ' : ''}to ${where} (${obj[key].length} items)`);
  },
  rm() {
    const p = passport(); const where = pos[0]; if (!where) die('usage: rm <path>');
    const [obj, key] = locate(p, where);
    const removed = Array.isArray(obj) ? obj.splice(key, 1)[0] : (() => { const v = obj[key]; delete obj[key]; return v; })();
    if (obj === p.nodes && removed?.id) { for (const g of p.agents || []) if (g.node === removed.id) delete g.node; for (const q of p.questions || []) if (q.about === removed.id) delete q.about; const before = p.links.length; p.links = p.links.filter((l) => l.from !== removed.id && l.to !== removed.id); for (const f of p.flows) f.steps = f.steps.filter((s) => s.node !== removed.id); for (const e of p.onboarding?.env || []) if (e.usedBy) e.usedBy = e.usedBy.filter((x) => x !== removed.id); for (const n of p.nodes) for (const act of [...(n.actions || []), ...(n.routes || [])]) for (const t of act.triggers || []) if (t.node === removed.id) delete t.node; say(`also removed ${before - p.links.length} links that touched ${removed.id}`); }
    save(P_PASS, p); say(`removed ${where}${Array.isArray(obj) && /\.\d+$/.test(where) && key < obj.length ? `. The items after it moved up by one: what was ${where.replace(/\d+$/, String(key + 1))} is now ${where}` : ''}`);
  },
  link() {
    const p = passport(); const [from, to, kind = 'calls', ...label] = pos; if (!from || !to) die('usage: link <from-id> <to-id> [kind] [label]');
    for (const id of [from, to]) if (!p.nodes.some((n) => n.id === id)) die(`no node "${id}"`);
    if (!STANDARD.linkKinds.includes(kind)) die(`kind must be one of: ${STANDARD.linkKinds.join(', ')}`);
    const cur = p.links.find((l) => l.from === from && l.to === to);
    const data = flags.data ? String(flags.data).split(',').map((x) => x.trim()).filter(Boolean) : null;
    if (cur) { cur.kind = kind; if (label.length) cur.label = label.join(' '); if (data) cur.data = data; } else p.links.push({ from, to, kind, ...(label.length ? { label: label.join(' ') } : {}), ...(data ? { data } : {}), weight: 1 });
    save(P_PASS, p); say(`${cur ? 'updated' : 'added'} link ${from} -> ${to} (${kind})`);
  },
  seed() {
    // seed <number>: add one flow seed to the passport. Its nodes, code anchors and field names are filled in; its words are TODO.
    const p = passport(); const seeds = flowSeeds(p); const n = Number(pos[0]);
    if (!seeds.length) die('no flow seeds for this passport. Write the flows by hand: references/passport-spec.md#flows');
    if (!Number.isInteger(n) || n < 1 || n > seeds.length) die(`usage: seed <number>   (1 to ${seeds.length}. List them with \`brief flows\`)`);
    const flow = seedToFlow(seeds[n - 1], new Set(p.flows.map((f) => f.id))); p.flows.push(flow); save(P_PASS, p);
    say(`added flow "${flow.id}" with ${flow.steps.length} steps. Write flows.${flow.id}.name, flows.${flow.id}.summary and flows.${flow.id}.steps.<0-${flow.steps.length - 1}>.note`);
  },
  access() {
    // access <node-id> "<METHOD path>"|* <public|signed-in|role|key> [note]
    const p = passport(); const [id, which, level, ...note] = pos; const n = p.nodes.find((x) => x.id === id);
    if (!n || !which || !level) die('usage: access <node-id> "<METHOD path>"|* <' + STANDARD.access.join('|') + '> [note]');
    if (!STANDARD.access.includes(level)) die(`access must be one of: ${STANDARD.access.join(', ')}`);
    const hit = (n.routes || []).filter((r) => which === '*' || `${r.method} ${r.path}` === which || r.path === which);
    if (!hit.length) die(`no route "${which}" on ${id}. Routes: ${(n.routes || []).map((r) => `"${r.method} ${r.path}"`).join(', ') || 'none'}`);
    for (const r of hit) { r.access = level; if (note.length) r.note = note.join(' '); }
    save(P_PASS, p); say(`set access ${level} on ${hit.length} route${hit.length > 1 ? 's' : ''} of ${id}`);
  },
  merge() {
    const p = passport(); const [keep, gone] = pos; const a = p.nodes.find((n) => n.id === keep); const b = p.nodes.find((n) => n.id === gone);
    if (!a || !b) die('usage: merge <keep-id> <remove-id>   (both must be node ids)');
    a.paths = [...new Set([...a.paths, ...b.paths])]; a.loc = (a.loc || 0) + (b.loc || 0); a.fileCount = (a.fileCount || 0) + (b.fileCount || 0);
    a.files = [...a.files, ...b.files].sort((x, y) => y.loc - x.loc).slice(0, 16); a.tags = [...new Set([...a.tags, ...b.tags])];
    for (const k of ['routes', 'tables', 'actions', 'data']) a[k] = [...(a[k] || []), ...(b[k] || [])];
    if (a.shapes || b.shapes) a.shapes = [...(a.shapes || []), ...(b.shapes || [])];
    if (a.people || b.people) { const t = new Map(); for (const x of [...(a.people || []), ...(b.people || [])]) { const e = t.get(x.name) || { name: x.name, commits: 0, last: '' }; e.commits += x.commits || 0; if ((x.last || '') > e.last) e.last = x.last; t.set(x.name, e); } a.people = [...t.values()].sort((x, y) => y.commits - x.commits).slice(0, 3); }
    if (a.owners || b.owners) a.owners = [...new Set([...(a.owners || []), ...(b.owners || [])])].slice(0, 3);
    for (const g of p.agents || []) if (g.node === gone) g.node = keep;
    for (const q of p.questions || []) if (q.about === gone) q.about = keep;
    a.does = [...(a.does || []), ...(b.does || [])].filter((d, i, all) => !/^TODO/.test(d) || all.findIndex((x) => /^TODO/.test(x)) === i).slice(0, 6);
    const swap = (id) => (id === gone ? keep : id);
    for (const n of p.nodes) for (const act of [...(n.actions || []), ...(n.routes || [])]) for (const t of act.triggers || []) if (t.node) t.node = swap(t.node);
    for (const e of p.onboarding?.env || []) if (e.usedBy) e.usedBy = [...new Set(e.usedBy.map(swap))];
    const map = new Map();
    for (const l of p.links) { const f = l.from === gone ? keep : l.from; const t = l.to === gone ? keep : l.to; if (f === t) continue; const k = f + '>' + t; if (map.has(k)) map.get(k).weight = (map.get(k).weight || 1) + (l.weight || 1); else map.set(k, { ...l, from: f, to: t }); }
    p.links = [...map.values()]; p.nodes = p.nodes.filter((n) => n.id !== gone);
    for (const f of p.flows) for (const s of f.steps) if (s.node === gone) s.node = keep;
    save(P_PASS, p); say(`merged ${gone} into ${keep}`);
  },
  apply() {
    // one JSON file, many edits: {"merge":[[keep,remove]],"rm":[paths],"seed":[numbers],"set":{path:value},"add":{path:[items]},"link":[[from,to,kind,label]]}
    const file = pos[0]; if (!file) die('usage: apply <patch.json>');
    let patch; try { patch = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { die(`${file} is not valid JSON: ${e.message}`); }
    const run = (name, argv) => { pos.length = 0; pos.push(...argv); commands[name](); };
    for (const m of patch.merge || []) run('merge', m);
    for (const r of patch.rm || []) run('rm', [r]);
    for (const n of patch.seed || []) run('seed', [String(n)]);
    for (const [k, v] of Object.entries(patch.set || {})) run('set', [k, JSON.stringify(v)]);
    for (const [k, items] of Object.entries(patch.add || {})) for (const it of [].concat(items)) run('add', [k, JSON.stringify(it)]);
    for (const l of patch.link || []) { if (Array.isArray(l)) { flags.data = null; run('link', l); } else { flags.data = (l.data || []).join(','); run('link', [l.from, l.to, l.kind || 'calls', ...(l.label ? [l.label] : [])]); } }
    flags.data = null;
    for (const a of patch.access || []) run('access', a);
    say(`\nApplied ${file}. Next: node ${SELF} validate`);
  },
  packets() {
    // packets: one file per part, policy, flow and agent that still has a TODO. packets --check: the statements that cite lines, for a second reader.
    const p = passport(); const dir = path.join(OUT, 'packets'), replies = path.join(OUT, 'replies');
    const replyFile = (name) => posix(path.relative(ROOT, path.join(replies, name + '.json')));
    const brief = (kind, id) => capture(() => { const keep = [...pos]; pos.length = 0; pos.push(...(kind === 'policy' ? ['policy', id] : [id])); try { commands.brief(); } finally { pos.length = 0; pos.push(...keep); } });
    const list = flags.check ? checkPackets(p, ROOT, { replyFile }) : workPackets(p, { brief, replyFile, root: ROOT, middleware: middlewareOf(fs.existsSync(P_SCAN) ? load(P_SCAN, 'scan') : null) });
    const waiting = fs.existsSync(replies) ? fs.readdirSync(replies).filter((f) => f.endsWith('.json') && fs.existsSync(path.join(dir, f.slice(0, -5) + '.md'))).map((f) => f.slice(0, -5)) : [];
    if (waiting.length) die(`${waiting.length === 1 ? 'one reply has' : waiting.length + ' replies have'} not been read yet: ${waiting.slice(0, 5).join(', ')}${waiting.length > 5 ? ', and more' : ''}. New packets would replace the ones they answer. Run \`node ${SELF} collect\` first (\`collect --self\` for check packets you answered yourself).`);
    for (const d of [dir, replies]) fs.rmSync(d, { recursive: true, force: true }); // what is left in replies/ answers no packet
    const lead = Object.entries(leftForLead(p)).map(([k, n]) => `${k} (${n})`).join(', ');
    if (!list.length) { say(flags.check ? (claims(p, ROOT).length ? 'Every statement that cites lines already has a verdict.' : 'No statement in the passport cites a line yet, so there is nothing to check.') : `No part, policy, flow or agent has a TODO left, so there is nothing to hand out.${lead ? ` Left for you: ${lead}.` : ''}`); return; }
    fs.mkdirSync(dir, { recursive: true }); fs.mkdirSync(replies, { recursive: true });
    for (const k of list) fs.writeFileSync(path.join(dir, k.name + '.md'), k.text);
    const WORD = { part: ['part', 'parts'], policy: ['policy', 'policies'], flow: ['flow', 'flows'], agent: ['agent', 'agents'] }; const count = {}; for (const k of list) count[k.kind] = (count[k.kind] || 0) + 1;
    if (flags.check) {
      { const held = list.reduce((n, k) => n + k.ids.length, 0); say(`Wrote ${list.length} check packet${list.length > 1 ? 's' : ''} to ${rel(dir)}/, holding ${held === 1 ? 'one statement that cites lines' : held + ' statements that cite lines'}.`); }
      say('Give each one to a helper that did not write the statements: "Read <packet file> and do what it says."');
      say('With no helpers, do them yourself last, judge only from the lines shown, and collect with --self so the map says the writer checked its own work.');
    } else {
      say(`Wrote ${list.length} packet${list.length > 1 ? 's' : ''} to ${rel(dir)}/: ${Object.entries(count).map(([k, n]) => `${n} ${WORD[k][n > 1 ? 1 : 0]}`).join(', ')}.`);
      say('Each packet is one piece of work: it says what to read, what to write and where to put the reply.');
      say('With helpers: give each one up to five packets and this line: "Read <packet file> and do what it says." Use your cheapest model.');
      say('With no helpers: do them yourself, one at a time.');
      if (lead) say(`Not in any packet, so yours: ${lead}.`);
    }
    say(`Then: node ${SELF} collect${flags.check ? '        (collect --self when you answered them yourself)' : ''}`);
  },
  collect() {
    // read the helpers' replies. Apply what stays inside its own packet, say which packets have no reply, and record the second reader's verdicts.
    const p = passport(); const dir = path.join(OUT, 'packets'), replies = path.join(OUT, 'replies');
    const names = fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.endsWith('.md')).map((f) => f.slice(0, -3)).sort((a, b) => a.localeCompare(b, 'en', { numeric: true })) : [];
    if (!names.length) die(`no packets in ${rel(dir)}. Run \`node ${SELF} packets\` first.`);
    const open = new Map(units(p).map((u) => [u.name, u])); const known = new Set(claims(p, ROOT).map((c) => c.id));
    const done = [], missing = [], notes = [], touched = []; const verdicts = { ...(p.review?.verdicts || {}) }; let checked = false;
    for (const name of names) {
      const file = path.join(replies, name + '.json');
      if (!fs.existsSync(file)) { missing.push(name); continue; }
      let reply; try { reply = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { notes.push(`${name}: the reply is not valid JSON (${e.message}). Fix the file and run collect again.`); continue; }
      if (name.startsWith('check-')) {
        checked = true;
        for (const [id, v] of Object.entries(reply?.verdicts || {})) {
          if (!known.has(id)) notes.push(`${name}: "${id}" is not a statement in this passport. Ignored.`);
          else if (!STANDARD.verdicts.includes(v?.verdict)) notes.push(`${name}: ${id} has no verdict. Use one of: ${STANDARD.verdicts.join(', ')}.`);
          else if (v.verdict !== 'supported' && !(typeof v.note === 'string' && v.note.trim())) notes.push(`${name}: ${id} is ${v.verdict} and needs a one-sentence note. Not recorded.`);
          else verdicts[id] = { verdict: v.verdict, ...(typeof v.note === 'string' && v.note.trim() ? { note: v.note.trim().slice(0, 300) } : {}), ...(flags.self ? { self: true } : {}) };
        }
      } else {
        const u = open.get(name);
        if (!u) notes.push(`${name}: nothing was left to fill in for this packet, so its reply was not used.`);
        else {
          touched.push({ part: `nodes[${u.id}]`, policy: `policies.${u.id}`, flow: `flows[${u.id}]`, agent: `agents[${u.id}]` }[u.kind]);
          for (const k of Object.keys(reply || {})) if (k !== 'set') notes.push(`${name}: ignored "${k}". A reply holds "set" and nothing else.`);
          for (const [k, v] of Object.entries(reply?.set || {})) {
            if (!u.allow.test(k)) notes.push(`${name}: ignored "${k}". A reply may only fill in its own packet.`);
            else if (hasTodo(v)) notes.push(`${name}: "${k}" still says TODO. Not applied.`);
            else if (['policy', 'flow'].includes(u.kind) && (!v || typeof v !== 'object' || Array.isArray(v))) notes.push(`${name}: "${k}" must be an object, as in the packet. Not applied.`);
            else { const bad = soft(() => { const [obj, key] = locate(p, k); obj[key] = u.kind === 'flow' ? { ...v, id: u.id } : v; }); if (bad) notes.push(`${name}: ${bad}`); }
          }
        }
      }
      done.push(name); fs.rmSync(file); fs.rmSync(path.join(dir, name + '.md'));
    }
    // a verdict belongs to one statement and the lines under it: when either has changed, the verdict is dropped
    const now = new Set(claims(p, ROOT).map((c) => c.id));
    if (checked || p.review) p.review = { at: checked ? new Date().toISOString().slice(0, 10) : p.review.at, verdicts: Object.fromEntries(Object.entries(verdicts).filter(([id]) => now.has(id))) };
    save(P_PASS, p);
    const strays = fs.existsSync(replies) ? fs.readdirSync(replies).filter((f) => f.endsWith('.json') && !names.includes(f.slice(0, -5))) : [];
    for (const d of [dir, replies]) if (fs.existsSync(d) && !fs.readdirSync(d).length) fs.rmdirSync(d);
    say(`Read ${done.length} repl${done.length === 1 ? 'y' : 'ies'}${done.length ? ': ' + done.join(', ') : ''}.`);
    if (missing.length) say(`No reply for ${missing.length} packet${missing.length > 1 ? 's' : ''}: ${missing.join(', ')}. A packet with no reply is not done.`);
    for (const f of strays) notes.push(`${f} matches no packet, so it was not read.`);
    for (const n of notes) say('note   ' + n);
    for (const e of validate(p, { root: ROOT }).errors) if (touched.some((t) => e.path === t || e.path.startsWith(t + '.') || e.path.startsWith(t + '['))) say(`ERROR  ${e.path}: ${e.msg}`);
    const left = units(p), lead = Object.entries(leftForLead(p)).map(([k, n]) => `${k} (${n})`).join(', ');
    if (!checked || left.length) say(left.length ? `\n${left.length} still ${left.length === 1 ? 'has' : 'have'} a TODO: ${left.map((u) => u.name).join(', ')}. Run \`node ${SELF} packets\` again for what is left.` : '\nEvery part, policy, flow and agent is filled in.');
    if (lead && !checked) say(`Yours to write: ${lead}. See: node ${SELF} status`);
    if (checked) secondCheck(p);
  },
  stale() {
    // has the code moved on since the map was read? Exit code 1 when it has, so a pipeline can ask the same question.
    const p = passport(); const st = staleness(p, ROOT);
    if (!st.known) { say(`Cannot tell whether the map is up to date: ${st.why}.`); return; }
    if (flags.done) { p.repo.commit = st.head || p.repo.commit; p.repo.generatedAt = new Date().toISOString().slice(0, 10); save(P_PASS, p); say(`Recorded: the map matches commit ${p.repo.commit}, read today.${st.files.length && st.head === st.from ? ' Changes that are not committed will still show as changed until they are.' : ''}`); return; }
    const when = `commit ${st.from}${p.repo.generatedAt ? ' on ' + p.repo.generatedAt : ''}`;
    if (!st.files.length) { say(`The map is up to date: no file differs from ${when}.`); return; }
    say(`The map was read from ${when}. ${st.files.length} file${st.files.length > 1 ? 's differ' : ' differs'} from that commit now${st.head && st.head !== st.from ? ` (the code is at ${st.head})` : ' (changes that are not committed)'}.`);
    const few = (list, n = 4) => list.slice(0, n).join(', ') + (list.length > n ? `, and ${list.length - n} more` : '');
    if (st.parts.length) { const w = Math.max(...st.parts.map((x) => x.id.length)); say(`\nParts with changed files (${st.parts.length} of ${p.nodes.length}). Read each again with \`brief <id>\` and correct what it says:`); for (const x of st.parts) say(`  ${x.id.padEnd(w)}  ${few(x.files)}`); }
    if (st.statements.length) { say(`\nStatements that cite a changed file (${st.statements.length}). Open the lines and check that each still holds:`); for (const x of st.statements) say(`  ${x.where}  ${x.paths.join(', ')}`); }
    if (st.unplaced.length) say(`\nCode files in no part (${st.unplaced.length}): ${few(st.unplaced, 8)}. Add each to a part's paths, or add a part for them.`);
    const other = st.files.length - st.parts.reduce((n, x) => n + x.files.length, 0) - st.unplaced.length; if (other > 0) say(`\n${other} other file${other > 1 ? 's' : ''} changed that no part owns (documents, settings, lockfiles).`);
    say(`\nWhen the map is right again: run \`packets --check\` (it sends only the statements whose words or lines changed), then \`stale --done\` and \`render\`.`);
    process.exitCode = 1;
  },
  questions() {
    const p = passport(); const qs = p.questions || [];
    if (!qs.length) { say(`No questions for the owners yet. Add one with: node ${SELF} add questions '{"ask":"Why ...?","about":"<node-id>"}'`); return; }
    const open = qs.filter((q) => !q.answer).length;
    say(`${qs.length} question${qs.length === 1 ? '' : 's'} for the owners, ${open} open.\n`);
    qs.forEach((q, i) => {
      say(`${String(i + 1).padStart(2)}. ${q.answer ? 'answered' : 'open    '}  ${q.ask}`);
      const where = [q.about, q.at ? q.at.path + (q.at.line ? ':' + q.at.line : '') : ''].filter(Boolean).join('  '); if (where) say(`              ${where}`);
      if (q.answer) say(`              ${q.answer}${q.by || q.on ? `  (${[q.by, q.on].filter(Boolean).join(', ')})` : ''}`);
    });
    if (open) say(`\nOnly a person who owns the code can answer these. Record their words:  node ${SELF} answer <number> "<their answer>" --by "<their name>"`);
  },
  answer() {
    const p = passport(); const [n, ...rest] = pos; const q = (p.questions || [])[+n - 1]; const text = rest.join(' ').trim();
    if (!q || !text) die(`usage: answer <number> "<answer>" [--by "<name>"]. The numbers are listed by: node ${SELF} questions`);
    q.answer = text; if (typeof flags.by === 'string') q.by = flags.by; else delete q.by; q.on = new Date().toISOString().slice(0, 10);
    save(P_PASS, p); say(`Recorded the answer to question ${n}.`);
  },
  validate() {
    const p = passport(); const res = report(p);
    say(`\n${res.errors.length} errors, ${res.warnings.length} warnings, ${res.todos.length} TODOs.`);
    if (res.todos.length) say(`Run \`node ${SELF} status\` to list the TODOs.`);
    if (res.errors.length || (res.todos.length && !flags['allow-todo'])) process.exit(1);
    say('Passport is valid.');
  },
  render() {
    const p = passport(); const res = report(p, { quiet: true });
    if (res.errors.length) { report(p); die(`fix the ${res.errors.length} errors above, then render again.`); }
    if (res.todos.length && !flags['allow-todo']) die(`${res.todos.length} TODOs are left. Run \`node ${SELF} status\`, or pass --allow-todo to render a draft map.`);
    if (!flags['allow-todo'] && /draft/.test(p.repo.generatedBy || '')) { p.repo.generatedBy = `r3po ${STANDARD.version}`; save(P_PASS, p); }
    // worked out now, from the code as it is: where the second check stands, and what has changed since the map was read
    const review = reviewOf(p, ROOT); const st = staleness(p, ROOT);
    const stale = st.known && st.files.length ? { from: st.from, head: st.head, files: st.files.length, parts: Object.fromEntries(st.parts.map((x) => [x.id, x.files])), statements: st.statements.map((x) => x.where), unplaced: st.unplaced } : null;
    const docs = buildDocs(p, { review, stale }); const html = renderHtml(p, { offline: !!flags.offline, docs, root: ROOT, review, stale });
    fs.writeFileSync(path.join(OUT, 'map.html'), html);
    for (const d of docs) { const f = path.join(OUT, d.file); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, d.md); }
    say(`Wrote ${path.relative(process.cwd(), path.join(OUT, 'map.html'))} (${Math.round(html.length / 1024)} KB) and ${docs.length} documents: ${docs.map((d) => d.file).join(', ')}`);
    for (const w of res.warnings.slice(0, 8)) say(`warn   ${w.path}: ${w.msg}`);
    if (stale) say(`note   ${stale.files} file${stale.files > 1 ? 's differ' : ' differs'} from commit ${stale.from}, which the map was read from. The map says so. See: node ${SELF} stale`);
    if (review.total && review.total === review.unchecked && !flags['allow-todo']) say(`note   No second check was run. The map says so. To run one: node ${SELF} packets --check`);
  },
  auto() { flags.force = true; flags['allow-todo'] = true; commands.draft(); commands.render(); say('This is an unreviewed draft map. Have an agent follow SKILL.md to complete it.'); },
  init() {
    const skillDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
    const which = (flags.agent || 'all').split(',');
    const base = flags.global ? os.homedir() : ROOT;
    const targets = new Set();
    for (const a of which) {
      if (['claude', 'all'].includes(a)) targets.add('.claude/skills/r3po');
      if (['codex', 'cursor', 'antigravity', 'gemini', 'grok', 'all'].includes(a)) targets.add('.agents/skills/r3po');
    }
    if (!targets.size) die('unknown --agent. Use claude, codex, cursor, antigravity or all.');
    for (const t of targets) { const dest = path.join(base, t); if (path.resolve(dest) === skillDir) continue; fs.rmSync(dest, { recursive: true, force: true }); fs.cpSync(skillDir, dest, { recursive: true }); say(`Installed skill at ${path.relative(process.cwd(), dest) || dest}`); }
    say('\nAsk your agent: "Use the r3po skill to map this repo."');
  },
  standard() { say(JSON.stringify(STANDARD, null, 2)); },
  help() {
    say(`R3po ${STANDARD.version}: a standard passport and 3D map for any repo.

  draft [--no-people]   Scan the repo and write .r3po/passport.json with TODOs. --no-people leaves names from the commit history out
  status [--all]     List what is left to fill in
  brief [node-id]    Compact context for the repo or one node
  brief policy <id>  Evidence for one policy. For auth, authz and tenancy: every way in and the checks seen in it
  brief flows        Paths the scanner could follow from a button or a way in, as candidate flows
  brief agents       Agents and model calls: where each is defined, what it is told, its tools, and the three questions to answer
  seed <number>      Add one of those paths as a flow, with its code anchors filled in
  set <path> <val>   Set a field, e.g. set nodes.exp-app.summary "Renders the dashboard"
  add <path> <json>  Append to an array, e.g. add flows '{"id":"signup",...}'
  rm <path>          Remove a field or array item (removing a node removes its links)
  apply <patch.json> Many edits from one file: {merge, rm, seed, set, add, link, access}
  packets            Write one work packet for each open part, check, flow and agent to .r3po/packets/
  collect [--self]   Read the replies in .r3po/replies/, apply the good ones and say what is left. --self marks verdicts the writer gave to its own statements
  packets --check    Write check packets: each statement that cites lines, with those lines, for a second reader
  questions          List the questions for the owners
  answer <n> "<text>" [--by <name>]   Record what an owner said
  stale [--done]     Say what changed in the code since the map was read. --done records that the map is right again
  access <node> "<METHOD path>"|* <public|signed-in|role|key> [note]   Who can call a route
  link <a> <b> [kind] [label] [--data email,name]   Add or update a link
  merge <keep> <remove>         Merge two nodes
  validate           Check the passport against the standard
  render [--offline] [--allow-todo]   Write .r3po/map.html, .r3po/R3PO.md and .r3po/docs/
  auto               draft + render in one step (unreviewed draft map)
  init [--agent claude|codex|cursor|antigravity|all] [--global]   Install the skill
  scan               Only write .r3po/scan.json
  standard           Print the standard (layers, kinds, tags, policies)

Options: --root <dir>  repo to map (default: current directory)`);
  },
};

if (!cmd || !commands[cmd]) { commands.help(); process.exit(cmd ? 1 : 0); }
commands[cmd]();
