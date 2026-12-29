// Deterministic repo scanner. No network, no dependencies, no model.
// Output: a compact JSON description of the repo that the draft builder and the agent work from.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { ignoredDir, IGNORE_DIRS, LANGS, CODE_LANGS, PACKAGES, FILE_TECH, LOCKFILES, SIGNALS, AI_COAUTHOR, NO_CALLER } from './catalog.mjs';
import { readAgents, agentFiles } from './agents.mjs';
import { actionsOf, importedNames, importedNamesPy, tablesOf, shapesOf, inlineShape, buildReferences, lineAt, bodyOf, handlerSpans, withLocalCalls, guardsIn, fileGuards, takesOf, callsOf, packageBindings, usesIn } from './trace.mjs';

const MAX_FILE_BYTES = 400_000;
const MAX_FILES = 6000;
const JS_EXT = ['.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs', '.vue', '.svelte', '.astro', '.json'];
const UI_EXT = new Set(['tsx', 'jsx', 'vue', 'svelte', 'astro', 'css', 'scss', 'less', 'html']);
const posix = (p) => p.split(path.sep).join('/');

/** Every file under the root, outside the folders that are never read. `skipped` names those folders, `capped` says the walk stopped early. */
function walk(root) {
  const out = []; const skipped = new Set();
  const stack = [''];
  while (stack.length && out.length < MAX_FILES) {
    const rel = stack.pop();
    let entries;
    try { entries = fs.readdirSync(path.join(root, rel), { withFileTypes: true }); } catch { continue; }
    entries.sort((a, b) => (a.name < b.name ? 1 : -1));
    for (const e of entries) {
      const r = rel ? rel + '/' + e.name : e.name;
      if (e.isSymbolicLink()) continue;
      if (e.isDirectory()) { if (!ignoredDir(rel.slice(rel.lastIndexOf('/') + 1), e.name)) stack.push(r); else if (e.name !== '.git' && e.name !== '.r3po') skipped.add(IGNORE_DIRS.has(e.name) ? e.name : r); }
      else if (e.isFile()) out.push(r);
    }
  }
  return { all: out.sort(), skipped: [...skipped].sort(), capped: stack.length > 0 };
}

const readText = (abs) => {
  try {
    const st = fs.statSync(abs);
    if (st.size > MAX_FILE_BYTES) return null;
    const buf = fs.readFileSync(abs);
    if (buf.includes(0)) return null;
    return buf.toString('utf8');
  } catch { return null; }
};

const stripJsonComments = (s) => s.replace(/("(?:\\.|[^"\\])*")|\/\/[^\n]*|\/\*[\s\S]*?\*\//g, (m, str) => str || '').replace(/,(\s*[}\]])/g, '$1');
const readJson = (abs) => { const t = readText(abs); if (!t) return null; try { return JSON.parse(stripJsonComments(t)); } catch { return null; } };

/** Standard layer + kind for a file, from its path alone. See references/layers.md. */
export function roleOf(p) {
  const lp = '/' + p.toLowerCase();
  const base = lp.slice(lp.lastIndexOf('/') + 1);
  const ext = base.includes('.') ? base.slice(base.lastIndexOf('.') + 1) : '';
  const depth = p.split('/').length;
  const has = (re) => re.test(lp);
  if (has(/\/(tests?|__tests__|e2e|specs?|cypress|playwright)\//) || /\.(test|spec)\.\w+$/.test(base) || /_test\.(go|py)$/.test(base) || /^test_.*\.py$/.test(base)) return { layer: 'foundation', kind: 'test' };
  if (has(/\/(\.github|\.gitlab|\.circleci|infra|infrastructure|terraform|deploy|deployment|k8s|helm|\.devcontainer|\.husky)\//) || /^dockerfile/.test(base) || ext === 'tf' || /compose.*\.ya?ml$/.test(base)) return { layer: 'foundation', kind: 'tooling' };
  if (has(/\/(scripts?|tools?|bin)\//) && depth <= 3) return { layer: 'foundation', kind: 'tooling' };
  if (has(/\/(prisma|migrations?|drizzle|models?|entities|schemas?|db|database|repositories|repos|seeds?)\//) || ext === 'sql' || ext === 'prisma' || /^(schema|models?)\.(ts|js|py|rb)$/.test(base)) return { layer: 'data', kind: 'schema' };
  const uiFile = UI_EXT.has(ext) || (has(/\/(web|client|frontend|public|static|www)\//) && !has(/\/(api|server)\//) && ['js', 'ts', 'mjs'].includes(ext));
  if (has(/\/api\//) || /^route\.(ts|js)x?$/.test(base) || /^middleware\.(ts|js|py)$/.test(base) || /^(urls|views|wsgi|asgi)\.py$/.test(base)) return { layer: 'interface', kind: 'entry' };
  if (!uiFile && (has(/\/(routes?|routers?|controllers?|handlers?|webhooks?|graphql|trpc|actions|cli|commands|endpoints|resolvers|functions|lambdas?)\//) || /^(server|main|app|index)\.(py|go|rs)$/.test(base) || (/^(server|app)\.(ts|js|mjs)$/.test(base) && depth <= 3))) return { layer: 'interface', kind: 'entry' };
  if (has(/\/(jobs?|workers?|cron|queues?|tasks|schedulers?)\//)) return { layer: 'logic', kind: 'job' };
  if (has(/\/(agents?|prompts?|llm|ai|rag|chains?|mcp)\//)) return { layer: 'logic', kind: 'ai' };
  if (uiFile || has(/\/(components?|pages|views|templates|ui|styles?|hooks|screens|layouts?|public|assets|content|widgets)\//) || (has(/\/app\//) && /^(page|layout|loading|error|not-found|template)\./.test(base))) return { layer: 'experience', kind: 'ui' };
  if (depth === 1 || has(/\/(config|configs|settings|env)\//) || /\.config\.\w+$/.test(base) || /^\./.test(base) || ['json', 'yml', 'yaml', 'toml', 'md', 'lock', 'txt', 'ini', 'cfg'].includes(ext)) return { layer: 'foundation', kind: 'config' };
  return { layer: 'logic', kind: 'service' };
}

function symbolsOf(text, lang) {
  const out = [];
  const lines = text.split('\n');
  const add = (name, kind, i, exported) => { if (name && out.length < 40 && !out.some((s) => s.name === name)) out.push({ name, kind, line: i + 1, exported: !!exported }); };
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    if (l.length > 400) continue;
    let m;
    if (lang === 'TypeScript' || lang === 'JavaScript' || lang === 'Vue' || lang === 'Svelte' || lang === 'Astro') {
      if ((m = l.match(/^\s*(export\s+)?(default\s+)?(async\s+)?function\s*\*?\s*([A-Za-z_$][\w$]*)/))) add(m[4], /^(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)$/.test(m[4]) ? 'handler' : /^[A-Z]/.test(m[4]) ? 'component' : 'function', i, m[1]);
      else if ((m = l.match(/^(export\s+)?(?:const|let)\s+([A-Za-z_$][\w$]*)\s*(?::[^=]+)?=\s*(?:async\s*)?(?:\(|function|[A-Za-z_$][\w$]*\s*=>|React\.|forwardRef|memo\(|cva\(|z\.|create\w*\()/))) add(m[2], /^[A-Z]/.test(m[2]) && /=>|function|forwardRef|memo/.test(l) ? 'component' : /z\./.test(l) ? 'schema' : 'const', i, m[1]);
      else if ((m = l.match(/^\s*(export\s+)?(default\s+)?(abstract\s+)?class\s+([A-Za-z_$][\w$]*)/))) add(m[4], 'class', i, m[1]);
      else if ((m = l.match(/^(export\s+)(?:interface|type|enum)\s+([A-Za-z_$][\w$]*)/))) add(m[2], 'type', i, true);
    } else if (lang === 'Python') {
      if ((m = l.match(/^(async\s+)?def\s+(\w+)/))) add(m[2], 'function', i, !m[2].startsWith('_'));
      else if ((m = l.match(/^class\s+(\w+)/))) add(m[1], 'class', i, true);
    } else if (lang === 'Go') {
      if ((m = l.match(/^func\s+(?:\([^)]*\)\s*)?(\w+)/))) add(m[1], 'function', i, /^[A-Z]/.test(m[1]));
      else if ((m = l.match(/^type\s+(\w+)\s+(struct|interface)/))) add(m[1], 'type', i, /^[A-Z]/.test(m[1]));
    } else if (lang === 'Rust') {
      if ((m = l.match(/^\s*(pub(?:\([^)]*\))?\s+)?(?:async\s+)?fn\s+(\w+)/))) add(m[2], 'function', i, m[1]);
      else if ((m = l.match(/^\s*(pub\s+)?(struct|enum|trait)\s+(\w+)/))) add(m[3], 'type', i, m[1]);
    } else if (lang === 'Ruby') {
      if ((m = l.match(/^\s*def\s+(?:self\.)?(\w+[?!]?)/))) add(m[1], 'function', i, true);
      else if ((m = l.match(/^\s*(class|module)\s+([\w:]+)/))) add(m[2], 'class', i, true);
    } else if (lang === 'Java' || lang === 'Kotlin' || lang === 'C#' || lang === 'Swift' || lang === 'Dart' || lang === 'PHP') {
      if ((m = l.match(/^\s*(?:public|internal|open|final|abstract|export|data|sealed)?\s*(?:public|static|final|abstract|data|sealed)?\s*(class|interface|struct|enum|object|record)\s+(\w+)/))) add(m[2], 'class', i, true);
      else if ((m = l.match(/^\s*(?:public\s+|private\s+|protected\s+|static\s+)*(?:fun|func|function)\s+(\w+)/))) add(m[1], 'function', i, !/private/.test(l));
    } else if (lang === 'Prisma') {
      if ((m = l.match(/^(model|enum)\s+(\w+)/))) add(m[2], m[1] === 'model' ? 'table' : 'type', i, true);
    } else if (lang === 'SQL') {
      if ((m = l.match(/create\s+table\s+(?:if\s+not\s+exists\s+)?["`]?([\w.]+)/i))) add(m[1], 'table', i, true);
      else if ((m = l.match(/create\s+policy\s+["`]?([^"`\s]+(?:\s[^"`]+)?)["`]?\s+on/i))) add(m[1].slice(0, 60), 'policy', i, true);
    }
  }
  return out;
}

function routesOf(p, text, lang) {
  // idx is where the handler starts in the file and `how` says how to read it. Both are used by the pass that reads each handler, then dropped.
  const routes = [];
  const add = (method, route, idx, how) => { if (routes.length < 30) routes.push({ method, path: route, ...(idx == null ? {} : { line: lineAt(text, idx), idx, ...(how ? { how } : {}) }) }); };
  const toRoute = (dir) => '/' + dir.split('/').filter((s) => s && !/^\(.*\)$/.test(s) && !s.startsWith('@')).join('/');
  const VERB = 'GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS';
  let m;
  if ((m = p.match(/(?:^|\/)app\/(?:(.*)\/)?route\.(?:ts|js)x?$/))) {
    const own = [...text.matchAll(new RegExp(`export\\s+(?:async\\s+)?(?:function|const)\\s+(${VERB})\\b`, 'g'))];
    const renamed = own.length ? [] : [...text.matchAll(new RegExp(`\\bas\\s+(${VERB})\\b`, 'g'))]; // export { handler as GET, handler as POST }
    for (const x of own) add(x[1], toRoute(m[1] || ''), x.index);
    for (const x of renamed) add(x[1], toRoute(m[1] || ''), x.index, 'file');
    if (!own.length && !renamed.length) add('ANY', toRoute(m[1] || ''), 0, 'file');
  } else if ((m = p.match(/(?:^|\/)pages\/(api\/.*?)\.(?:ts|js)x?$/))) add('ANY', '/' + m[1].replace(/\/index$/, ''), Math.max(0, text.search(/export\s+default\b/)), 'file');
  else if ((m = p.match(/(?:^|\/)app\/(?:(.*)\/)?page\.(?:tsx|jsx|js|ts|mdx)$/))) add('PAGE', toRoute(m[1] || ''));
  if (lang === 'TypeScript' || lang === 'JavaScript') {
    for (const x of text.matchAll(/\b(?:app|router|server|api|route|fastify)\.(get|post|put|patch|delete|all)\(\s*['"`]([^'"`]+)['"`]/g)) add(x[1].toUpperCase(), x[2], x.index, 'call');
  } else if (lang === 'Python') {
    for (const x of text.matchAll(/@\w+\.(get|post|put|patch|delete)\(\s*['"]([^'"]*)['"]/g)) add(x[1].toUpperCase(), x[2] || '/', x.index);
    for (const x of text.matchAll(/@\w+\.route\(\s*['"]([^'"]+)['"]/g)) add('ANY', x[1], x.index);
    for (const x of text.matchAll(/\bpath\(\s*['"]([^'"]*)['"]\s*,/g)) add('ANY', '/' + x[1], x.index, 'line');
  } else if (lang === 'Go') {
    for (const x of text.matchAll(/\.(GET|POST|PUT|PATCH|DELETE|HandleFunc|Handle)\(\s*"([^"]+)"/g)) add(x[1].startsWith('Handle') ? 'ANY' : x[1], x[2], x.index, 'call');
    for (const x of text.matchAll(/\bUse:\s*"([\w-]+)/g)) add('CMD', x[1], x.index, 'line');
  }
  // other ways in: server actions, tRPC procedures, CLI commands
  if (lang === 'TypeScript' || lang === 'JavaScript') {
    if (/^['"]use server['"]/m.test(text.slice(0, 200))) for (const x of text.matchAll(/^export\s+(?:async\s+)?function\s+(\w+)/gm)) add('ACTION', x[1], x.index);
    for (const x of text.matchAll(/^\s*(\w+):\s*(\w*[pP]rocedure)\b[\s\S]{0,400}?\.(query|mutation)\(/gm)) add(x[3].toUpperCase(), x[1], x.index + x[0].search(/\S/));
    for (const x of text.matchAll(/\.command\(\s*['"]([\w:-]+)/g)) add('CMD', x[1], x.index);
  } else if (lang === 'Python') {
    for (const x of text.matchAll(/@(?:\w+\.)?command\(\s*(?:['"]([\w-]+)['"])?[^)]*\)\s*(?:@[^\n]*\n\s*)*(?:async\s+)?def\s+(\w+)/g)) add('CMD', x[1] || x[2], x.index);
    for (const x of text.matchAll(/add_parser\(\s*['"]([\w-]+)['"]/g)) add('CMD', x[1], x.index, 'line');
  }
  return routes;
}

const BOT = /\[bot\]$|^(dependabot|renovate|github-actions|semantic-release)|[-_ ]bot$/i;
function gitInfo(root, withPeople) {
  const git = (...args) => { try { return execFileSync('git', ['-C', root, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 32e6 }).trim(); } catch { return ''; } };
  if (!git('rev-parse', '--is-inside-work-tree')) return null;
  const log = git('log', '-n', '3000', '--format=%x1e%an%x1f%aI%x1f%B');
  const commits = log.split('\x1e').filter(Boolean).map((c) => { const [author, date, body] = c.split('\x1f'); return { author, date, body: body || '' }; });
  const ai = commits.filter((c) => AI_COAUTHOR.test(c.body));
  const tools = {};
  for (const c of ai) { const m = c.body.match(AI_COAUTHOR); const t = (m[2] || 'claude').toLowerCase(); tools[t] = (tools[t] || 0) + 1; }
  // who has worked where in the last year, by folder, so the map can say who to ask. Names only, never an address.
  const people = {};
  if (withPeople) for (const c of git('log', '--since=1.year', '-n', '2000', '--no-merges', '--relative', '--format=%x1e%an%x1f%aI', '--name-only').split('\x1e').filter(Boolean)) {
    const [head, ...paths] = c.split('\n'); const [author, date] = head.split('\x1f'); if (!author || BOT.test(author)) continue;
    // one count for each folder a commit touched, however many files it changed there
    for (const dir of new Set(paths.filter((f) => f.trim()).map((f) => (f.includes('/') ? f.slice(0, f.lastIndexOf('/')) : '')))) { const e = ((people[dir] ||= {})[author] ||= [0, '']); e[0]++; const month = (date || '').slice(0, 7); if (month > e[1]) e[1] = month; }
  }
  let remote = git('config', '--get', 'remote.origin.url').replace(/\/\/[^@/]+@/, '//').replace(/^git@([^:]+):/, 'https://$1/').replace(/\.git$/, '');
  return {
    commit: git('rev-parse', '--short', 'HEAD'), branch: git('rev-parse', '--abbrev-ref', 'HEAD'), remote: remote || null,
    commits: commits.length, contributors: new Set(commits.map((c) => c.author)).size,
    firstCommit: commits.at(-1)?.date?.slice(0, 10) || null, lastCommit: commits[0]?.date?.slice(0, 10) || null,
    aiCommits: { count: ai.length, share: commits.length ? +(ai.length / commits.length).toFixed(3) : 0, tools },
    shallow: git('rev-parse', '--is-shallow-repository') === 'true',
    ...(Object.keys(people).length ? { people } : {}),
  };
}

export function scan(rootArg, { people = true } = {}) {
  const root = path.resolve(rootArg);
  const { all, skipped, capped } = walk(root);
  const fileSet = new Set(all);
  // what was found and not read, by reason. A code file that was too large is the one a reader most needs to know about, so those are named.
  const notRead = { other: 0, generated: 0, large: 0 }; const tooLarge = [];
  const stack = new Map(); // name -> {name, category, version, evidence[], ext, store, packages[]}
  const addTech = (t, evidence, version, pkg) => {
    if (!t) return;
    const cur = stack.get(t.name) || { name: t.name, category: t.category, version: null, evidence: [], ext: t.ext || null, store: t.store || null, packages: [] };
    if (version && !cur.version) cur.version = String(version).replace(/^[\^~>=<\s]+/, '').slice(0, 20);
    if (evidence && !cur.evidence.includes(evidence) && cur.evidence.length < 4) cur.evidence.push(evidence);
    if (pkg && !cur.packages.includes(pkg)) cur.packages.push(pkg);
    stack.set(t.name, cur);
  };

  // ---- manifests
  const manifests = [];
  const scripts = {};
  let description = null; let pkgName = null; let license = null;
  const aliases = []; // {dir, prefix, targets[]}
  for (const p of all) {
    const base = path.posix.basename(p); const dir = path.posix.dirname(p) === '.' ? '' : path.posix.dirname(p);
    for (const [re, tech] of FILE_TECH) if (re.test(base)) addTech(tech, p);
    if (p.startsWith('.github/workflows/')) addTech({ name: 'GitHub Actions', category: 'infra' }, p);
    if (base === 'package.json') {
      const j = readJson(path.join(root, p)); if (!j) continue;
      manifests.push(p);
      if (!dir) { description = j.description || null; pkgName = j.name || null; license = j.license || null; Object.assign(scripts, j.scripts || {}); }
      for (const [k, v] of Object.entries({ ...j.dependencies, ...j.devDependencies, ...j.peerDependencies })) addTech(PACKAGES[k], p, v, k);
      if (j.engines?.node || j.dependencies || j.devDependencies) addTech({ name: 'Node.js', category: 'language' }, p, j.engines?.node);
    } else if (/^(tsconfig|jsconfig)\.json$/.test(base)) {
      const j = readJson(path.join(root, p)); const co = j?.compilerOptions; if (!co) continue;
      const baseUrl = path.posix.join(dir, co.baseUrl || '.');
      for (const [k, v] of Object.entries(co.paths || {})) aliases.push({ dir, prefix: k.replace(/\*$/, ''), targets: (v || []).map((t) => path.posix.join(baseUrl, t.replace(/\*$/, ''))) });
      if (co.baseUrl) aliases.push({ dir, prefix: '', targets: [baseUrl === '.' ? '' : baseUrl + '/'], bare: true });
    } else if (/^requirements.*\.txt$/.test(base) || base === 'pyproject.toml' || base === 'Pipfile') {
      const t = readText(path.join(root, p)); if (!t) continue;
      manifests.push(p); addTech({ name: 'Python', category: 'language' }, p);
      for (const m of t.matchAll(/^\s*["']?([A-Za-z0-9][A-Za-z0-9._-]*)\s*(?:\[[^\]]*\])?\s*(?:[=<>~!]=?\s*["']?([\d.]+)|["']?\s*=\s*["'][\^~]?([\d.]+))?/gm)) addTech(PACKAGES[m[1].toLowerCase()], p, m[2] || m[3], m[1].toLowerCase());
      if (!description) description = t.match(/^description\s*=\s*"([^"]+)"/m)?.[1] || null;
    } else if (base === 'go.mod') { manifests.push(p); addTech({ name: 'Go', category: 'language' }, p, readText(path.join(root, p))?.match(/^go\s+([\d.]+)/m)?.[1]); }
    else if (base === 'Cargo.toml') { manifests.push(p); addTech({ name: 'Rust', category: 'language' }, p); }
    else if (base === 'Gemfile') { manifests.push(p); addTech({ name: 'Ruby', category: 'language' }, p); const t = readText(path.join(root, p)) || ''; for (const m of t.matchAll(/gem\s+['"]([\w-]+)['"]/g)) addTech(PACKAGES[m[1]], p, null, m[1]); }
    else if (base === 'composer.json') { manifests.push(p); addTech({ name: 'PHP', category: 'language' }, p); const j = readJson(path.join(root, p)); for (const k of Object.keys(j?.require || {})) addTech(PACKAGES[k], p, null, k); }
  }
  if (!aliases.some((a) => a.prefix === '@/')) aliases.push({ dir: '', prefix: '@/', targets: ['', 'src/'], fallback: true });
  if (!aliases.some((a) => a.prefix === '~/')) aliases.push({ dir: '', prefix: '~/', targets: ['', 'src/', 'app/'], fallback: true });
  aliases.sort((a, b) => b.dir.length - a.dir.length || b.prefix.length - a.prefix.length);

  const tryFile = (cand) => {
    cand = path.posix.normalize(cand).replace(/^\.\//, '');
    if (fileSet.has(cand)) return cand;
    for (const e of JS_EXT) if (fileSet.has(cand + e)) return cand + e;
    for (const e of JS_EXT) if (fileSet.has(cand + '/index' + e)) return cand + '/index' + e;
    const noJs = cand.replace(/\.(js|mjs)$/, '');
    if (noJs !== cand) for (const e of ['.ts', '.tsx']) if (fileSet.has(noJs + e)) return noJs + e;
    return null;
  };
  const resolveJs = (from, spec) => {
    const dir = path.posix.dirname(from);
    if (spec.startsWith('.')) return { file: tryFile(path.posix.join(dir, spec)) };
    for (const a of aliases) {
      if (a.dir && !(from.startsWith(a.dir + '/'))) continue;
      if (a.bare) { const f = tryFile(a.targets[0] + spec); if (f) return { file: f }; continue; }
      if (spec.startsWith(a.prefix)) for (const t of a.targets) { const f = tryFile(t + spec.slice(a.prefix.length)); if (f) return { file: f }; }
    }
    if (/^(node:|bun:|https?:|#|virtual:)/.test(spec)) return {};
    const parts = spec.split('/');
    return { pkg: spec.startsWith('@') ? parts.slice(0, 2).join('/') : parts[0] };
  };
  const resolvePy = (from, mod, dots) => {
    const rel = mod.replace(/\./g, '/');
    const bases = dots ? [path.posix.join(path.posix.dirname(from), '../'.repeat(dots - 1))] : ['', 'src/', path.posix.dirname(from) + '/'];
    for (const b of bases) for (const c of [rel + '.py', rel + '/__init__.py']) { const f = path.posix.normalize(b + c); if (fileSet.has(f)) return { file: f }; }
    return dots ? {} : { pkg: mod.split('.')[0].toLowerCase() };
  };

  // ---- per-file pass
  const files = [];
  const byLanguage = {};
  const signals = Object.fromEntries(Object.keys(SIGNALS).map((k) => [k, []]));
  const signalCounts = Object.fromEntries(Object.keys(SIGNALS).map((k) => [k, 0]));
  const env = new Map();
  const datasources = [];
  const addSource = (name, evidence) => { if (!datasources.some((d) => d.name === name)) datasources.push({ name, evidence }); };
  const ENGINES = { postgresql: 'PostgreSQL', postgres: 'PostgreSQL', mysql: 'MySQL', sqlite: 'SQLite', mongodb: 'MongoDB', mongo: 'MongoDB', sqlserver: 'SQL Server', cockroachdb: 'CockroachDB', redis: 'Redis', mariadb: 'MariaDB' };
  let totalLoc = 0; let testFiles = 0;
  for (const p of all) {
    const base = path.posix.basename(p);
    const ext = base.includes('.') ? base.slice(base.lastIndexOf('.') + 1).toLowerCase() : '';
    const lang = LANGS[ext] || (/^Dockerfile/.test(base) ? 'Docker' : null);
    if (!lang || (lang === 'JSON' && !/^(package|tsconfig|vercel|firebase|components)\.json$/.test(base))) { notRead.other++; continue; }
    if (LOCKFILES.includes(base) || /\.min\.(js|css)$/.test(base) || /\.(d\.ts|map|snap)$/.test(base)) { notRead.generated++; continue; }
    const text = readText(path.join(root, p));
    if (text == null) { notRead.large++; if (tooLarge.length < 8) tooLarge.push(p); continue; }
    if (base === 'schema.prisma') { const m = text.match(/datasource\s+\w+\s*{[^}]*?provider\s*=\s*"(\w+)"/); if (m && ENGINES[m[1]]) addSource(ENGINES[m[1]], p); }
    if (/compose.*\.ya?ml$/.test(base)) for (const m of text.matchAll(/image:\s*["']?(?:[\w.-]+\/)*(postgres|mysql|mariadb|mongo|redis)\b/g)) addSource(ENGINES[m[1]], p);
    if (/^drizzle\.config\./.test(base)) { const m = text.match(/dialect:\s*['"](\w+)['"]/); if (m && ENGINES[m[1]]) addSource(ENGINES[m[1]], p); }
    const lines = text.split('\n');
    const loc = lines.reduce((n, l) => n + (l.trim() ? 1 : 0), 0);
    const role = roleOf(p);
    if (role.kind === 'test') testFiles++;
    const isCode = CODE_LANGS.has(lang);
    if (isCode) { (byLanguage[lang] ||= { files: 0, loc: 0 }).files++; byLanguage[lang].loc += loc; totalLoc += loc; }
    const f = { path: p, lang, loc, layer: role.layer, kind: role.kind, imports: [], packages: [], symbols: [], routes: [], tables: [], actions: [], signals: {} };
    if (['Prisma', 'SQL', 'Python', 'TypeScript', 'JavaScript'].includes(lang)) f.tables = tablesOf(text, lang, base);
    if (isCode && role.kind !== 'test') { try { const shapes = shapesOf(text, lang); if (shapes.length) f.shapes = shapes; } catch { /* shapes are leads: a file that cannot be read for them is skipped */ } }
    if (isCode && lang !== 'CSS' && lang !== 'HTML') {
      f.symbols = symbolsOf(text, lang);
      f.routes = routesOf(p, text, lang);
      if (role.kind !== 'test') {
        // a tool is a way in that a model calls, so it is read like one. An agent is where a model is told what to do.
        try { const seen = readAgents(text, lang); for (const t of seen.tools) if (f.routes.length < 40) f.routes.push({ method: 'TOOL', path: t.name, line: lineAt(text, t.idx), idx: t.idx, ...(t.how ? { how: t.how } : {}), ...(t.as ? { as: t.as } : {}) }); if (seen.agents.length) f.agents = seen.agents.map(({ idx, ...a }) => a); } catch { /* leads: a file that cannot be read for them is skipped */ }
      }
      const imp = new Set(); const pk = new Set();
      if (['TypeScript', 'JavaScript', 'Vue', 'Svelte', 'Astro'].includes(lang)) {
        for (const m of text.matchAll(/(?:\bfrom\s*|\bimport\s*\(?\s*|\brequire\(\s*)['"]([^'"\n]+)['"]/g)) { const r = resolveJs(p, m[1]); if (r.file && r.file !== p) imp.add(r.file); else if (r.pkg) pk.add(r.pkg); }
        if (/^['"]use client['"]/m.test(text.slice(0, 200))) f.client = true;
        if (/^['"]use server['"]/m.test(text.slice(0, 200))) { f.serverAction = true; if (f.layer !== 'interface') { f.layer = 'interface'; f.kind = 'entry'; } }
      } else if (lang === 'Python') {
        for (const m of text.matchAll(/^\s*(?:from\s+(\.*)([\w.]*)\s+import|import\s+([\w.]+))/gm)) { const r = resolvePy(p, m[2] || m[3] || '', (m[1] || '').length); if (r.file && r.file !== p) imp.add(r.file); else if (r.pkg) pk.add(r.pkg); }
      }
      f.imports = [...imp].sort(); f.packages = [...pk].sort();
      for (const k of f.packages) if (PACKAGES[k]) addTech(PACKAGES[k], null, null, k);
    }
    // signals + env
    const scanSignals = isCode || ['YAML', 'TOML', 'JSON'].includes(lang) || /^\.env/.test(base);
    if (scanSignals) for (let i = 0; i < lines.length; i++) {
      const l = lines[i]; if (l.length > 500) continue;
      for (const m of l.matchAll(/(?:process\.env\.|import\.meta\.env\.|os\.environ(?:\.get)?\(?\[?\s*['"]|os\.getenv\(\s*['"]|Deno\.env\.get\(\s*['"]|env\(\s*['"]|ENV\[['"])([A-Z][A-Z0-9_]{2,})/g)) {
        const e = env.get(m[1]) || { name: m[1], files: [] }; if (!e.files.includes(p) && e.files.length < 5) e.files.push(p); env.set(m[1], e);
      }
      for (const [key, re] of Object.entries(SIGNALS)) {
        if (key !== 'secretLiteral' && (role.kind === 'test' || lang === 'Markdown')) continue;
        const m = l.match(re); if (!m) continue;
        f.signals[key] = (f.signals[key] || 0) + 1; signalCounts[key]++;
        if ((f.signals[key] <= 3) && signals[key].length < 400) signals[key].push({ path: p, line: i + 1, match: key === 'secretLiteral' ? '[redacted]' : m[0].slice(0, 40), layer: f.layer });
      }
    }
    files.push(f);
  }
  // .env files: names only, never values
  const envFiles = all.filter((p) => /(^|\/)\.env(\..+)?$/.test(p));
  for (const p of envFiles) { const t = readText(path.join(root, p)) || ''; for (const m of t.matchAll(/^\s*([A-Z][A-Z0-9_]{2,})\s*=/gm)) { const e = env.get(m[1]) || { name: m[1], files: [] }; e.declaredIn = p; env.set(m[1], e); } }
  let gitignore = readText(path.join(root, '.gitignore')) || '';
  const committedEnv = envFiles.filter((p) => !/\.(example|sample|template|dist|defaults?)$/.test(p));

  // rank evidence: data and interface files first, they are the most telling
  const rank = { data: 0, interface: 1, logic: 2, experience: 3, foundation: 4 };
  for (const k of Object.keys(signals)) { signals[k].sort((a, b) => rank[a.layer] - rank[b.layer]); signals[k] = signals[k].slice(0, 40).map(({ layer, ...r }) => r); }

  // where each function is used, then what each button triggers
  const read = (rel) => readText(path.join(root, rel));
  const defs = buildReferences(files.filter((f) => CODE_LANGS.has(f.lang) && f.lang !== 'CSS'), read);
  const known = new Map([...defs].filter(([, v]) => v.length === 1).map(([k, v]) => [k, v[0]]));
  for (const f of files) {
    const ext = f.path.slice(f.path.lastIndexOf('.') + 1).toLowerCase();
    if (!(['tsx', 'jsx', 'vue', 'svelte', 'astro', 'html', 'swift', 'kt', 'dart'].includes(ext) || (f.layer === 'experience' && ['js', 'ts'].includes(ext)))) continue;
    const text = read(f.path); if (!text) continue;
    f.actions = actionsOf(text, f.lang, { imported: importedNames(text, (spec) => resolveJs(f.path, spec).file), known });
  }
  // what each way in takes, checks, calls and reaches: read the handler itself, not the whole file
  const shapeHome = new Map();
  for (const f of files) for (const sh of f.shapes || []) if (!shapeHome.has(sh.name)) shapeHome.set(sh.name, f.path);
  for (const f of files) for (const a of f.actions || []) if (a.takes && !shapeHome.has(a.takes)) delete a.takes;
  const byPath = new Map(files.map((f) => [f.path, f]));
  const texts = new Map(); const textOf = (rel) => { if (!texts.has(rel)) texts.set(rel, read(rel)); return texts.get(rel); };
  // only packages that end somewhere a reader cares about: an outside service or a datastore
  const followed = (pkg) => { const t = PACKAGES[pkg]; return t && (t.ext || t.store || t.category === 'orm' || t.category === 'database') ? pkg : null; };
  const binds = new Map();
  const bindingsOf = (rel) => { if (!binds.has(rel)) { const f = byPath.get(rel); const t = f && textOf(rel); binds.set(rel, t ? packageBindings(t, f.lang, (spec) => followed(f.lang === 'Python' ? spec.split('.')[0].toLowerCase() : resolveJs(rel, spec).pkg)) : new Map()); } return binds.get(rel); };
  const importsOf = (f, text) => ['TypeScript', 'JavaScript'].includes(f.lang) ? importedNames(text, (spec) => resolveJs(f.path, spec).file) : f.lang === 'Python' ? importedNamesPy(text, (mod, dots) => resolvePy(f.path, mod, dots).file) : new Map();
  for (const f of files) {
    if (!f.routes.some((r) => r.idx != null)) continue;
    const text = textOf(f.path);
    const imported = text ? importsOf(f, text) : new Map();
    const shared = text ? fileGuards(text, f.lang) : [];
    for (const r of f.routes) {
      const { idx, how } = r; delete r.idx; delete r.how;
      if (idx == null || !text) continue;
      try {
        const spans = handlerSpans(text, idx, f.lang, how);
        const near = withLocalCalls(text, spans); // the handler, and the helpers it calls in its own file
        const calls = callsOf(text, spans, { known, imported }).filter((c) => c.file !== f.path);
        for (const c of calls) {
          // what the called function reaches, read from its own body
          const g = c.type === 'function' && byPath.get(c.file); const gt = g && textOf(c.file); if (!gt) continue;
          const body = bodyOf(gt, c.target); const at = body.length > 10 ? gt.indexOf(body) : -1; if (at < 0) continue;
          const reach = usesIn(gt, [{ start: at, end: at + body.length }], bindingsOf(c.file), importsOf(g, gt), bindingsOf); if (reach.length) c.uses = reach;
        }
        if (calls.length) r.calls = calls;
        // on a tool's own first line, the helper that declares it comes from an AI kit. That is the declaration, not a call to a model.
        const reach = usesIn(text, near, bindingsOf(f.path), imported, bindingsOf, new Set(calls.flatMap((c) => [c.target, c.through]))).filter((u) => r.method !== 'TOOL' || u.line !== r.line); if (reach.length) r.uses = reach;
        for (const c of calls) delete c.through;
        if (NO_CALLER.includes(r.method)) continue; // a command or a tool has no caller to check and no request to shape
        const guards = guardsIn(text, near);
        for (const g of shared) if (g.idx < idx && !guards[g.id]) guards[g.id] = g.line;
        if (Object.keys(guards).length) r.guards = guards;
        const named = takesOf(text, spans, shapeHome);
        if (named) r.takes = named;
        else {
          const made = inlineShape(text, spans[0]);
          if (made) { const name = ['ACTION', 'QUERY', 'MUTATION'].includes(r.method) ? `${r.path} input` : `${r.method} ${r.path} body`; (f.shapes ||= []).push({ name, ...made }); r.takes = name; }
        }
      } catch { /* leave the way in as the scanner found it */ }
    }
  }
  const importedBy = {};
  for (const f of files) for (const i of f.imports) importedBy[i] = (importedBy[i] || 0) + 1;
  for (const f of files) f.importedBy = importedBy[f.path] || 0;

  const languages = Object.entries(byLanguage).map(([name, v]) => ({ name, ...v, share: totalLoc ? +(v.loc / totalLoc).toFixed(3) : 0 })).sort((a, b) => b.loc - a.loc);
  for (const l of languages.slice(0, 6)) if (!['CSS', 'HTML', 'SQL', 'Prisma', 'Shell', 'GraphQL', 'Terraform'].includes(l.name) && l.share > 0.02) addTech({ name: l.name, category: 'language' }, null);
  const readme = all.find((p) => /^readme(\.md|\.mdx|\.rst|\.txt)?$/i.test(p)) || null;
  const readmeText = readme ? (readText(path.join(root, readme)) || '') : '';
  return {
    r3poScan: '0.3', name: pkgName || path.basename(root), description, license,
    readme: readme && { path: readme, excerpt: readmeText.replace(/<[^>]+>/g, '').replace(/!\[[^\]]*\]\([^)]*\)/g, '').split('\n').filter((l) => l.trim()).slice(0, 14).join('\n').slice(0, 1200) },
    git: gitInfo(root, people),
    // who the repo says owns what: the handles in a CODEOWNERS file, in file order. Addresses are left out.
    owners: (readText(path.join(root, all.find((p) => /^(\.github\/|docs\/)?CODEOWNERS$/.test(p)) || '\0')) || '').split('\n').map((l) => l.replace(/#.*$/, '').trim().split(/\s+/)).filter((x) => x.length > 1).map(([pattern, ...who]) => ({ pattern, owners: who.filter((w) => w.startsWith('@')) })).filter((r) => r.owners.length).slice(0, 200),
    totals: { files: files.length, codeFiles: files.filter((f) => CODE_LANGS.has(f.lang)).length, loc: totalLoc, testFiles },
    coverage: { found: all.length, read: files.length, notRead, tooLarge, skipped, capped, limits: { files: MAX_FILES, bytes: MAX_FILE_BYTES } },
    languages, manifests, scripts,
    stack: [...stack.values()].sort((a, b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name)),
    lockfiles: all.filter((p) => LOCKFILES.includes(path.posix.basename(p))),
    ci: all.filter((p) => p.startsWith('.github/workflows/') || p === '.gitlab-ci.yml' || p.startsWith('.circleci/')),
    env: [...env.values()].sort((a, b) => a.name.localeCompare(b.name)),
    datasources, envFiles, committedEnv, envIgnored: /^\s*\.env/m.test(gitignore),
    agentFiles: agentFiles(all, read),
    docs: all.filter((p) => /\.(md|mdx)$/i.test(p) && p.split('/').length <= 2).slice(0, 20),
    docsFound: (() => {
      const out = []; const first = (re) => all.find((p) => re.test(p));
      if (readme) out.push({ kind: 'readme', path: readme, note: `${readmeText.split('\n').filter((l) => l.trim()).length} lines` });
      const folder = all.filter((p) => /^(docs?|documentation|wiki)\/.*\.(md|mdx|rst|txt)$/i.test(p)); if (folder.length) out.push({ kind: 'docs-folder', path: folder[0].split('/')[0] + '/', note: `${folder.length} pages` });
      for (const [kind, re] of [['api-spec', /(^|\/)(openapi|swagger)[\w.-]*\.(ya?ml|json)$|\.postman_collection\.json$/i], ['architecture', /(^|\/)(architecture|design|adr)[\w-]*(\.md|\/)/i], ['contributing', /^(\.github\/)?contributing(\.md)?$/i], ['changelog', /^(changelog|history|releases)(\.md)?$/i], ['env-example', /(^|\/)\.env\.(example|sample|template)$/], ['license', /^licen[sc]e(\.md|\.txt)?$/i], ['agent-guide', /^(AGENTS|CLAUDE|GEMINI)\.md$|^\.cursorrules$|^\.github\/copilot-instructions\.md$/]]) { const p = first(re); if (p) out.push({ kind, path: p }); }
      return out;
    })(),
    signalCounts, signals, files,
  };
}
