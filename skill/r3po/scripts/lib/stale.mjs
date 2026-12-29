// Has the code moved on since the map was read? The passport names the commit it was read from, so git can answer.
import { execFileSync } from 'node:child_process';
import { ignoredDir, LANGS } from './catalog.mjs';
import { statements } from './packets.mjs';

/**
 * { known: false, why } when it cannot be told. Otherwise { known: true, from, head, files, parts, statements, unplaced }:
 * the files that differ from the passport's commit, the parts that own them, the statements that cite them, and new code files in no part.
 */
export function staleness(p, root) {
  const git = (...args) => { try { return execFileSync('git', ['-C', root, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 32e6 }); } catch { return null; } };
  if ((git('rev-parse', '--is-inside-work-tree') || '').trim() !== 'true') return { known: false, why: 'this folder is not a git checkout' };
  const from = p.repo?.commit;
  if (!from) return { known: false, why: 'the passport does not name the commit it was read from' };
  if (git('cat-file', '-e', `${from}^{commit}`) === null) return { known: false, why: `commit ${from} is not in this checkout. Fetch more history to compare.` };
  const list = (out) => (out || '').split('\0').filter(Boolean);
  // the same folders the scanner never reads are left out here, so the map's own output does not count as a change
  const kept = (f) => { const seg = f.split('/'); return !seg.slice(0, -1).some((name, i) => ignoredDir(seg[i - 1] || '', name)); };
  const changed = list(git('diff', '--name-only', '--relative', '-z', from, '--')).filter(kept);
  const fresh = list(git('ls-files', '--others', '--exclude-standard', '-z')).filter(kept);
  const files = [...new Set([...changed, ...fresh])].sort();
  // a part owns the files under its paths. An outside service points at a manifest as evidence, so it owns nothing.
  const owners = (p.nodes || []).filter((n) => n.kind !== 'external').flatMap((n) => (n.paths || []).map((x) => ({ id: n.id, dir: x.replace(/\/\*\*?$/, '').replace(/\/$/, '') }))).sort((a, b) => b.dir.length - a.dir.length);
  const partOf = (f) => owners.find((o) => f === o.dir || f.startsWith(o.dir + '/'))?.id || null;
  const parts = new Map(); const unplaced = [];
  for (const f of files) { const id = partOf(f); if (id) (parts.get(id) || parts.set(id, []).get(id)).push(f); else if (LANGS[f.slice(f.lastIndexOf('.') + 1).toLowerCase()] && !/\.(md|mdx|json|ya?ml|toml|txt)$/i.test(f)) unplaced.push(f); }
  const hit = new Set(files);
  return {
    known: true, from, head: (git('rev-parse', '--short', 'HEAD') || '').trim(), files,
    parts: [...parts].map(([id, list]) => ({ id, name: p.nodes.find((n) => n.id === id)?.name || id, files: list })),
    statements: statements(p).filter((st) => st.refs.some((r) => hit.has(r.path))).map((st) => ({ where: st.where, paths: [...new Set(st.refs.map((r) => r.path).filter((x) => hit.has(x)))] })),
    unplaced,
  };
}
