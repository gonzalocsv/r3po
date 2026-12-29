// Leads for two judgment steps: which flows to write, and which ways in to open first.
// Everything here is derived from the passport. None of it is a fact until someone has read the lines it points at.
import { STANDARD, NO_CALLER } from './catalog.mjs';

const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'flow';
const WRITES = new Set(['POST', 'PUT', 'PATCH', 'DELETE', 'ACTION', 'MUTATION']);
const key = (r) => `${r.node} ${r.method} ${r.path}`;
export const OPEN_BY_NATURE = /(^|[/._-])(auth|login|logout|signin|sign-in|signup|sign-up|register|callback|oauth|health|healthz|ping|webhooks?)([/._-]|$)/i;

/** Every way in that takes a request: routes, server actions and procedures. Screens, commands and anything declared inside tests are left out. */
export function entries(p) {
  return (p.nodes || []).filter((n) => n.kind !== 'test').flatMap((n) => (n.routes || []).filter((r) => !NO_CALLER.includes(r.method)).map((r) => ({ ...r, node: n.id })));
}

/**
 * Ways in that lack a check most of their peers show.
 * Peers are the other ways in on the same part, and the other ways in across the repo that also change something (or also only read).
 */
export function outliers(p) {
  // sign-in pages, callbacks, health checks and webhooks have no session by nature: they are not peers for the checks on who is calling
  const all = entries(p).filter((r) => !OPEN_BY_NATURE.test(r.path) && !r.guards?.signature); const out = new Map(); const groups = [];
  for (const n of p.nodes || []) { const rows = all.filter((r) => r.node === n.id); if (rows.length >= 3) groups.push({ peers: `on ${n.name}`, near: 'next to it', rows }); }
  for (const [peers, test] of [['that change something', (r) => WRITES.has(r.method)], ['that only read', (r) => !WRITES.has(r.method)]]) { const rows = all.filter(test); if (rows.length >= 3) groups.push({ peers, rows }); }
  for (const g of groups) for (const def of STANDARD.guards) {
    const have = g.rows.filter((r) => r.guards?.[def.id]).length;
    if (have === g.rows.length || have / g.rows.length < 0.6) continue;
    for (const r of g.rows) if (!r.guards?.[def.id] && !out.has(key(r) + def.id)) out.set(key(r) + def.id, { node: r.node, method: r.method, path: r.path, file: r.file, line: r.line, guard: def.id, name: def.name, have, of: g.rows.length, peers: g.peers, near: g.near || g.peers });
  }
  return [...out.values()];
}

/**
 * Paths the scanner could follow: a button or form, the way in it reaches, what that handler calls, and the store or outside service at the end.
 * Each step has `node`, `seen` (what was matched), and when known `at` (file and line) and `carries` (field names).
 */
export function flowSeeds(p) {
  const N = new Map((p.nodes || []).map((n) => [n.id, n]));
  const ways = (p.nodes || []).filter((n) => n.kind !== 'test').flatMap((n) => (n.routes || []).filter((r) => r.method !== 'PAGE').map((r) => ({ ...r, node: n.id })));
  const shapes = new Map(); for (const n of p.nodes || []) for (const s of n.shapes || []) if (!shapes.has(s.name)) shapes.set(s.name, s);
  const at = (path, line) => (path ? { at: { path, ...(line ? { line } : {}) } } : {});
  const carry = (list) => (list && list.length ? { carries: list.slice(0, 6) } : {});
  const routeStep = (r) => ({ node: r.node, ...at(r.file, r.line), ...carry((shapes.get(r.takes)?.fields || []).map((f) => f.name)), seen: `${r.method} ${r.path}${r.takes ? `, takes ${r.takes}` : ''}` });
  // what the handler was seen to set off, in order. A link between two parts is not enough: it says nothing about this way in.
  const tail = (r) => {
    const steps = []; const seen = new Set();
    for (const t of r.triggers || []) {
      if (!t.node || !N.has(t.node)) continue;
      const k = `${t.type} ${t.target}`; if (seen.has(k)) continue; seen.add(k);
      steps.push({ node: t.node, ...at(t.path, t.line), seen: t.type === 'function' ? `the handler calls ${t.target}()` : `${t.target} is used here` });
    }
    // a flow holds nine steps at most: keep how the handler starts and how it ends
    return steps.length <= 7 ? steps : [...steps.slice(0, 3), ...steps.slice(-4)];
  };
  const seeds = []; const used = new Set();
  const push = (id, title, steps) => { if (steps.length >= 2 && seeds.length < 12) seeds.push({ id: slug(id), title, steps }); };
  // a button or form whose request reaches a way in
  for (const n of p.nodes || []) for (const a of n.actions || []) for (const t of a.triggers || []) {
    if (t.type !== 'api' || !t.node) continue;
    const [method, path] = t.target.split(' '); const r = ways.find((x) => x.node === t.node && x.path === path && (x.method === method || x.method === 'ANY')); if (!r || used.has(key(r))) continue;
    used.add(key(r));
    push(a.label, `"${a.label}" ${a.kind} sets off ${t.target}`, [{ node: n.id, ...at(a.file, a.line), ...carry(a.fields), seen: `${a.kind} "${a.label}"${a.handler ? `, handled by ${a.handler}()` : ''}` }, routeStep(r), ...tail(r)]);
  }
  // then the ways in no control reaches: the ones that change something first, then the ones that call the most
  const rest = ways.filter((r) => !used.has(key(r))).sort((a, b) => WRITES.has(b.method) - WRITES.has(a.method) || (b.triggers || []).length - (a.triggers || []).length);
  for (const r of rest) push(`${r.method} ${r.path}`, `${r.method} ${r.path}`, [routeStep(r), ...tail(r)]);
  return seeds;
}

/** A seed as a flow for the passport: the mechanical fields are filled, the words are TODO. */
export function seedToFlow(seed, taken = new Set()) {
  let id = seed.id, i = 2; while (taken.has(id)) id = `${seed.id}-${i++}`;
  return {
    id, name: 'TODO: name this flow in two to five words', summary: 'TODO: one sentence. What moves, from where to where?',
    steps: seed.steps.map((s) => ({ node: s.node, note: `TODO: one sentence on what happens here. The scanner saw: ${s.seen}`, ...(s.at ? { at: s.at } : {}), ...(s.carries ? { carries: s.carries } : {}) })),
  };
}
