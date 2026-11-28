// Checks a passport against the standard. Messages say exactly what to fix,
// so an agent can loop: validate -> fix -> validate until clean.
import fs from 'node:fs';
import path from 'node:path';
import { STANDARD } from './catalog.mjs';

const isStr = (v) => typeof v === 'string' && v.trim().length > 0;
const isTodo = (v) => typeof v === 'string' && /^\s*TODO\b/.test(v);

export function collectTodos(obj, base = '', out = []) {
  if (Array.isArray(obj)) obj.forEach((v, i) => collectTodos(v, `${base}[${v && typeof v === 'object' && (v.id || v.name || v.path) ? (v.id || v.name || v.path) : i}]`, out));
  else if (obj && typeof obj === 'object') { for (const [k, v] of Object.entries(obj)) if (!k.startsWith('_')) collectTodos(v, base ? `${base}.${k}` : k, out); }
  else if (isTodo(obj)) out.push({ path: base, text: obj.replace(/^\s*TODO:?\s*/, '') });
  return out;
}

export function validate(p, { root = null } = {}) {
  const errors = []; const warnings = [];
  const err = (where, msg) => errors.push({ path: where, msg });
  const warn = (where, msg) => warnings.push({ path: where, msg });
  const S = STANDARD;
  const exists = (rel) => !root || !isStr(rel) || fs.existsSync(path.join(root, rel.replace(/\/\*\*?$/, '').replace(/\/$/, '')));
  const oneOf = (v, list, where) => { if (!list.includes(v)) err(where, `"${v}" is not allowed. Use one of: ${list.join(', ')}`); };
  const evidence = (list, where) => {
    if (list == null) return;
    if (!Array.isArray(list)) return err(where, 'must be an array of {path, line?, note?}');
    list.forEach((e, i) => {
      if (!e || !isStr(e.path)) return err(`${where}[${i}].path`, 'is required');
      if (!exists(e.path)) err(`${where}[${i}].path`, `"${e.path}" does not exist in the repo. Evidence must point at a real file.`);
      else if (root && e.line != null) { try { const n = fs.readFileSync(path.join(root, e.path), 'utf8').split('\n').length; if (!(e.line >= 1 && e.line <= n)) err(`${where}[${i}].line`, `line ${e.line} is outside ${e.path} (${n} lines)`); } catch { /* directory */ } }
    });
  };

  if (!p || typeof p !== 'object') return { errors: [{ path: '', msg: 'passport is not a JSON object' }], warnings, todos: [] };
  if (p.r3po !== S.version) err('r3po', `must be "${S.version}"`);

  // repo
  const r = p.repo || {};
  if (!isStr(r.name)) err('repo.name', 'is required');
  for (const k of ['oneLiner', 'purpose', 'audience']) if (!isStr(r[k])) err(`repo.${k}`, 'is required');
  if (isStr(r.oneLiner) && !isTodo(r.oneLiner) && r.oneLiner.length > 140) err('repo.oneLiner', `is ${r.oneLiner.length} characters. Maximum is 140.`);
  oneOf(r.status, S.statuses, 'repo.status');
  if (r.highlights != null) { if (!Array.isArray(r.highlights)) err('repo.highlights', 'must be an array of short sentences'); else { if (r.highlights.length > 6) err('repo.highlights', 'has more than 6 items'); r.highlights.forEach((x, i) => { if (typeof x !== 'string') err(`repo.highlights[${i}]`, 'must be a string'); else if (!isTodo(x) && x.length > 170) err(`repo.highlights[${i}]`, `is ${x.length} characters. Maximum is 170.`); }); } }

  // stack
  if (!Array.isArray(p.stack)) err('stack', 'must be an array');
  else p.stack.forEach((t, i) => { if (!isStr(t.name)) err(`stack[${i}].name`, 'is required'); oneOf(t.category, S.stackCategories, `stack[${t.name || i}].category`); });

  // nodes
  const layerIds = S.layers.map((l) => l.id);
  const ids = new Set();
  const nodes = Array.isArray(p.nodes) ? p.nodes : (err('nodes', 'must be an array'), []);
  if (nodes.length < 3) err('nodes', `has ${nodes.length} nodes. A map needs at least 3.`);
  if (nodes.length > 48) warn('nodes', `has ${nodes.length} nodes. Maps read best with 12-40. Merge small related nodes.`);
  const perLayer = {};
  nodes.forEach((n, i) => {
    const w = `nodes[${n.id || i}]`;
    if (!isStr(n.id) || !/^[a-z0-9][a-z0-9-]*$/.test(n.id)) err(`${w}.id`, 'must be lowercase letters, digits and hyphens');
    if (ids.has(n.id)) err(`${w}.id`, 'is used twice. Ids must be unique.');
    ids.add(n.id);
    if (!isStr(n.name)) err(`${w}.name`, 'is required'); else if (n.name.length > 32) err(`${w}.name`, `is ${n.name.length} characters. Maximum is 32 so the label fits on the map.`);
    oneOf(n.layer, layerIds, `${w}.layer`); oneOf(n.kind, S.kinds, `${w}.kind`);
    perLayer[n.layer] = (perLayer[n.layer] || 0) + 1;
    if (n.kind === 'datastore' && n.layer !== 'data') err(`${w}.layer`, 'a datastore belongs on the "data" layer');
    if ((n.kind === 'external') !== (n.layer === 'external')) err(`${w}.kind`, 'kind "external" and layer "external" always go together');
    if (!isStr(n.summary)) err(`${w}.summary`, 'is required');
    else if (!isTodo(n.summary)) { if (n.summary.length < 25) warn(`${w}.summary`, 'is very short. Say what this part does and why it exists.'); if (n.summary.length > 360) err(`${w}.summary`, `is ${n.summary.length} characters. Maximum is 360.`); }
    if (!Array.isArray(n.paths)) err(`${w}.paths`, 'must be an array'); else if (n.kind !== 'external' && n.kind !== 'datastore') { if (!n.paths.length) err(`${w}.paths`, 'needs at least one path'); n.paths.forEach((x, j) => { if (!exists(x)) err(`${w}.paths[${j}]`, `"${x}" does not exist in the repo`); }); }
    (n.tags || []).forEach((t) => oneOf(t, S.tags, `${w}.tags`));
    if (n.data != null && !Array.isArray(n.data)) err(`${w}.data`, 'must be an array of short strings like "email"');
    if (n.does != null) { if (!Array.isArray(n.does)) err(`${w}.does`, 'must be an array of short sentences'); else { if (n.does.length > 6) err(`${w}.does`, `has ${n.does.length} items. Maximum is 6.`); n.does.forEach((d, j) => { if (typeof d !== 'string') err(`${w}.does[${j}]`, 'must be a string'); else if (!isTodo(d) && d.length > 140) err(`${w}.does[${j}]`, `is ${d.length} characters. Maximum is 140.`); }); } }
    (n.routes || []).forEach((r, j) => { if (!isStr(r.method) || !isStr(r.path)) err(`${w}.routes[${j}]`, 'needs method and path'); if (r.access != null) oneOf(r.access, S.access, `${w}.routes[${r.method} ${r.path}].access`); if (r.file && !exists(r.file)) err(`${w}.routes[${j}].file`, `"${r.file}" does not exist in the repo`); });
    const openRoutes = (n.routes || []).filter((r) => !['PAGE'].includes(r.method) && (!r.access || r.access === 'unknown')).length;
    if (openRoutes) warn(`${w}.routes`, `${openRoutes} route${openRoutes > 1 ? 's have' : ' has'} access "unknown". Set each with: access ${n.id} "<METHOD path>" <${S.access.filter((a) => a !== 'unknown').join('|')}>`);
    (n.tables || []).forEach((t, j) => { if (!isStr(t.name)) err(`${w}.tables[${j}].name`, 'is required'); if (!Array.isArray(t.fields)) err(`${w}.tables[${t.name || j}].fields`, 'must be an array of {name, type?, personal?}'); if (t.file && !exists(t.file)) err(`${w}.tables[${j}].file`, `"${t.file}" does not exist in the repo`); });
    (n.actions || []).forEach((a, j) => { if (!isStr(a.label)) err(`${w}.actions[${j}].label`, 'is required'); oneOf(a.kind, ['button', 'form', 'link', 'command'], `${w}.actions[${a.label || j}].kind`); if (a.file && !exists(a.file)) err(`${w}.actions[${j}].file`, `"${a.file}" does not exist in the repo`); (a.triggers || []).forEach((t) => { if (t.node && !ids.has(t.node) && !nodes.some((x) => x.id === t.node)) err(`${w}.actions[${a.label}].triggers`, `"${t.node}" is not a node id`); }); });
    (n.files || []).forEach((f, j) => {
      if (!isStr(f.path)) return err(`${w}.files[${j}].path`, 'is required');
      if (!exists(f.path)) err(`${w}.files[${j}].path`, `"${f.path}" does not exist in the repo`);
      if (f.symbols != null && !Array.isArray(f.symbols)) err(`${w}.files[${j}].symbols`, 'must be an array');
    });
  });
  for (const [l, c] of Object.entries(perLayer)) if (c > 12) warn(`nodes`, `layer "${l}" has ${c} nodes. Keep each layer at 12 or fewer so labels stay readable.`);

  // links
  const seen = new Set(); const linked = new Set();
  (Array.isArray(p.links) ? p.links : (err('links', 'must be an array'), [])).forEach((l, i) => {
    const w = `links[${i}] (${l.from} -> ${l.to})`;
    if (!ids.has(l.from)) err(w, `from "${l.from}" is not a node id`);
    if (!ids.has(l.to)) err(w, `to "${l.to}" is not a node id`);
    if (l.from === l.to) err(w, 'a node cannot link to itself');
    oneOf(l.kind, S.linkKinds, `${w}.kind`);
    if (seen.has(l.from + '>' + l.to)) warn(w, 'duplicate link. Keep one per pair of nodes.');
    seen.add(l.from + '>' + l.to); linked.add(l.from); linked.add(l.to);
    if (l.data != null && !Array.isArray(l.data)) err(`${w}.data`, 'must be an array');
  });
  for (const n of nodes) if (!linked.has(n.id) && n.layer !== 'foundation') warn(`nodes[${n.id}]`, 'has no links. Connect it to what uses it, or remove it if it is dead code.');

  // policies
  const pol = p.policies || {};
  for (const def of S.policies) {
    const v = pol[def.id]; const w = `policies.${def.id}`;
    if (!v) { err(w, `is missing. Every passport answers all ${S.policies.length} policies.`); continue; }
    oneOf(v.level, S.levels, `${w}.level`);
    if (!isStr(v.answer)) err(`${w}.answer`, 'is required');
    else if (!isTodo(v.answer) && v.answer.length > 90) err(`${w}.answer`, `is ${v.answer.length} characters. Maximum is 90. Put the rest in "detail".`);
    evidence(v.evidence, `${w}.evidence`);
    if (['ok', 'attention', 'risk'].includes(v.level) && !(v.evidence || []).length && !['tests', 'delivery', 'deps'].includes(def.id) && !isTodo(v.answer)) warn(w, `level "${v.level}" has no evidence. Point at the file that proves it, or use level "unknown".`);
    (v.nodes || []).forEach((id) => { if (!ids.has(id)) err(`${w}.nodes`, `"${id}" is not a node id`); });
  }
  if (pol.tenancy) oneOf(pol.tenancy.model, ['single-tenant', 'multi-tenant', 'per-user', 'none', 'unknown'], 'policies.tenancy.model');
  for (const k of Object.keys(pol)) if (!S.policies.some((d) => d.id === k)) err(`policies.${k}`, 'is not a standard policy. Remove it, or put it in "flags".');

  // flows
  const flows = Array.isArray(p.flows) ? p.flows : (err('flows', 'must be an array'), []);
  flows.forEach((f, i) => {
    const w = `flows[${f.id || i}]`;
    if (!isStr(f.id)) err(`${w}.id`, 'is required'); if (!isStr(f.name)) err(`${w}.name`, 'is required');
    if (!Array.isArray(f.steps) || f.steps.length < 2) return err(`${w}.steps`, 'needs at least 2 steps');
    if (f.steps.length > 9) warn(`${w}.steps`, 'has more than 9 steps. Split it into two flows.');
    f.steps.forEach((s, j) => { if (!ids.has(s.node)) err(`${w}.steps[${j}].node`, `"${s.node}" is not a node id`); if (!isStr(s.note)) err(`${w}.steps[${j}].note`, 'is required: one sentence on what happens here'); });
  });

  // scale
  const sc = p.scale || {}; const areaIds = S.scaleAreas.map((a) => a.id);
  if (!isStr(sc.summary)) err('scale.summary', 'is required');
  (Array.isArray(sc.points) ? sc.points : (err('scale.points', 'must be an array'), [])).forEach((x, i) => {
    const w = `scale.points[${i}]`; oneOf(x.area, areaIds, `${w}.area`);
    for (const k of ['title', 'now', 'next']) if (!isStr(x[k])) err(`${w}.${k}`, 'is required');
    if (isStr(x.title) && x.title.length > 70) err(`${w}.title`, `is ${x.title.length} characters. Maximum is 70.`);
    if (x.node && !ids.has(x.node)) err(`${w}.node`, `"${x.node}" is not a node id`);
    evidence(x.evidence, `${w}.evidence`);
  });
  for (const d of p.documentation?.found || []) if (!exists(d.path)) err('documentation.found', `"${d.path}" does not exist in the repo`);

  // onboarding
  const o = p.onboarding || {};
  if (!Array.isArray(o.run) || !o.run.length) err('onboarding.run', 'needs at least one command');
  (o.env || []).forEach((e, i) => { if (!isStr(e.name)) err(`onboarding.env[${i}].name`, 'is required'); if (!isStr(e.purpose)) err(`onboarding.env[${e.name || i}].purpose`, 'is required'); (e.usedBy || []).forEach((id) => { if (!ids.has(id)) err(`onboarding.env[${e.name}].usedBy`, `"${id}" is not a node id`); }); });
  (o.firstRead || []).forEach((f, i) => { if (!exists(f.path)) err(`onboarding.firstRead[${i}].path`, `"${f.path}" does not exist in the repo`); });
  if (!(o.firstRead || []).length) warn('onboarding.firstRead', 'is empty. Name 3-5 files a new person should read first.');

  // flags
  (p.flags || []).forEach((f, i) => {
    const w = `flags[${i}]`;
    oneOf(f.severity, S.severities, `${w}.severity`);
    if (!isStr(f.title)) err(`${w}.title`, 'is required');
    if (f.node && !ids.has(f.node)) err(`${w}.node`, `"${f.node}" is not a node id`);
    evidence(f.evidence, `${w}.evidence`);
  });

  const todos = collectTodos(p);
  if ((sc.points || []).length < 2) todos.push({ path: 'scale.points', text: `Add at least 2 scale points (there ${(sc.points || []).length === 1 ? 'is 1' : 'are ' + (sc.points || []).length}). See references/scaling.md.` });
  if (!flows.length) todos.push({ path: 'flows', text: 'Add at least one flow: a user story that walks through 3-7 nodes in order. See references/passport-spec.md#flows.' });
  return { errors, warnings, todos };
}
