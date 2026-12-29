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

  // a line number that must fall inside a file: where a handler starts, where a check was seen, where a flow step happens
  const counts = new Map();
  const lineCount = (rel) => { if (!root || !isStr(rel)) return null; if (!counts.has(rel)) { try { counts.set(rel, fs.readFileSync(path.join(root, rel), 'utf8').split('\n').length); } catch { counts.set(rel, null); } } return counts.get(rel); };
  const lineIn = (rel, line, where) => { if (line == null) return; if (!Number.isInteger(line) || line < 1) return err(where, `must be a line number, got ${JSON.stringify(line)}`); const n = lineCount(rel); if (n != null && line > n) err(where, `line ${line} is outside ${rel} (${n} lines)`); };
  const guardIds = S.guards.map((g) => g.id);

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
    (n.routes || []).forEach((r, j) => {
      const rw = `${w}.routes[${r.method} ${r.path}]`;
      if (!isStr(r.method) || !isStr(r.path)) err(`${w}.routes[${j}]`, 'needs method and path'); if (r.access != null) oneOf(r.access, S.access, `${rw}.access`); if (r.file && !exists(r.file)) err(`${w}.routes[${j}].file`, `"${r.file}" does not exist in the repo`);
      else lineIn(r.file, r.line, `${rw}.line`);
      if (r.takes != null && !isStr(r.takes)) err(`${rw}.takes`, 'must be the name of a shape, such as "noteCreateSchema"');
      if (r.guards != null) { if (typeof r.guards !== 'object' || Array.isArray(r.guards)) err(`${rw}.guards`, 'must be an object of check -> line, such as {"session": 14}'); else for (const [k, v] of Object.entries(r.guards)) { if (!guardIds.includes(k)) err(`${rw}.guards`, `"${k}" is not allowed. Use one of: ${guardIds.join(', ')}`); else lineIn(r.file, v, `${rw}.guards.${k}`); } }
      (r.triggers || []).forEach((t) => { if (t.node && !nodes.some((x) => x.id === t.node)) err(`${rw}.triggers`, `"${t.node}" is not a node id`); });
    });
    const openRoutes = (n.routes || []).filter((r) => !['PAGE', 'TOOL'].includes(r.method) && (!r.access || r.access === 'unknown')).length;
    if (openRoutes) warn(`${w}.routes`, `${openRoutes} route${openRoutes > 1 ? 's have' : ' has'} access "unknown". Set each with: access ${n.id} "<METHOD path>" <${S.access.filter((a) => a !== 'unknown').join('|')}>`);
    (n.tables || []).forEach((t, j) => { if (!isStr(t.name)) err(`${w}.tables[${j}].name`, 'is required'); if (!Array.isArray(t.fields)) err(`${w}.tables[${t.name || j}].fields`, 'must be an array of {name, type?, personal?}'); if (t.file && !exists(t.file)) err(`${w}.tables[${j}].file`, `"${t.file}" does not exist in the repo`); });
    (n.shapes || []).forEach((t, j) => { if (!isStr(t.name)) err(`${w}.shapes[${j}].name`, 'is required'); if (!Array.isArray(t.fields)) err(`${w}.shapes[${t.name || j}].fields`, 'must be an array of {name, type?, personal?, secret?}'); if (t.file && !exists(t.file)) err(`${w}.shapes[${j}].file`, `"${t.file}" does not exist in the repo`); else lineIn(t.file, t.line, `${w}.shapes[${t.name || j}].line`); });
    (n.actions || []).forEach((a, j) => { if (a.fields != null && !(Array.isArray(a.fields) && a.fields.every((x) => typeof x === 'string'))) err(`${w}.actions[${a.label || j}].fields`, 'must be an array of input names, such as ["email", "password"]'); });
    (n.actions || []).forEach((a, j) => { if (!isStr(a.label)) err(`${w}.actions[${j}].label`, 'is required'); oneOf(a.kind, ['button', 'form', 'link', 'command'], `${w}.actions[${a.label || j}].kind`); if (a.file && !exists(a.file)) err(`${w}.actions[${j}].file`, `"${a.file}" does not exist in the repo`); (a.triggers || []).forEach((t) => { if (t.node && !ids.has(t.node) && !nodes.some((x) => x.id === t.node)) err(`${w}.actions[${a.label}].triggers`, `"${t.node}" is not a node id`); }); });
    (n.files || []).forEach((f, j) => {
      if (!isStr(f.path)) return err(`${w}.files[${j}].path`, 'is required');
      if (!exists(f.path)) err(`${w}.files[${j}].path`, `"${f.path}" does not exist in the repo`);
      if (f.symbols != null && !Array.isArray(f.symbols)) err(`${w}.files[${j}].symbols`, 'must be an array');
    });
  });
  for (const [l, c] of Object.entries(perLayer)) if (c > 12) warn(`nodes`, `layer "${l}" has ${c} nodes. Keep each layer at 12 or fewer so labels stay readable.`);
  const shapeNames = new Set(nodes.flatMap((n) => (n.shapes || []).map((t) => t.name)));
  for (const n of nodes) for (const x of [...(n.routes || []), ...(n.actions || [])]) if (isStr(x.takes) && !shapeNames.has(x.takes)) warn(`nodes[${n.id}]`, `"${x.label || x.method + ' ' + x.path}" takes "${x.takes}", but no part lists a shape with that name. Add the shape or remove "takes".`);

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
    f.steps.forEach((s, j) => {
      if (!ids.has(s.node)) err(`${w}.steps[${j}].node`, `"${s.node}" is not a node id`); if (!isStr(s.note)) err(`${w}.steps[${j}].note`, 'is required: one sentence on what happens here');
      if (s.at != null) { if (typeof s.at !== 'object' || !isStr(s.at.path)) err(`${w}.steps[${j}].at`, 'must be {path, line?}: the place in the code where this step happens'); else if (!exists(s.at.path)) err(`${w}.steps[${j}].at.path`, `"${s.at.path}" does not exist in the repo. A step must point at a real file.`); else lineIn(s.at.path, s.at.line, `${w}.steps[${j}].at.line`); }
      if (s.carries != null) { if (!Array.isArray(s.carries) || s.carries.some((x) => typeof x !== 'string')) err(`${w}.steps[${j}].carries`, 'must be an array of short names, such as ["email", "ticket body"]'); else { if (s.carries.length > 8) err(`${w}.steps[${j}].carries`, `has ${s.carries.length} items. Maximum is 8: name what matters.`); s.carries.forEach((x) => { if (x.length > 40) err(`${w}.steps[${j}].carries`, `"${x.slice(0, 20)}..." is ${x.length} characters. Maximum is 40.`); }); } }
    });
    if (!f.steps.some((s) => s.at)) warn(`${w}.steps`, 'no step points at code. Add "at": {"path", "line"} to the steps that happen in a file, so the tour can show the lines.');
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

  // agents: where a model is told what to do, and the three questions asked of each
  const place = (x, w) => { if (x == null) return; if (!isStr(x.path)) return err(`${w}.path`, 'is required'); if (!exists(x.path)) err(`${w}.path`, `"${x.path}" does not exist in the repo`); else lineIn(x.path, x.line, `${w}.line`); };
  const agentIds = new Set();
  (Array.isArray(p.agents) ? p.agents : p.agents == null ? [] : (err('agents', 'must be an array'), [])).forEach((a, i) => {
    const w = `agents[${a?.id || i}]`;
    if (!isStr(a.id) || !/^[a-z0-9][a-z0-9-]*$/.test(a.id)) err(`${w}.id`, 'must be lowercase letters, digits and hyphens'); else if (agentIds.has(a.id)) err(`${w}.id`, 'is used twice. Ids must be unique.'); agentIds.add(a.id);
    if (!isStr(a.name)) err(`${w}.name`, 'is required'); else if (a.name.length > 32) err(`${w}.name`, `is ${a.name.length} characters. Maximum is 32.`);
    oneOf(a.kind, ['agent', 'call'], `${w}.kind`);
    if (!isStr(a.summary)) err(`${w}.summary`, 'is required'); else if (!isTodo(a.summary) && a.summary.length > 360) err(`${w}.summary`, `is ${a.summary.length} characters. Maximum is 360.`);
    if (a.node && !ids.has(a.node)) err(`${w}.node`, `"${a.node}" is not a node id`);
    place({ path: a.file, line: a.line }, w); place(a.prompt, `${w}.prompt`); if (a.limit != null) lineIn(a.file, a.limit, `${w}.limit`);
    for (const k of ['tools', 'handsOff']) if (a[k] != null && !(Array.isArray(a[k]) && a[k].every((x) => typeof x === 'string'))) err(`${w}.${k}`, 'must be an array of names');
    for (const q of S.exposure) {
      const v = a[q.id]; if (v == null) { err(`${w}.${q.id}`, `is missing. Every agent answers: ${q.question}`); continue; }
      if (!isTodo(v.answer)) oneOf(v.answer, ['yes', 'no', 'unknown'], `${w}.${q.id}.answer`);
      if (['yes', 'no'].includes(v.answer) && !isStr(v.note)) err(`${w}.${q.id}.note`, 'is required: one sentence naming what, so a reader can check it');
      if (isStr(v.note) && !isTodo(v.note) && v.note.length > 200) err(`${w}.${q.id}.note`, `is ${v.note.length} characters. Maximum is 200.`);
      place(v.at, `${w}.${q.id}.at`);
    }
  });
  (p.agentFiles || []).forEach((f, i) => { oneOf(f.kind, S.agentFileKinds.map((k) => k.id), `agentFiles[${i}].kind`); if (!isStr(f.name)) err(`agentFiles[${i}].name`, 'is required'); if (!exists(f.path)) err(`agentFiles[${i}].path`, `"${f.path}" does not exist in the repo`); });

  // questions for the owners: what the code cannot answer. An answer is optional: an open question is shown as open.
  (Array.isArray(p.questions) ? p.questions : p.questions == null ? [] : (err('questions', 'must be an array'), [])).forEach((q, i) => {
    const w = `questions[${i}]`;
    if (!isStr(q?.ask)) return err(`${w}.ask`, 'is required: the question, in one or two sentences');
    if (q.ask.length > 300) err(`${w}.ask`, `is ${q.ask.length} characters. Maximum is 300.`);
    if (q.about && !ids.has(q.about)) err(`${w}.about`, `"${q.about}" is not a node id`);
    place(q.at, `${w}.at`);
    for (const k of ['answer', 'by', 'on']) if (q[k] != null && typeof q[k] !== 'string') err(`${w}.${k}`, 'must be text');
    if (isStr(q.answer) && q.answer.length > 600) err(`${w}.answer`, `is ${q.answer.length} characters. Maximum is 600.`);
  });

  // who to ask, what was not read, and what a second reader said: written by the tool, checked for shape
  for (const n of nodes) { if (n.people != null && !(Array.isArray(n.people) && n.people.every((x) => isStr(x?.name)))) err(`nodes[${n.id}].people`, 'must be an array of {name, commits?, last?}'); if (n.owners != null && !(Array.isArray(n.owners) && n.owners.every(isStr))) err(`nodes[${n.id}].owners`, 'must be an array of names'); }
  if (p.coverage != null && (typeof p.coverage !== 'object' || !Number.isInteger(p.coverage.found) || !Number.isInteger(p.coverage.read))) err('coverage', 'must hold the numbers "found" and "read". It is written by `draft`.');
  if (p.review != null) { if (typeof p.review.verdicts !== 'object' || !p.review.verdicts) err('review.verdicts', 'must be an object. It is written by `collect`.'); else for (const [id, v] of Object.entries(p.review.verdicts)) { oneOf(v?.verdict, S.verdicts, `review.verdicts.${id}.verdict`); if (v?.self != null && v.self !== true) err(`review.verdicts.${id}.self`, 'must be true, or left out'); } }

  const todos = collectTodos(p);
  if ((sc.points || []).length < 2) todos.push({ path: 'scale.points', text: `Add at least 2 scale points (there ${(sc.points || []).length === 1 ? 'is 1' : 'are ' + (sc.points || []).length}). See references/scaling.md.` });
  if (!flows.length) todos.push({ path: 'flows', text: 'Add at least one flow: a user story that walks through 3-7 nodes in order. See references/passport-spec.md#flows.' });
  return { errors, warnings, todos };
}
