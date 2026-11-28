// Traceability: what each button does, what each table holds, and where each function is used.
// All of it is pattern matching on source text. It is a lead for the reader, not a call graph proof.
import { SIGNALS } from './catalog.mjs';

const lineAt = (text, idx) => { let n = 1; for (let i = 0; i < idx && i < text.length; i++) if (text.charCodeAt(i) === 10) n++; return n; };
function balanced(text, open, o = '{', c = '}', max = 6000) {
  let d = 0;
  for (let i = open; i < text.length && i < open + max; i++) { const ch = text[i]; if (ch === o) d++; else if (ch === c && --d === 0) return { body: text.slice(open + 1, i), end: i }; }
  return { body: text.slice(open + 1, open + 1200), end: Math.min(text.length - 1, open + 1200) };
}
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const humanize = (name) => { const w = name.replace(/^(handle|on|do|_+)/i, '').replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/[_-]+/g, ' ').trim().toLowerCase(); return w ? w.charAt(0).toUpperCase() + w.slice(1) : name; };

/** Body of a named function defined in this file, or '' */
function bodyOf(text, name) {
  const re = new RegExp(`(?:\\bfunction\\s+${esc(name)}\\s*\\(|\\b(?:const|let|var)\\s+${esc(name)}\\s*(?::[^=\\n]+)?=|^\\s*(?:async\\s+)?${esc(name)}\\s*(?:=\\s*(?:async\\s*)?\\(|\\([^)\\n]*\\)\\s*\\{)|\\bdef\\s+${esc(name)}\\s*\\(|\\bfunc\\s+${esc(name)}\\s*\\()`, 'm');
  const m = re.exec(text); if (!m) return '';
  const at = m.index + m[0].length;
  if (/\bdef\s/.test(m[0])) { const rest = text.slice(at).split('\n'); const out = []; for (let i = 1; i < rest.length && i < 80; i++) { if (rest[i].trim() && !/^\s/.test(rest[i])) break; out.push(rest[i]); } return out.join('\n'); }
  const head = text.slice(m.index, at + 160);
  const wrap = /=\s*(?:React\.)?use(?:Callback|Memo)\s*\(/.exec(head);
  if (wrap) return balanced(text, m.index + wrap.index + wrap[0].length - 1, '(', ')').body;
  let i = m[0].endsWith('(') ? balanced(text, at - 1, '(', ')').end + 1 : at;
  const paren = text.slice(i, i + 40).search(/\(/);
  if (!m[0].endsWith('(') && paren >= 0 && !/=>/.test(text.slice(i, i + paren))) i = balanced(text, i + paren, '(', ')').end + 1;
  const arrow = text.indexOf('=>', i); const brace = text.indexOf('{', i);
  if (arrow >= 0 && arrow - i < 60 && (brace < 0 || arrow < brace)) { let j = arrow + 2; while (/\s/.test(text[j])) j++; return text[j] === '{' ? balanced(text, j).body : text.slice(j, text.indexOf('\n', j) < 0 ? undefined : text.indexOf('\n', j)); }
  return brace >= 0 && brace - i < 200 ? balanced(text, brace).body : '';
}

const SKIP_CALL = new Set(['if', 'for', 'while', 'switch', 'catch', 'function', 'return', 'await', 'async', 'typeof', 'new', 'fetch', 'toast', 'alert', 'confirm', 'setTimeout', 'clearTimeout', 'parseInt', 'String', 'Number', 'Boolean', 'JSON', 'console', 'require', 'super', 'Promise', 'Error', 'Date', 'encodeURIComponent', 'cn', 'print', 'len', 'str', 'int']);
function effectsOf(body, ctx, depth = 0, out = [], seen = new Set()) {
  const push = (e) => { const k = e.type + ' ' + e.target; if (!seen.has(k) && out.length < 8) { seen.add(k); out.push(e); } };
  const url = (u) => u.replace(/\$\{[^}]*\}/g, ':id').replace(/\{[^}]*\}/g, ':id').replace(/[?#].*$/, '');
  const api = (method, u) => { if (/^https?:\/\//.test(u)) { try { push({ type: 'external', target: new URL(u.replace(/:id/g, 'x')).host }); } catch { /* not a url */ } } else if (u.startsWith('/')) push({ type: 'api', target: `${method.toUpperCase()} ${url(u)}` }); };
  for (const m of body.matchAll(/\b(?:fetch|\$fetch|useFetch|ofetch)\(\s*[`'"]([^`'"]+)[`'"]\s*(?:,\s*\{[\s\S]{0,240}?method:\s*['"`](\w+)['"`])?/g)) api(m[2] || 'GET', url(m[1]));
  for (const m of body.matchAll(/\b(?:axios|api|client|http|ky|request|instance|\$http|requests|httpx)\.(get|post|put|patch|delete)\(\s*f?[`'"]([^`'"]+)/g)) api(m[1], url(m[2]));
  for (const m of body.matchAll(/\b(?:router|navigation|history|navigator)\.(?:push|replace|navigate)\(\s*[`'"]([^`'"]+)/g)) push({ type: 'navigate', target: url(m[1]) });
  for (const m of body.matchAll(/\b(?:navigate|redirect|goto)\(\s*[`'"]([^`'"]+)/g)) push({ type: 'navigate', target: url(m[1]) });
  for (const m of body.matchAll(/\blocation(?:\.href)?\s*=\s*[`'"]([^`'"]+)/g)) push({ type: 'navigate', target: url(m[1]) });
  for (const m of body.matchAll(/\bsign(In|Out|Up)\(\s*(?:['"]([\w-]+)['"])?/g)) push({ type: 'auth', target: `sign ${m[1].toLowerCase()}${m[2] ? ' with ' + m[2] : ''}` });
  for (const m of body.matchAll(/(?<![.\w$])([A-Za-z_$][\w$]*)\s*\(/g)) {
    const name = m[1]; if (SKIP_CALL.has(name) || /^(set[A-Z]|use[A-Z])/.test(name)) continue;
    if (ctx.imported.has(name)) push({ type: 'function', target: name, file: ctx.imported.get(name) });
    else if (ctx.known?.has(name) && !ctx.locals.has(name)) push({ type: 'function', target: name, file: ctx.known.get(name) });
    else if (depth < 2 && ctx.locals.has(name) && !seen.has('local ' + name)) { seen.add('local ' + name); effectsOf(bodyOf(ctx.text, name), ctx, depth + 1, out, seen); }
  }
  return out;
}

const cleanInner = (s) => s.replace(/\{\/\*[\s\S]*?\*\/\}/g, ' ').replace(/<[^>]*>/g, ' ').replace(/\{[^{}]*?(['"`])([^'"`{}]{2,40})\1[^{}]*\}/g, ' $2 ').replace(/\{[^{}]*\}/g, ' ').replace(/&\w+;/g, ' ').replace(/[{}]/g, ' ').replace(/\s+/g, ' ').trim();
function labelFor(text, idx, exprEnd, kind, handler) {
  const tagStart = text.lastIndexOf('<', idx); const tag = /^<([A-Za-z][\w.:-]*)/.exec(text.slice(tagStart, tagStart + 60))?.[1] || '';
  let i = exprEnd, d = 0; for (; i < text.length && i < exprEnd + 1500; i++) { const ch = text[i]; if (ch === '{') d++; else if (ch === '}') d--; else if (ch === '>' && d <= 0 && text[i - 1] !== '=') break; }
  const open = text.slice(tagStart, i + 1); const attr = /\b(?:aria-label|title|label|value|placeholder|alt)\s*=\s*\{?\s*["'`]([^"'`]{2,48})["'`]/.exec(open)?.[1];
  let inner = '';
  if (text[i - 1] !== '/' && tag) { const close = text.indexOf(`</${tag}`, i); if (close > 0 && close - i < 2500) inner = text.slice(i + 1, close); }
  if (kind === 'form') { const b = /<(?:[Bb]utton|input)[^>]*(?:type=["']submit["'])?[^>]*>([\s\S]{0,300}?)<\/[Bb]utton>/.exec(inner); const t = b ? cleanInner(b[1]) : ''; return (t || attr || (handler ? humanize(handler) : 'Submit')).slice(0, 48); }
  const t = cleanInner(inner);
  return ((t && t.length <= 48 ? t : '') || attr || (handler ? humanize(handler) : '') || tag || 'Control').slice(0, 48);
}

/** Buttons, forms and other controls in one UI file, with what each one triggers. */
export function actionsOf(text, lang, ctx) {
  const out = []; const add = (a) => { if (out.length < 14 && !out.some((x) => x.label === a.label && x.line === a.line)) out.push(a); };
  ctx = { ...ctx, text, locals: new Set([...text.matchAll(/(?:^|\n)\s*(?:export\s+)?(?:async\s+)?(?:function\s+|(?:const|let|var)\s+|def\s+|func\s+)([A-Za-z_$][\w$]*)/g)].map((m) => m[1])) };
  if (['TypeScript', 'JavaScript', 'Vue', 'Svelte', 'Astro', 'HTML'].includes(lang)) {
    const RE = /(?<![\w-])(on(?:Click|Submit|Press|Tap|Select)|on:(?:click|submit)(?:\|\w+)*|@(?:click|submit)(?:\.\w+)*|\((?:click|ngSubmit)\)|onclick|onsubmit|action)\s*=\s*(\{|"|')/g;
    for (const m of text.matchAll(RE)) {
      const kind = /submit|action/i.test(m[1]) ? 'form' : 'button';
      const start = m.index + m[0].length - 1;
      const { body: expr, end } = m[2] === '{' ? balanced(text, start) : { body: text.slice(start + 1, text.indexOf(m[2], start + 1)), end: text.indexOf(m[2], start + 1) };
      if (m[1] === 'action' && !/^\s*[\w.]+\s*$/.test(expr)) continue; // <form action="/url"> is handled below
      const named = /^\s*(?:(?:\w+\.)?handleSubmit\(\s*)?(?:this\.)?([A-Za-z_$][\w$]*)\s*\)?\s*(?:\(\s*\))?\s*$/.exec(expr)?.[1];
      const body = named && ctx.locals.has(named) ? bodyOf(text, named) : expr;
      const effects = named && ctx.imported.has(named) ? [{ type: 'function', target: named, file: ctx.imported.get(named) }] : effectsOf(body, ctx);
      add({ label: labelFor(text, m.index, end, kind, named), kind, handler: named || null, line: lineAt(text, m.index), effects });
    }
    for (const m of text.matchAll(/<form\b[^>]*?\baction=["'](\/[^"'{}]*|\{\{[^}]+\}\})["'][^>]*>/gi)) { const method = /method=["'](\w+)/i.exec(m[0])?.[1] || 'GET'; add({ label: labelFor(text, m.index + 1, m.index + m[0].length - 1, 'form', null), kind: 'form', handler: null, line: lineAt(text, m.index), effects: m[1].startsWith('/') ? [{ type: 'api', target: `${method.toUpperCase()} ${m[1]}` }] : [] }); }
    for (const m of text.matchAll(/\bhx-(get|post|put|patch|delete)=["']([^"']+)["']/g)) add({ label: labelFor(text, m.index, m.index + m[0].length, 'button', null), kind: 'button', handler: null, line: lineAt(text, m.index), effects: [{ type: 'api', target: `${m[1].toUpperCase()} ${m[2].replace(/\{[^}]*\}/g, ':id')}` }] });
    for (const m of text.matchAll(/\.addEventListener\(\s*['"](click|submit)['"]\s*,\s*([A-Za-z_$][\w$]*|[\s\S]{0,40}?=>\s*\{)/g)) {
      const named = /^[A-Za-z_$][\w$]*$/.test(m[2]) ? m[2] : null; const body = named ? bodyOf(text, named) : balanced(text, m.index + m[0].length - 1).body;
      const el = /getElementById\(\s*['"]([\w-]+)['"]\)|querySelector\(\s*['"]([^'"]+)['"]\)/.exec(text.slice(Math.max(0, m.index - 120), m.index));
      add({ label: (named ? humanize(named) : el ? humanize(el[1] || el[2].replace(/^[#.]/, '')) : 'Click handler').slice(0, 48), kind: m[1] === 'submit' ? 'form' : 'button', handler: named, line: lineAt(text, m.index), effects: effectsOf(body, ctx) });
    }
  } else if (['Swift', 'Kotlin', 'Dart'].includes(lang)) {
    for (const m of text.matchAll(/\bButton\(\s*"([^"]{1,48})"[^)]*\)\s*\{|\b(?:onClick|onPressed|onTap)\s*[:=]\s*(\{|\(\)\s*(?:async\s*)?\{|[A-Za-z_]\w*)/g)) {
      const brace = text.indexOf('{', m.index + (m[1] ? 0 : m[0].length - 1)); const named = m[2] && /^[A-Za-z_]\w*$/.test(m[2]) ? m[2] : null;
      const body = named ? bodyOf(text, named) : brace >= 0 ? balanced(text, brace).body : '';
      const label = m[1] || /Text\(\s*["']([^"']{1,48})/.exec(text.slice(m.index, m.index + 400))?.[1] || (named ? humanize(named) : 'Button');
      add({ label, kind: 'button', handler: named, line: lineAt(text, m.index), effects: effectsOf(body, ctx) });
    }
  }
  // keep the informative ones first: controls that trigger something
  return out.sort((a, b) => (b.effects.length > 0) - (a.effects.length > 0) || a.line - b.line).slice(0, 10);
}

/** Named imports of a JS/TS file: local name -> resolved file path. */
export function importedNames(text, resolve) {
  const map = new Map();
  for (const m of text.matchAll(/\bimport\s+(?:type\s+)?([A-Za-z_$][\w$]*)?\s*,?\s*(?:\{([^}]*)\})?\s*from\s*['"]([^'"\n]+)['"]/g)) {
    const file = resolve(m[3]); if (!file) continue;
    if (m[1]) map.set(m[1], file);
    for (const part of (m[2] || '').split(',')) { const n = part.trim().replace(/^type\s+/, '').split(/\s+as\s+/).pop().trim(); if (n) map.set(n, file); }
  }
  return map;
}

/** Tables or models defined in a schema file, with their fields. */
export function tablesOf(text, lang, base) {
  const out = []; const secret = (n) => /(password|passwd|secret|token|api[-_]?key|private[-_]?key|credential|salt|hash)$/i.test(n) && !/token[-_]?type$/i.test(n);
  const personal = (n) => !secret(n) && (SIGNALS.pii.test(n) || /^(name|username|display[-_]?name|avatar|image|picture|photo|birthday|gender|address|city|country|bio)$/i.test(n));
  const add = (name, idx, fields, source) => { if (out.length < 40 && fields.length) out.push({ name, line: lineAt(text, idx), source, fields: fields.slice(0, 40).map((f) => ({ ...f, ...(personal(f.name) ? { personal: true } : {}), ...(secret(f.name) ? { secret: true } : {}) })) }); };
  if (lang === 'Prisma') {
    for (const m of text.matchAll(/^model\s+(\w+)\s*\{/gm)) { const { body } = balanced(text, m.index + m[0].length - 1); add(m[1], m.index, [...body.matchAll(/^\s*(\w+)\s+(String|Int|BigInt|Float|Decimal|Boolean|DateTime|Json|Bytes)\b(\?|\[\])?/gm)].map((f) => ({ name: f[1], type: f[2] + (f[3] || '') })), 'orm'); }
  } else if (lang === 'SQL') {
    for (const m of text.matchAll(/create\s+table\s+(?:if\s+not\s+exists\s+)?["`[]?([\w.]+)["`\]]?\s*\(/gi)) { const { body } = balanced(text, m.index + m[0].length - 1, '(', ')'); add(m[1], m.index, body.split(/,\s*\n/).map((l) => /^\s*["`[]?(\w+)["`\]]?\s+([A-Za-z]+(?:\(\d+\))?)/.exec(l)).filter((f) => f && !/^(primary|foreign|constraint|unique|check|key|index)$/i.test(f[1])).map((f) => ({ name: f[1], type: f[2].toLowerCase() })), 'sql'); }
  } else if (lang === 'Python') {
    for (const m of text.matchAll(/^class\s+(\w+)\(([^)]*)\):/gm)) {
      if (!/Base|Model|SQLModel|Document|db\.Model/.test(m[2])) continue;
      const rest = text.slice(m.index + m[0].length).split('\n'); const fields = [];
      for (let i = 1; i < rest.length && i < 80; i++) { if (rest[i].trim() && !/^\s/.test(rest[i])) break; const f = /^\s+(\w+)\s*(?::\s*(?:Mapped\[)?([\w.| \[\]]+?)\]?\s*)?=\s*(?:mapped_column|Column|models\.|Field|db\.Column|fields\.)\(?\s*(?:db\.|models\.|sa\.)?(\w+)?/.exec(rest[i]) || /^\s+(\w+)\s*:\s*((?:Optional\[)?(?:str|int|float|bool|datetime|date|EmailStr|UUID|dict|list)\b[\w\[\], |]*)/.exec(rest[i]); if (f && !f[1].startsWith('__')) fields.push({ name: f[1], type: (f[2] || f[3] || '').trim() }); }
      add(m[1], m.index, fields, 'orm');
    }
  } else if ((lang === 'TypeScript' || lang === 'JavaScript') && /\b(pg|mysql|sqlite)Table\(|new\s+(mongoose\.)?Schema\(|defineTable\(/.test(text)) {
    for (const m of text.matchAll(/\b(?:pg|mysql|sqlite)Table\(\s*['"]([\w.]+)['"]\s*,\s*\{/g)) { const { body } = balanced(text, m.index + m[0].length - 1); add(m[1], m.index, [...body.matchAll(/^\s*(\w+):\s*(\w+)\(/gm)].map((f) => ({ name: f[1], type: f[2] })), 'orm'); }
    for (const m of text.matchAll(/(\w+)\s*=\s*new\s+(?:mongoose\.)?Schema\(\s*\{/g)) { const { body } = balanced(text, m.index + m[0].length - 1); add(m[1].replace(/Schema$/, ''), m.index, [...body.matchAll(/^\s{2,4}(\w+):\s*(?:\{\s*type:\s*)?(\w+)/gm)].map((f) => ({ name: f[1], type: f[2] })), 'orm'); }
    for (const m of text.matchAll(/(\w+):\s*defineTable\(\s*\{/g)) { const { body } = balanced(text, m.index + m[0].length - 1); add(m[1], m.index, [...body.matchAll(/^\s*(\w+):\s*v\.(\w+)/gm)].map((f) => ({ name: f[1], type: f[2] })), 'orm'); }
  }
  return out;
}

const COMMON = new Set(['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS', 'default', 'main', 'init', 'index', 'handler', 'run', 'start', 'setup', 'config', 'metadata', 'Props', 'State', 'App', 'Page', 'Layout', 'Loading', 'Error', 'NotFound', 'test', 'get', 'set', 'new', 'update', 'create', 'delete', 'name', 'data', 'type', 'value', 'id']);
const FAMILY = { TypeScript: 'js', JavaScript: 'js', Vue: 'js', Svelte: 'js', Astro: 'js' };
/** Where each symbol is used in other files. Adds `refs` and `refCount` to symbols, and import edges for languages without import resolution. */
export function buildReferences(files, readText) {
  const defs = new Map();
  for (const f of files) for (const s of f.symbols) { if (s.name.length < 3 || COMMON.has(s.name)) continue; if (!defs.has(s.name)) defs.set(s.name, []); defs.get(s.name).push(f.path); }
  if (!defs.size) return defs;
  const uses = new Map(); // name -> [{path, line}]
  for (const f of files) {
    if (!f.symbols && !f.loc) continue;
    const text = readText(f.path); if (!text) continue;
    const lines = text.split('\n'); const seen = new Set();
    for (let i = 0; i < lines.length; i++) {
      const l = lines[i]; if (l.length > 400 || /^\s*(import|from|export\s+\{|export\s+\*|use\s|package\s|#include)/.test(l)) continue;
      for (const m of l.matchAll(/[A-Za-z_$][\w$]*/g)) { const t = m[0]; if (seen.has(t) || !defs.has(t)) continue; seen.add(t); if (!uses.has(t)) uses.set(t, []); uses.get(t).push({ path: f.path, line: i + 1 }); }
    }
  }
  const byPath = new Map(files.map((f) => [f.path, f]));
  const fam = (f) => FAMILY[f.lang] || f.lang;
  for (const f of files) for (const s of f.symbols) {
    const all = (uses.get(s.name) || []).filter((u) => u.path !== f.path); if (!all.length) continue;
    const resolved = ['js', 'Python'].includes(fam(f));
    let ok = resolved ? all.filter((u) => byPath.get(u.path)?.imports.includes(f.path)) : [];
    if (!ok.length && defs.get(s.name).length === 1 && (s.name.length >= 5 || !resolved)) ok = all.filter((u) => fam(byPath.get(u.path)) === fam(f) && (!resolved || s.name.length >= 8));
    if (!ok.length) continue;
    s.refCount = ok.length; s.refs = ok.slice(0, 8);
    if (!resolved) for (const u of ok) { const uf = byPath.get(u.path); if (!uf.imports.includes(f.path)) uf.imports.push(f.path); }
  }
  return defs;
}
