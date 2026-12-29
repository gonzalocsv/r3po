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
import { STANDARD, OLDER_VERSIONS } from './lib/catalog.mjs';

const args = process.argv.slice(2);
const flags = {}; const pos = [];
for (let i = 0; i < args.length; i++) {
  const a = args[i];
  if (a.startsWith('--')) { const k = a.slice(2); if (['root', 'agent', 'out', 'data'].includes(k)) flags[k] = args[++i]; else flags[k] = true; }
  else pos.push(a);
}
const cmd = pos.shift();
const ROOT = path.resolve(flags.root || process.cwd());
const OUT = path.join(ROOT, flags.out || '.r3po');
const P_SCAN = path.join(OUT, 'scan.json'); const P_PASS = path.join(OUT, 'passport.json');
const SELF = path.relative(process.cwd(), fileURLToPath(import.meta.url)) || 'r3po.mjs';
const say = (...s) => console.log(...s);
const die = (msg) => { console.error('error: ' + msg); process.exit(1); };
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
  if (!quiet) {
    for (const e of res.errors) say(`ERROR  ${e.path}: ${e.msg}`);
    for (const w of res.warnings) say(`warn   ${w.path}: ${w.msg}`);
  }
  return res;
}

const commands = {
  scan() {
    const s = scan(ROOT); save(P_SCAN, s);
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
    const order = ['repo', 'nodes', 'policies', 'flows', 'scale', 'onboarding', 'flags'];
    for (const g of order) if (groups[g]) { say(`${g} (${groups[g].length})`); for (const t of groups[g].slice(0, flags.all ? 999 : 12)) say(`  ${t.path}\n      ${t.text}`); if (!flags.all && groups[g].length > 12) say(`  ... ${groups[g].length - 12} more (use --all)`); }
    if (!res.todos.length && !res.errors.length) say(`Nothing left to fill in. Run: node ${SELF} render`);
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
    if (ways.length) say('routes:\n' + ways.map((r) => `  "${r.method} ${r.path}" [${r.access || 'unknown'}]${r.file ? '  ' + r.file + (r.line ? ':' + r.line : '') : ''}${r.takes ? '  takes ' + r.takes : ''}${r.guards ? '  checks seen: ' + Object.entries(r.guards).map(([k, v]) => `${k}@${v}`).join(' ') : ''}${(r.triggers || []).length ? '  calls ' + r.triggers.map((t) => (t.type === 'function' ? t.target + '()' : t.target)).join(', ') : ''}`).join('\n'));
    if (screens.length) say('screens: ' + screens.map((r) => r.path).join(', '));
    if ((n.actions || []).length) say('buttons and forms:\n' + n.actions.map((a) => `  "${a.label}" (${a.kind}, ${a.file}:${a.line}) -> ${a.does}`).join('\n'));
    if ((n.tables || []).length) say('tables: ' + n.tables.map((t) => `${t.name}(${t.fields.map((f) => f.name + (f.personal ? '*' : f.secret ? '!' : '')).join(', ')})`).join('; ') + '\n  * = guessed personal data, ! = guessed credential. Confirm both.');
    if ((n.shapes || []).length) say('shapes: ' + n.shapes.map((t) => `${t.name}(${t.fields.map((f) => f.name + (f.personal ? '*' : f.secret ? '!' : '')).join(', ')})`).join('; '));
    say('\nFiles (most important first). Read the first 2-3, not all:');
    for (const f of n.files) say(`  ${f.path} (${f.loc} lines)${f.symbols?.length ? '  ' + f.symbols.map((x) => x.name).join(', ') : ''}`);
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
    obj[key].push(parseVal(rest.join(' '))); save(P_PASS, p); say(`added to ${where} (${obj[key].length} items)`);
  },
  rm() {
    const p = passport(); const where = pos[0]; if (!where) die('usage: rm <path>');
    const [obj, key] = locate(p, where);
    const removed = Array.isArray(obj) ? obj.splice(key, 1)[0] : (() => { const v = obj[key]; delete obj[key]; return v; })();
    if (obj === p.nodes && removed?.id) { const before = p.links.length; p.links = p.links.filter((l) => l.from !== removed.id && l.to !== removed.id); for (const f of p.flows) f.steps = f.steps.filter((s) => s.node !== removed.id); for (const e of p.onboarding?.env || []) if (e.usedBy) e.usedBy = e.usedBy.filter((x) => x !== removed.id); for (const n of p.nodes) for (const act of [...(n.actions || []), ...(n.routes || [])]) for (const t of act.triggers || []) if (t.node === removed.id) delete t.node; say(`also removed ${before - p.links.length} links that touched ${removed.id}`); }
    save(P_PASS, p); say(`removed ${where}`);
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
    const docs = buildDocs(p); const html = renderHtml(p, { offline: !!flags.offline, docs, root: ROOT });
    fs.writeFileSync(path.join(OUT, 'map.html'), html);
    for (const d of docs) { const f = path.join(OUT, d.file); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, d.md); }
    say(`Wrote ${path.relative(process.cwd(), path.join(OUT, 'map.html'))} (${Math.round(html.length / 1024)} KB) and ${docs.length} documents: ${docs.map((d) => d.file).join(', ')}`);
    for (const w of res.warnings.slice(0, 8)) say(`warn   ${w.path}: ${w.msg}`);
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

  draft              Scan the repo and write .r3po/passport.json with TODOs
  status [--all]     List what is left to fill in
  brief [node-id]    Compact context for the repo or one node
  brief policy <id>  Evidence for one policy. For auth, authz and tenancy: every way in and the checks seen in it
  brief flows        Paths the scanner could follow from a button or a way in, as candidate flows
  seed <number>      Add one of those paths as a flow, with its code anchors filled in
  set <path> <val>   Set a field, e.g. set nodes.exp-app.summary "Renders the dashboard"
  add <path> <json>  Append to an array, e.g. add flows '{"id":"signup",...}'
  rm <path>          Remove a field or array item (removing a node removes its links)
  apply <patch.json> Many edits from one file: {merge, rm, seed, set, add, link, access}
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
