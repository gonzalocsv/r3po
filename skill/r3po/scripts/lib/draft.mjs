// Turns a scan into a draft passport: every deterministic field is filled,
// every field that needs judgment is a string starting with "TODO".
import { STANDARD, CODE_LANGS, NO_CALLER } from './catalog.mjs';
import { outliers } from './flows.mjs';

const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48) || 'root';
const MAX_PER_LAYER = 9;
const WRAPPERS = new Set(['src', 'app', 'apps', 'packages', 'lib', 'libs', 'services', 'server', 'client', 'web', 'backend', 'frontend', 'internal', 'pkg', 'cmd', 'modules', 'features', 'components']);

function groupFiles(files) {
  // group inside one layer by directory; go one level deeper through wrapper folders and big folders
  const keyAt = (p, depth) => { const seg = p.split('/'); return seg.length <= depth ? seg.slice(0, -1).join('/') : seg.slice(0, depth).join('/'); };
  let groups = new Map();
  const put = (k, f) => { if (!groups.has(k)) groups.set(k, []); groups.get(k).push(f); };
  for (const f of files) put(keyAt(f.path, 1), f);
  for (let depth = 2; depth <= 4; depth++) {
    const next = new Map();
    for (const [k, list] of groups) {
      const last = k.split('/').pop();
      const subs = new Set(list.map((f) => keyAt(f.path, depth)));
      const atDepth = k.split('/').length === depth - 1 && k !== '';
      const split = atDepth && subs.size >= 2 && (WRAPPERS.has(last) || list.length > 24) && groups.size + subs.size <= 40;
      for (const f of list) { const nk = split ? keyAt(f.path, depth) : k; if (!next.has(nk)) next.set(nk, []); next.get(nk).push(f); }
    }
    groups = next;
  }
  // name each group by the deepest folder all of its files share
  const commonDir = (list) => { let pre = list[0].path.split('/').slice(0, -1); for (const f of list) { const s = f.path.split('/').slice(0, -1); let i = 0; while (i < pre.length && i < s.length && pre[i] === s[i]) i++; pre = pre.slice(0, i); } return pre.slice(0, 4).join('/'); };
  const used = new Set();
  let arr = [...groups].map(([key, list]) => { let k = commonDir(list); if (k.length < key.length || used.has(k)) k = key; used.add(k); return { key: k, files: list, loc: list.reduce((n, f) => n + f.loc, 0) }; }).sort((a, b) => b.loc - a.loc);
  if (arr.length > MAX_PER_LAYER) {
    const rest = arr.slice(MAX_PER_LAYER - 1);
    arr = arr.slice(0, MAX_PER_LAYER - 1);
    arr.push({ key: '(other)', files: rest.flatMap((g) => g.files), loc: rest.reduce((n, g) => n + g.loc, 0), merged: rest.map((g) => g.key) });
  }
  return arr;
}

const prettyName = (key, layer) => {
  if (key === '(other)') return 'Other ' + layer;
  if (!key) return 'Root files';
  const seg = key.split('/').map((x) => x.replace(/^\((.*)\)$/, '$1').replace(/^\[+\.*(.*?)\]+$/, '$1').replace(/[-_]/g, ' '));
  const raw = key.split('/');
  const name = (raw.length === 1 || WRAPPERS.has(raw.at(-2)) || seg.at(-1).toLowerCase() === seg.at(-2).toLowerCase() ? seg.slice(-1) : seg.slice(-2)).join(' / ');
  return (name.charAt(0).toUpperCase() + name.slice(1)).slice(0, 32);
};

const dedupe = (routes) => { const seen = new Set(); return routes.filter((r) => { const k = r.method + ' ' + r.path; if (seen.has(k)) return false; seen.add(k); return true; }); };
// tables declared through an ORM win over the SQL migrations that repeat them
const pickTables = (files) => { const all = files.flatMap((f) => (f.tables || []).map((t) => ({ name: t.name, file: f.path, line: t.line, source: t.source, fields: t.fields }))); const orm = all.filter((t) => t.source === 'orm'); const seen = new Set(); return (orm.length ? orm : all).filter((t) => !seen.has(t.name.toLowerCase()) && seen.add(t.name.toLowerCase())).slice(0, 30).map(({ source, ...t }) => t); };
// shapes: named descriptions of data that travels, such as a request body
const pickShapes = (files) => { const seen = new Set(); return files.flatMap((f) => (f.shapes || []).map((s) => ({ name: s.name, file: f.path, line: s.line, ...(s.lib ? { lib: s.lib } : {}), fields: s.fields }))).filter((s) => !seen.has(s.name) && seen.add(s.name)).slice(0, 24); };
const pickActions = (files) => {
  const all = files.flatMap((f) => (f.actions || []).map((a) => ({ label: a.label, kind: a.kind, file: f.path, line: a.line, ...(a.handler ? { handler: a.handler } : {}), ...(a.fields ? { fields: a.fields } : {}), ...(a.takes ? { takes: a.takes } : {}), triggers: a.effects })));
  const strong = all.filter((a) => a.triggers.length);
  const weak = all.filter((a) => !a.triggers.length && !strong.some((b) => b.file === a.file && b.label === a.label));
  return [...strong, ...weak.slice(0, Math.max(0, 6 - strong.length))].slice(0, 16);
};
const segs = (p) => p.replace(/[?#].*$/, '').split('/').filter(Boolean);
const dyn = (x) => /^[:[{<$]/.test(x) || x === ':id';
const routeMatches = (route, target) => { const a = segs(route), b = segs(target); for (let i = 0; i < Math.max(a.length, b.length); i++) { if (a[i] && /^\[\[?\.\.\./.test(a[i])) return true; if (a[i] === undefined || b[i] === undefined) return false; if (a[i] !== b[i] && !dyn(a[i]) && !dyn(b[i])) return false; } return true; };
const sentence = (triggers) => { if (!triggers.length) return 'No call to the server was found in its handler.'; const parts = triggers.map((t) => t.type === 'api' ? `calls ${t.target}` : t.type === 'navigate' ? `goes to ${t.target}` : t.type === 'auth' ? `starts ${t.target}` : t.type === 'external' ? `calls ${t.target}` : `runs ${t.target}()`); const out = parts.join(', then '); return out.charAt(0).toUpperCase() + out.slice(1) + '.'; };

export function draft(scan) {
  const nodes = [];
  const fileNode = new Map();
  const ids = new Set();
  const uid = (base) => { let id = base, i = 2; while (ids.has(id)) id = base + '-' + i++; ids.add(id); return id; };
  const stackBy = (pred) => scan.stack.filter(pred);
  const pkgTech = new Map();
  for (const t of scan.stack) for (const p of t.packages || []) pkgTech.set(p, t);

  const traced = new Map(); // route in the passport -> what the scanner read in its handler
  // who to ask about a set of files: the people who changed them most in the last year, and the handles a CODEOWNERS file names
  const dirOf = (p) => (p.includes('/') ? p.slice(0, p.lastIndexOf('/')) : '');
  const peopleFor = (files) => { const tally = new Map(); for (const d of new Set(files.map((f) => dirOf(f.path)))) for (const [name, [n, last]] of Object.entries(scan.git?.people?.[d] || {})) { const e = tally.get(name) || { name, commits: 0, last: '' }; e.commits += n; if (last > e.last) e.last = last; tally.set(name, e); } return [...tally.values()].sort((a, b) => b.commits - a.commits || b.last.localeCompare(a.last)).slice(0, 3); };
  const owned = (pat, f) => { const p = pat.replace(/^\//, ''); if (p === '*') return true; if (p.startsWith('*.')) return f.endsWith(p.slice(1)); const dir = p.replace(/\/\*{0,2}$/, ''); return f === dir || f.startsWith(dir + '/') || (!pat.startsWith('/') && f.includes('/' + dir + '/')); };
  const ownersFor = (files) => { const tally = new Map(); for (const f of files) for (const o of (scan.owners || []).findLast((r) => owned(r.pattern, f.path))?.owners || []) tally.set(o, (tally.get(o) || 0) + 1); return [...tally].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([o]) => o); };
  const mkNode = (layer, key, files, extra = {}) => {
    const loc = files.reduce((n, f) => n + f.loc, 0);
    const kinds = {};
    for (const f of files) kinds[f.kind] = (kinds[f.kind] || 0) + f.loc + 1;
    const kind = Object.entries(kinds).sort((a, b) => b[1] - a[1])[0]?.[0] || 'service';
    const sig = {};
    for (const f of files) for (const [k, v] of Object.entries(f.signals)) sig[k] = (sig[k] || 0) + v;
    const pkgs = [...new Set(files.flatMap((f) => f.packages))];
    const techCats = new Set(pkgs.map((p) => pkgTech.get(p)?.category).filter(Boolean));
    const tags = [];
    if ((sig.pii || 0) >= 3 && ['data', 'interface', 'logic'].includes(layer)) tags.push('pii');
    if ((sig.sensitive || 0) >= 2 && layer !== 'foundation') tags.push('sensitive');
    if (techCats.has('auth') || (sig.auth || 0) >= 2) tags.push('auth');
    if ((sig.tenancy || 0) >= 2) tags.push('tenant');
    if (techCats.has('ai') || (sig.ai || 0) >= 2 || kind === 'ai') tags.push('ai');
    if (techCats.has('payments')) tags.push('payments');
    const top = [...files].sort((a, b) => (b.loc + b.importedBy * 30) - (a.loc + a.importedBy * 30)).slice(0, 14);
    const node = {
      id: uid(layer.slice(0, 3) + '-' + slug(key || 'root')),
      name: files.length === 1 && !extra.paths ? files[0].path.split('/').pop().slice(0, 32) : prettyName(key, layer), layer, kind: layer === 'logic' && tags.includes('ai') && kind === 'service' ? 'ai' : kind,
      summary: 'TODO: 1-2 sentences. What does this part do, in plain language?',
      paths: extra.paths || (key && key !== '(other)' ? [key + '/'] : [...new Set(files.map((f) => f.path))].slice(0, 12)),
      loc, fileCount: files.length,
      files: top.map((f) => ({
        path: f.path, loc: f.loc,
        symbols: [...f.symbols].sort((a, b) => (b.exported - a.exported) || (b.refCount || 0) - (a.refCount || 0) || a.line - b.line).slice(0, 8).map(({ name, kind: k, line, refs, refCount }) => ({ name, kind: k, line, ...(refCount ? { uses: refCount, usedIn: refs.slice(0, 6) } : {}) })),
      })),
      does: loc > 0 && ['experience', 'interface', 'logic'].includes(layer) ? ['TODO: 2-5 short statements of what this code does. Each starts with a verb and names something real.'] : [],
      routes: dedupe(files.flatMap((f) => f.routes.map((r) => { const out = { method: r.method, path: r.path, file: f.path, ...(r.line ? { line: r.line } : {}), ...(r.method === 'TOOL' ? {} : { access: 'unknown' }), ...(r.takes ? { takes: r.takes } : {}), ...(r.guards ? { guards: r.guards } : {}) }; if (r.calls || r.uses) traced.set(out, r); return out; }))).slice(0, 40),
      tables: pickTables(files),
      shapes: pickShapes(files),
      actions: pickActions(files),
      tags, data: [],
      _hints: { signals: sig, packages: pkgs.filter((p) => pkgTech.has(p)).slice(0, 12), confirm: tags.length ? `Tags ${JSON.stringify(tags)} were guessed from keywords. Keep only the ones that are true.` : undefined },
    };
    if (extra.merged) node._hints.mergedFolders = extra.merged;
    const people = peopleFor(files), owners = ownersFor(files); if (people.length) node.people = people; if (owners.length) node.owners = owners;
    nodes.push(node);
    for (const f of files) fileNode.set(f.path, node.id);
    return node;
  };

  // ---- code nodes, layer by layer
  const inMap = (f) => CODE_LANGS.has(f.lang) || f.kind === 'test' || f.layer === 'foundation';
  for (const layer of ['experience', 'interface', 'logic', 'data']) {
    const fs = scan.files.filter((f) => f.layer === layer && CODE_LANGS.has(f.lang));
    for (const g of groupFiles(fs)) mkNode(layer, g.key, g.files, { merged: g.merged });
  }
  // ---- foundation: fixed three groups so every map reads the same
  const found = scan.files.filter((f) => f.layer === 'foundation' && inMap(f));
  const fGroups = [['test', 'Tests', 'tests'], ['tooling', 'CI and tooling', 'tooling'], ['config', 'Configuration', 'config']];
  for (const [kind, name, key] of fGroups) {
    const fs = found.filter((f) => f.kind === kind);
    if (!fs.length) continue;
    const n = mkNode('foundation', key, fs, { paths: [...new Set(fs.map((f) => f.path.includes('/') ? f.path.split('/')[0] + '/' : f.path))].slice(0, 12) });
    n.name = name; n.kind = kind;
  }

  // ---- datastores
  const storeNames = new Map();
  for (const d of scan.datasources || []) storeNames.set(d.name, { evidence: [d.evidence], packages: [] });
  for (const t of stackBy((t) => t.store)) { const s = storeNames.get(t.store) || { evidence: [], packages: [] }; s.evidence.push(...t.evidence); s.packages.push(...t.packages); storeNames.set(t.store, s); }
  const orm = stackBy((t) => t.category === 'orm');
  // an ORM plus a named engine is one datastore, not two
  const engineOnly = [...storeNames.keys()];
  if (!storeNames.size && orm.length) storeNames.set('Database', { evidence: orm.flatMap((t) => t.evidence), packages: [], unknownEngine: true });
  const ormPkgs = orm.flatMap((t) => t.packages);
  const stores = [];
  for (const [name, s] of storeNames) {
    const id = uid('data-' + slug(name));
    const n = {
      id, name, layer: 'data', kind: 'datastore',
      summary: s.unknownEngine ? 'TODO: an ORM is used but the engine was not detected. Name the database and say what is stored in it.' : 'TODO: what is stored here? Name the main tables or collections.',
      paths: [...new Set(s.evidence)].slice(0, 4), loc: 0, fileCount: 0, files: [], tags: [], data: [],
      _hints: { packages: s.packages, note: 'A datastore holds state. Add tag "pii" if personal data is stored, "tenant" if rows are scoped by tenant.' },
    };
    nodes.push(n); stores.push({ id, packages: new Set([...s.packages, ...(engineOnly.length <= 1 || s.unknownEngine ? ormPkgs : [])]) });
  }
  // ---- external services
  const exts = new Map();
  for (const t of stackBy((t) => t.ext)) { const e = exts.get(t.ext) || { category: t.category, packages: [], evidence: [] }; e.packages.push(...t.packages); e.evidence.push(...t.evidence); exts.set(t.ext, e); }
  const extNodes = [];
  for (const [name, e] of exts) {
    const id = uid('ext-' + slug(name));
    nodes.push({
      id, name, layer: 'external', kind: 'external',
      summary: `TODO: what does this repo use ${name} for, and what data is sent to it?`,
      paths: [...new Set(e.evidence)].slice(0, 3), loc: 0, fileCount: 0, files: [],
      tags: e.category === 'ai' ? ['ai'] : e.category === 'payments' ? ['payments'] : e.category === 'auth' ? ['auth'] : [], data: [],
      _hints: { category: e.category, packages: e.packages },
    });
    extNodes.push({ id, category: e.category, packages: new Set(e.packages) });
  }

  // ---- links
  const linkMap = new Map();
  const nodeById = new Map(nodes.map((n) => [n.id, n]));
  const addLink = (from, to, kind, w = 1) => {
    if (!from || !to || from === to) return;
    const k = from + '>' + to; const cur = linkMap.get(k);
    if (cur) cur.weight += w; else linkMap.set(k, { from, to, kind, weight: w });
  };
  for (const f of scan.files) {
    const from = fileNode.get(f.path); if (!from) continue;
    const src = nodeById.get(from);
    for (const imp of f.imports) {
      const to = fileNode.get(imp); if (!to || to === from) continue;
      const dst = nodeById.get(to);
      if (dst.layer === 'foundation' && dst.kind === 'config') continue; // config imports are noise
      const kind = src.kind === 'test' ? 'tests' : dst.layer === 'data' ? 'reads-writes' : src.layer === 'experience' && dst.layer === 'experience' ? 'renders' : 'calls';
      addLink(from, to, kind);
    }
    for (const p of f.packages) {
      if (src.kind === 'test' || src.kind === 'config') continue;
      for (const e of extNodes) if (e.packages.has(p)) addLink(from, e.id, e.category === 'email' ? 'sends' : e.category === 'auth' ? 'authenticates' : 'calls');
      for (const s of stores) if (s.packages.has(p)) addLink(from, s.id, 'reads-writes');
    }
  }
  for (const n of nodes) if (n.kind === 'schema' && stores.length) addLink(n.id, stores[0].id, 'configures');
  // what each button reaches: match its calls to the routes and functions found elsewhere
  const symLine = new Map(scan.files.flatMap((f) => f.symbols.map((y) => [f.path + '\n' + y.name, y.line])));
  const fnTrigger = (t) => { const to = fileNode.get(t.file); const line = symLine.get(t.file + '\n' + t.target); return { type: 'function', target: t.target, ...(to ? { node: to } : {}), path: t.file, ...(line ? { line } : {}) }; };
  const allRoutes = nodes.flatMap((n) => (n.routes || []).filter((r) => !NO_CALLER.includes(r.method)).map((r) => ({ ...r, node: n.id })));
  for (const n of nodes) for (const a of n.actions || []) {
    a.triggers = a.triggers.map((t) => {
      if (t.type === 'api') { const [method, target] = t.target.split(' '); const r = allRoutes.find((x) => (x.method === 'ANY' || x.method === method) && routeMatches(x.path, target)); if (r) { if (r.node !== n.id) addLink(n.id, r.node, 'calls', 3); return { type: 'api', target: `${method} ${r.path}`, node: r.node }; } return { type: 'api', target: t.target }; }
      if (t.type === 'function') return fnTrigger(t);
      return t;
    });
    a.does = sentence(a.triggers);
  }
  // what each way in sets off, in the order its handler gets to it: what its own lines use, each function it calls and what that function uses.
  // Same trigger shape as a button, so a flow can be followed from one to the other.
  const reachTrigger = (u, file) => { const store = stores.find((x) => x.packages.has(u.pkg)); const hit = store || extNodes.find((x) => x.packages.has(u.pkg)); return hit ? { type: store ? 'store' : 'external', target: nodeById.get(hit.id).name, node: hit.id, path: file, line: u.line } : null; };
  for (const n of nodes) for (const r of n.routes || []) {
    const src = traced.get(r); if (!src) continue;
    const flat = [...(src.uses || []).map((u) => ({ order: u.line, set: [reachTrigger(u, r.file)] })), ...(src.calls || []).map((c) => ({ order: c.at ?? 1e9, set: c.type === 'function' ? [fnTrigger(c), ...(c.uses || []).map((u) => reachTrigger(u, c.file))] : [{ type: c.type, target: c.target }] }))].sort((a, b) => a.order - b.order).flatMap((x) => x.set).filter(Boolean);
    // a function is kept where it is first called. A datastore or an outside service is kept where it is last reached: that is where the handler's own work ends up
    const same = (a, b) => a.type === b.type && a.target === b.target;
    const list = flat.filter((t, i) => (t.type === 'function' ? flat.findIndex((x) => same(x, t)) : flat.findLastIndex((x) => same(x, t))) === i);
    if (!list.length) continue;
    r.triggers = list.slice(0, 9);
    for (const t of r.triggers) if (t.type === 'function' && t.node && t.node !== n.id) addLink(n.id, t.node, nodeById.get(t.node).layer === 'data' ? 'reads-writes' : 'calls');
  }
  const links = [...linkMap.values()].sort((a, b) => b.weight - a.weight).slice(0, 90);


  // ---- policies
  const sc = scan.signalCounts; const ev = (k, n = 6) => (scan.signals[k] || []).slice(0, n).map(({ path, line, match }) => ({ path, line, note: match }));
  const techNames = (cat) => stackBy((t) => t.category === cat).map((t) => t.name);
  const todo = (k, hint) => ({ level: 'unknown', answer: `TODO: ${hint}`, detail: '', evidence: ev(k), _hints: { keywordHits: sc[k] || 0, guide: `references/policies.md#${k}` } });
  const policies = {};
  policies.pii = todo('pii', sc.pii ? `${sc.pii} keyword hits. Which personal fields are really stored or processed?` : 'No keyword hits. Confirm the repo stores no personal data.');
  policies.sensitive = todo('sensitive', sc.sensitive ? `${sc.sensitive} keyword hits. Is health, financial or biometric data really handled?` : 'No keyword hits. Confirm, then set level "na".');
  const authTech = techNames('auth');
  policies.auth = todo('auth', authTech.length ? `Uses ${authTech.join(', ')}. How do users sign in, and which entry points are public?` : sc.auth ? 'Auth-like code found. Describe how sign-in works.' : 'No authentication found. Confirm whether every entry point is public.');
  policies.authz = todo('authz', sc.authz ? `${sc.authz} keyword hits. Describe roles and where they are checked.` : 'No role or permission checks found. Confirm.');
  policies.tenancy = { ...todo('tenancy', sc.tenancy ? `${sc.tenancy} keyword hits. Is this multi-tenant, and where is isolation enforced?` : 'No tenant keys found. Is this single-tenant or per-user?'), model: 'unknown' };
  const secretHits = scan.signals.secretLiteral || [];
  policies.secrets = secretHits.length
    ? { level: 'risk', answer: `${secretHits.length} possible hardcoded secret${secretHits.length > 1 ? 's' : ''}`, detail: 'TODO: open each location and confirm whether it is a real credential or a placeholder.', evidence: secretHits.slice(0, 8).map(({ path, line }) => ({ path, line, note: 'possible credential literal' })) }
    : scan.committedEnv.length
      ? { level: 'risk', answer: `${scan.committedEnv.join(', ')} is committed`, detail: 'TODO: check whether the committed env file contains real values.', evidence: scan.committedEnv.map((p) => ({ path: p })) }
      : scan.env.length
        ? { level: scan.envIgnored ? 'ok' : 'attention', answer: `${scan.env.length} env vars, ${scan.envIgnored ? '.env is git-ignored' : '.env is not in .gitignore'}`, detail: '', evidence: scan.envFiles.slice(0, 3).map((p) => ({ path: p })) }
        : { level: 'na', answer: 'No secrets or env vars found', detail: '', evidence: [] };
  policies.crypto = todo('crypto', sc.crypto ? `${sc.crypto} keyword hits. What is hashed or encrypted, and with which algorithm?` : 'No hashing or encryption code found. Confirm.');
  const aiTech = techNames('ai');
  policies.ai = aiTech.length || sc.ai
    ? todo('ai', `Uses ${aiTech.join(', ') || 'AI model calls'}. What data is sent to models, and is any of it personal?`)
    : { level: 'na', answer: 'No AI model calls found', detail: '', evidence: [] };
  policies.logging = todo('logging', sc.logging ? `${sc.logging} log calls. Could personal data end up in logs?` : 'No logging found. Confirm.');
  const testTech = techNames('testing');
  policies.tests = scan.totals.testFiles
    ? { level: 'ok', answer: `${scan.totals.testFiles} test file${scan.totals.testFiles > 1 ? 's' : ''}${testTech.length ? ' (' + testTech.join(', ') + ')' : ''}`, detail: 'TODO: what is covered and what is not?', evidence: scan.files.filter((f) => f.kind === 'test').slice(0, 4).map((f) => ({ path: f.path })) }
    : { level: 'attention', answer: testTech.length ? `${testTech.join(', ')} installed, no test files` : 'No tests found', detail: '', evidence: [] };
  const infra = techNames('infra');
  policies.delivery = infra.length || scan.ci.length
    ? { level: scan.ci.length ? 'ok' : 'attention', answer: (infra.join(', ') || 'CI config found') + (scan.ci.length ? '' : ', no CI pipeline'), detail: 'TODO: how does a change reach production?', evidence: [...scan.ci, ...stackBy((t) => t.category === 'infra').flatMap((t) => t.evidence)].slice(0, 5).map((p) => ({ path: p })) }
    : { level: 'unknown', answer: 'No CI or deploy config found', detail: '', evidence: [] };
  policies.deps = scan.lockfiles.length
    ? { level: 'ok', answer: `Lockfile committed (${scan.lockfiles[0]})`, detail: '', evidence: scan.lockfiles.slice(0, 3).map((p) => ({ path: p })) }
    : { level: scan.manifests.length ? 'attention' : 'na', answer: scan.manifests.length ? 'No lockfile, versions can drift' : 'No dependency manifest found', detail: '', evidence: scan.manifests.slice(0, 3).map((p) => ({ path: p })) };

  const docsFound = scan.docsFound || []; const hasDoc = (k) => docsFound.find((d) => d.kind === k); const readmeLines = parseInt(hasDoc('readme')?.note || '0', 10);
  const thin = !hasDoc('readme') || (readmeLines < 25 && !hasDoc('docs-folder'));
  policies.docs = {
    level: thin ? 'attention' : 'ok',
    answer: !hasDoc('readme') ? 'No README. R3po wrote the missing documentation' : `README of ${readmeLines} lines${hasDoc('docs-folder') ? ', docs folder with ' + hasDoc('docs-folder').note : ''}${hasDoc('api-spec') ? ', API spec' : ''}`,
    detail: 'TODO: does the existing documentation explain what the project is, how to run it and how it is built? Say what is missing.',
    evidence: docsFound.slice(0, 5).map((d) => ({ path: d.path.replace(/\/$/, ''), note: d.kind })),
  };
  // ---- flags the scanner can raise on its own
  const flags = [];
  if (secretHits.length) flags.push({ severity: 'risk', title: 'Possible hardcoded secret', detail: 'A string that looks like a credential is in the code. Confirm and rotate it if real.', evidence: secretHits.slice(0, 5).map(({ path, line }) => ({ path, line })) });
  if (scan.committedEnv.length) flags.push({ severity: 'risk', title: 'Env file committed', detail: `${scan.committedEnv.join(', ')} is tracked in the repo.`, evidence: scan.committedEnv.map((p) => ({ path: p })) });
  if (!scan.totals.testFiles) flags.push({ severity: 'attention', title: 'No tests', detail: 'No test files were found, so changes are verified by hand.', evidence: [] });
  if (!scan.ci.length) flags.push({ severity: 'info', title: 'No CI pipeline', detail: 'Nothing runs checks automatically when code changes.', evidence: [] });
  if (!scan.lockfiles.length && scan.manifests.length) flags.push({ severity: 'attention', title: 'No lockfile', detail: 'No lockfile is committed, so two installs can bring in different versions.', evidence: [] });

  // ---- onboarding
  const pm = scan.lockfiles.some((l) => l.includes('pnpm')) ? 'pnpm' : scan.lockfiles.some((l) => l.includes('yarn')) ? 'yarn' : scan.lockfiles.some((l) => l.startsWith('bun')) ? 'bun' : 'npm';
  const run = [];
  if (scan.manifests.some((m) => m.endsWith('package.json'))) {
    run.push({ cmd: `${pm} install`, note: 'Install dependencies' });
    for (const [s, note] of [['dev', 'Start the dev server'], ['start', 'Start the app'], ['build', 'Production build'], ['test', 'Run tests'], ['lint', 'Lint']]) if (scan.scripts[s] && !(s === 'start' && scan.scripts.dev)) run.push({ cmd: `${pm} ${pm === 'npm' && !['start', 'test'].includes(s) ? 'run ' : ''}${s}`, note });
  } else if (scan.manifests.some((m) => /requirements|pyproject|Pipfile/.test(m))) {
    run.push({ cmd: scan.lockfiles.includes('uv.lock') ? 'uv sync' : scan.manifests.includes('pyproject.toml') ? 'pip install -e .' : 'pip install -r requirements.txt', note: 'Install dependencies' });
    run.push({ cmd: 'TODO: command that starts the app', note: 'Start the app' });
  } else run.push({ cmd: 'TODO: how do you run this repo?', note: '' });
  const SECRET = /(KEY|SECRET|TOKEN|PASSWORD|PASS|DATABASE_URL|_URL$|DSN|CREDENTIAL|PRIVATE)/;
  const onboarding = {
    prerequisites: stackBy((t) => t.category === 'language' && ['Node.js', 'Python', 'Go', 'Rust', 'Ruby', 'PHP'].includes(t.name)).map((t) => t.name + (t.version ? ' ' + t.version : '')),
    run,
    env: scan.env.slice(0, 40).map((e) => ({ name: e.name, purpose: 'TODO: what is this for?', required: true, secret: SECRET.test(e.name) && !/^NEXT_PUBLIC_|^VITE_|^PUBLIC_/.test(e.name), usedBy: [...new Set(e.files.map((f) => fileNode.get(f)).filter(Boolean))], usedIn: e.files.slice(0, 4) })),
    firstRead: [
      ...(scan.readme ? [{ path: scan.readme.path, why: 'Project overview' }] : []),
      ...[...scan.files].filter((f) => CODE_LANGS.has(f.lang) && f.kind !== 'test').sort((a, b) => b.importedBy - a.importedBy).slice(0, 4).map((f) => ({ path: f.path, why: `TODO: why read this first? (imported by ${f.importedBy} files)` })),
    ],
    gotchas: [], glossary: [],
  };

  for (const n of nodes) for (const k of Object.keys(n._hints)) if (n._hints[k] === undefined || (Array.isArray(n._hints[k]) && !n._hints[k].length)) delete n._hints[k];

  // ---- agents: every place a model is told what to do or handed tools. The scanner gives the place; the three questions are for a reader.
  const tool = new Map(scan.files.flatMap((f) => f.routes.filter((r) => r.method === 'TOOL').flatMap((r) => [[r.path, r.path], ...(r.as ? [[r.as, r.path]] : [])])));
  const seen = scan.files.flatMap((f) => (f.agents || []).map((a) => ({ f, a }))).sort((x, y) => (x.a.kind === 'agent' ? 0 : 1) - (y.a.kind === 'agent' ? 0 : 1)).slice(0, 16);
  const aIds = new Set(); const aid = (base) => { let id = base, i = 2; while (aIds.has(id)) id = base + '-' + i++; aIds.add(id); return id; };
  for (const x of seen) x.id = aid(slug(x.a.name));
  const agentOf = new Map(seen.flatMap((x) => [[x.a.name, x.id], ...(x.a.as ? [[x.a.as, x.id]] : [])]));
  const agents = seen.map(({ f, a, id }) => ({
    id, name: a.name.slice(0, 32), kind: a.kind,
    summary: a.kind === 'agent' ? 'TODO: 1-2 sentences. What is this agent for, and who or what starts it?' : 'TODO: 1-2 sentences. What is the model asked to do here, and with what?',
    ...(fileNode.get(f.path) ? { node: fileNode.get(f.path) } : {}), file: f.path, line: a.line,
    ...(a.model ? { model: a.model } : {}), ...(a.prompt ? { prompt: { path: f.path, line: a.prompt } } : {}),
    // an agent handed over as a tool is a hand-off, so it is listed with the other agents this one can start
    tools: a.tools.filter((t) => !agentOf.has(t)).map((t) => tool.get(t) || t), handsOff: [...new Set([...a.handsOff, ...a.tools.filter((t) => agentOf.has(t))].map((h) => agentOf.get(h) || h))].filter((h) => h !== id), ...(a.limit ? { limit: a.limit } : {}),
    ...Object.fromEntries(STANDARD.exposure.map((q) => [q.id, { answer: 'TODO: yes, no or unknown', note: `TODO: one sentence. ${q.question}`, at: { path: f.path, line: a.line } }])),
  }));
  for (const n of nodes) for (const r of n.routes || []) delete r.as;

  const passport = {
    r3po: STANDARD.version,
    repo: {
      name: scan.name, url: scan.git?.remote || null, commit: scan.git?.commit || null,
      generatedAt: new Date().toISOString().slice(0, 10), generatedBy: 'r3po draft (static scan, not yet reviewed)',
      oneLiner: 'TODO: one sentence, max 140 characters. What is this repo?',
      purpose: 'TODO: 2-4 plain sentences. What problem does it solve, and for whom?',
      audience: 'TODO: who uses it? (for example: internal marketing team, paying customers)',
      status: 'unknown',
      highlights: ['TODO: 3-5 things a newcomer most needs to know about this repo. One short sentence each.'],
      stats: {
        files: scan.totals.codeFiles, loc: scan.totals.loc,
        languages: scan.languages.slice(0, 6).map(({ name, loc, share }) => ({ name, loc, share })),
        commits: scan.git && !scan.git.shallow ? scan.git.commits : null, contributors: scan.git && !scan.git.shallow ? scan.git.contributors : null,
        aiCommitShare: scan.git && !scan.git.shallow && scan.git.commits ? scan.git.aiCommits.share : null,
        lastCommit: scan.git?.lastCommit || null,
      },
      _hints: { description: scan.description, readme: scan.readme?.excerpt, status: 'Set status to prototype, internal or production. Use "unknown" only if nothing in the repo tells you.' },
    },
    stack: scan.stack.map(({ name, category, version, evidence }) => ({ name, category, ...(version ? { version } : {}), evidence })),
    nodes, links, policies,
    flows: [],
    scale: { summary: 'TODO: 1-2 sentences. What would have to change first for this to serve ten times more people, data or developers?', points: [] },
    documentation: { found: docsFound, missing: STANDARD.docKinds.map((k) => k.id).filter((k) => !hasDoc(k)) },
    onboarding, flags,
    ...(agents.length ? { agents } : {}),
    ...((scan.agentFiles || []).length ? { agentFiles: scan.agentFiles } : {}),
    // what the scanner found and did not read, so the map can say so
    ...(scan.coverage ? { coverage: { found: scan.coverage.found, read: scan.coverage.read, notRead: scan.coverage.notRead, ...(scan.coverage.tooLarge.length ? { tooLarge: scan.coverage.tooLarge } : {}), skipped: scan.coverage.skipped.slice(0, 12), capped: scan.coverage.capped } } : {}),
    _hints: {
      next: 'Run `status` to see what is left. Follow SKILL.md step by step.',
      flows: 'Add 1-4 flows. Each is a user story that walks through nodes in order. Run `brief flows`: it lists the paths the scanner could follow from a button or a way in, and `seed <number>` adds one with its code anchors filled in.',
      scale: 'Add 2-6 scale points. Each has an area, what the code does now, and what would need to change. See references/scaling.md.',
      routes: scan.files.flatMap((f) => f.routes.map((r) => `${r.method} ${r.path}  (${f.path})`)).slice(0, 40),
    },
  };
  // ---- questions for the owners: what the code cannot answer. The scanner can ask one kind on its own: why a way in differs from its peers.
  // One question for each way in, naming every check its peers show and it does not.
  { const odd = new Map(); for (const o of outliers(passport).filter((x) => ['session', 'role', 'tenant'].includes(x.guard))) { const k = `${o.method} ${o.path}`; odd.set(k, [...(odd.get(k) || []), o]); }
    passport.questions = [...odd].slice(0, 4).map(([way, os]) => { const o = os[0]; return { ask: os.length === 1 ? `${way} shows no ${o.name.toLowerCase()} in its handler, while ${o.have} of the ${o.of} ways in ${o.near} show one. Is that on purpose?` : `${way} shows no ${os.map((x) => x.name.toLowerCase()).join(' and no ')} in its handler, while most ways in ${o.near} show them. Is that on purpose?`, about: o.node, ...(o.file ? { at: { path: o.file, ...(o.line ? { line: o.line } : {}) } } : {}) }; }); }
  return passport;
}
