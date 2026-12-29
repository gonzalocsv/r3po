// Traceability: what each button does, what each table holds, what each way in takes and checks, and where each function is used.
// All of it is pattern matching on source text. It is a lead for the reader, not a call graph proof.
import { SIGNALS, GUARD_SIGNALS } from './catalog.mjs';

export const lineAt = (text, idx) => { let n = 1; for (let i = 0; i < idx && i < text.length; i++) if (text.charCodeAt(i) === 10) n++; return n; };
export function balanced(text, open, o = '{', c = '}', max = 6000) {
  let d = 0;
  for (let i = open; i < text.length && i < open + max; i++) { const ch = text[i]; if (ch === o) d++; else if (ch === c && --d === 0) return { body: text.slice(open + 1, i), end: i }; }
  return { body: text.slice(open + 1, open + 1200), end: Math.min(text.length - 1, open + 1200) };
}
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const humanize = (name) => { const w = name.replace(/^(handle|on|do|_+)/i, '').replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/[_-]+/g, ' ').trim().toLowerCase(); return w ? w.charAt(0).toUpperCase() + w.slice(1) : name; };

/** Body of a named function defined in this file, or '' */
export function bodyOf(text, name) {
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
    // useForm({ resolver: zodResolver(loginSchema) }): when a file names one shape this way, its forms take that shape
    const resolvers = new Set([...text.matchAll(/\b[a-z]\w*Resolver\(\s*([A-Za-z_$][\w$]*)/g)].map((m) => m[1])); const resolver = resolvers.size === 1 ? [...resolvers][0] : null;
    const RE = /(?<![\w-])(on(?:Click|Submit|Press|Tap|Select)|on:(?:click|submit)(?:\|\w+)*|@(?:click|submit)(?:\.\w+)*|\((?:click|ngSubmit)\)|onclick|onsubmit|action)\s*=\s*(\{|"|')/g;
    for (const m of text.matchAll(RE)) {
      const kind = /submit|action/i.test(m[1]) ? 'form' : 'button';
      const start = m.index + m[0].length - 1;
      const { body: expr, end } = m[2] === '{' ? balanced(text, start) : { body: text.slice(start + 1, text.indexOf(m[2], start + 1)), end: text.indexOf(m[2], start + 1) };
      if (m[1] === 'action' && !/^\s*[\w.]+\s*$/.test(expr)) continue; // <form action="/url"> is handled below
      const named = /^\s*(?:(?:\w+\.)?handleSubmit\(\s*)?(?:this\.)?([A-Za-z_$][\w$]*)\s*\)?\s*(?:\(\s*\))?\s*$/.exec(expr)?.[1];
      const body = named && ctx.locals.has(named) ? bodyOf(text, named) : expr;
      const effects = named && ctx.imported.has(named) ? [{ type: 'function', target: named, file: ctx.imported.get(named) }] : effectsOf(body, ctx);
      const fields = kind === 'form' ? formFields(text, m.index) : [];
      add({ label: labelFor(text, m.index, end, kind, named), kind, handler: named || null, line: lineAt(text, m.index), effects, ...(fields.length ? { fields } : {}), ...(kind === 'form' && resolver ? { takes: resolver } : {}) });
    }
    for (const m of text.matchAll(/<form\b[^>]*?\baction=["'](\/[^"'{}]*|\{\{[^}]+\}\})["'][^>]*>/gi)) { const method = /method=["'](\w+)/i.exec(m[0])?.[1] || 'GET'; const fields = formFields(text, m.index + 1); add({ label: labelFor(text, m.index + 1, m.index + m[0].length - 1, 'form', null), kind: 'form', handler: null, line: lineAt(text, m.index), effects: m[1].startsWith('/') ? [{ type: 'api', target: `${method.toUpperCase()} ${m[1]}` }] : [], ...(fields.length ? { fields } : {}) }); }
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

// Field names, read a word at a time: customer_email and billingAddress hold personal data, email_verified does not.
const PII_WORD = new RegExp('^' + SIGNALS.pii.source.replace(/^\\b/, '').replace(/\\b$/, '') + '$', 'i');
const NOT_THE_VALUE = /^(verified|confirmed|enabled|disabled|count|template|sent|opt|consent|required|status|type|format|length|id|at|hash|domain|provider|pref|prefs|preferences|notifications?)$/i;
const wordsOf = (n) => n.replace(/([a-z0-9])([A-Z])/g, '$1_$2').split(/[^A-Za-z0-9]+/).filter(Boolean);
export const isSecret = (n) => /(password|passwd|secret|token|api[-_]?key|private[-_]?key|credential|salt|hash)$/i.test(n) && !/token[-_]?type$/i.test(n);
export const isPersonal = (n) => {
  if (isSecret(n)) return false;
  if (/^(name|username|display[-_]?name|avatar|image|picture|photo|birthday|gender|address|city|country|bio)$/i.test(n)) return true;
  const w = wordsOf(n); if (w.length > 1 && NOT_THE_VALUE.test(w.at(-1))) return false;
  for (let i = 0; i < w.length; i++) for (let j = i + 1; j <= Math.min(w.length, i + 3); j++) if (PII_WORD.test(w.slice(i, j).join('_'))) return true;
  return false;
};
const marked = (fields, max = 40) => fields.slice(0, max).map((f) => ({ ...f, ...(isPersonal(f.name) ? { personal: true } : {}), ...(isSecret(f.name) ? { secret: true } : {}) }));

// A Python class that describes a message, not a stored row: pydantic, marshmallow, serializers, typed dicts.
const SHAPE_BASE = /\b(BaseModel|TypedDict|Schema|Serializer|ModelSerializer|Struct|BaseSettings)\b/;
/** Python classes with their bases and body lines. `shape` is true when the class describes data that travels. */
function pyClasses(text) {
  const all = [...text.matchAll(/^class\s+(\w+)\(([^)]*)\):/gm)].map((m) => {
    const rest = text.slice(m.index + m[0].length).split('\n'); const body = [];
    for (let i = 1; i < rest.length && i < 80; i++) { if (rest[i].trim() && !/^\s/.test(rest[i])) break; body.push(rest[i]); }
    return { name: m[1], bases: m[2], index: m.index, body };
  });
  const shapes = new Set(); const stored = (c) => /table\s*=\s*True/.test(c.bases);
  // a class that extends a shape is a shape too, so run until nothing changes
  for (let pass = 0; pass < 3; pass++) for (const c of all) if (!shapes.has(c.name) && !stored(c) && (SHAPE_BASE.test(c.bases) || /\bSQLModel\b/.test(c.bases) || c.bases.split(',').some((b) => shapes.has(b.trim().split('.').pop())))) shapes.add(c.name);
  for (const c of all) c.shape = shapes.has(c.name);
  return all;
}
/** Tables or models defined in a schema file, with their fields. */
export function tablesOf(text, lang, base) {
  const out = [];
  const add = (name, idx, fields, source) => { if (out.length < 40 && fields.length) out.push({ name, line: lineAt(text, idx), source, fields: marked(fields) }); };
  if (lang === 'Prisma') {
    for (const m of text.matchAll(/^model\s+(\w+)\s*\{/gm)) { const { body } = balanced(text, m.index + m[0].length - 1); add(m[1], m.index, [...body.matchAll(/^\s*(\w+)\s+(String|Int|BigInt|Float|Decimal|Boolean|DateTime|Json|Bytes)\b(\?|\[\])?/gm)].map((f) => ({ name: f[1], type: f[2] + (f[3] || '') })), 'orm'); }
  } else if (lang === 'SQL') {
    for (const m of text.matchAll(/create\s+table\s+(?:if\s+not\s+exists\s+)?["`[]?([\w.]+)["`\]]?\s*\(/gi)) { const { body } = balanced(text, m.index + m[0].length - 1, '(', ')'); add(m[1], m.index, body.split(/,\s*\n/).map((l) => /^\s*["`[]?(\w+)["`\]]?\s+([A-Za-z]+(?:\(\d+\))?)/.exec(l)).filter((f) => f && !/^(primary|foreign|constraint|unique|check|key|index)$/i.test(f[1])).map((f) => ({ name: f[1], type: f[2].toLowerCase() })), 'sql'); }
  } else if (lang === 'Python') {
    for (const c of pyClasses(text)) {
      if (c.shape || !/Base|Model|SQLModel|Document|db\.Model/.test(c.bases)) continue; // a request model is a shape, not a table: see shapesOf
      const fields = [];
      for (const l of c.body) { const f = /^\s+(\w+)\s*(?::\s*(?:Mapped\[)?([\w.| \[\]]+?)\]?\s*)?=\s*(?:mapped_column|Column|models\.|Field|db\.Column|fields\.)\(?\s*(?:db\.|models\.|sa\.)?(\w+)?/.exec(l) || /^\s+(\w+)\s*:\s*((?:Optional\[)?(?:str|int|float|bool|datetime|date|EmailStr|UUID|dict|list)\b[\w\[\], |]*)/.exec(l); if (f && !f[1].startsWith('__')) fields.push({ name: f[1], type: (f[2] || f[3] || '').trim() }); }
      add(c.name, c.index, fields, 'orm');
    }
  } else if ((lang === 'TypeScript' || lang === 'JavaScript') && /\b(pg|mysql|sqlite)Table\(|new\s+(mongoose\.)?Schema\(|defineTable\(/.test(text)) {
    for (const m of text.matchAll(/\b(?:pg|mysql|sqlite)Table\(\s*['"]([\w.]+)['"]\s*,\s*\{/g)) { const { body } = balanced(text, m.index + m[0].length - 1); add(m[1], m.index, [...body.matchAll(/^\s*(\w+):\s*(\w+)\(/gm)].map((f) => ({ name: f[1], type: f[2] })), 'orm'); }
    for (const m of text.matchAll(/(\w+)\s*=\s*new\s+(?:mongoose\.)?Schema\(\s*\{/g)) { const { body } = balanced(text, m.index + m[0].length - 1); add(m[1].replace(/Schema$/, ''), m.index, [...body.matchAll(/^\s{2,4}(\w+):\s*(?:\{\s*type:\s*)?(\w+)/gm)].map((f) => ({ name: f[1], type: f[2] })), 'orm'); }
    for (const m of text.matchAll(/(\w+):\s*defineTable\(\s*\{/g)) { const { body } = balanced(text, m.index + m[0].length - 1); add(m[1], m.index, [...body.matchAll(/^\s*(\w+):\s*v\.(\w+)/gm)].map((f) => ({ name: f[1], type: f[2] })), 'orm'); }
  }
  return out;
}

// ---- shapes: named descriptions of data that travels, such as a request body or the values of a form
const SHAPE_LIBS = [['zod', /['"]zod(?:\/[\w-]+)?['"]/], ['valibot', /['"]valibot['"]/], ['yup', /['"]yup['"]/], ['joi', /['"](?:joi|@hapi\/joi)['"]/], ['typebox', /['"]@sinclair\/typebox['"]/], ['superstruct', /['"]superstruct['"]/], ['convex', /['"]convex\/values['"]/]];
const SHAPE_ALIAS = { z: 'zod', v: 'valibot', yup: 'yup', Joi: 'joi', joi: 'joi', Type: 'typebox', t: 'typebox' };
const OBJECT_CALL = '(?:([A-Za-z_$][\\w$]*)\\.)?(?:object|strictObject|looseObject|Object)\\(\\s*(?:\\)\\s*\\.shape\\(\\s*)?\\{';
const WRAPPER = new Set(['pipe', 'optional', 'nullable', 'nullish', 'lazy', 'union', 'default', 'required', 'Optional', 'Union']);
const typeOf = (value) => { const names = [...value.matchAll(/(?:^|[.(\s])([A-Za-z]\w*)\s*\(/g)].map((m) => m[1]); return (names.find((n) => !WRAPPER.has(n)) || names[0] || '').toLowerCase().slice(0, 24); };
/** Keys at the top level of an object literal body, with the text of each value. */
function topKeys(body) {
  const out = []; let d = 0, start = 0;
  const take = (seg) => { const m = /^(?:\s|\/\/[^\n]*\n|\/\*[\s\S]*?\*\/)*(['"]?)([A-Za-z_$][\w$-]*)\1\s*:\s*([\s\S]*)$/.exec(seg); if (m && out.length < 40) out.push({ name: m[2], type: typeOf(m[3]) }); };
  for (let i = 0; i < body.length; i++) { const ch = body[i]; if (ch === '(' || ch === '[' || ch === '{') d++; else if (ch === ')' || ch === ']' || ch === '}') d--; else if (ch === ',' && d === 0) { take(body.slice(start, i)); start = i + 1; } }
  take(body.slice(start));
  return out;
}
const libOf = (text, alias) => SHAPE_LIBS.find(([, re]) => re.test(text))?.[0] || SHAPE_ALIAS[alias] || null;
const pyShapeFields = (lines) => {
  const fields = []; let indent = null;
  for (const l of lines) {
    if (!l.trim() || /^\s*(#|"""|''')/.test(l)) continue;
    const ind = /^\s*/.exec(l)[0].length; if (indent == null) indent = ind; if (ind !== indent) continue;
    const m = /^\s+(\w+)\s*:\s*([^=#\n]+?)\s*(?:=.*)?(?:#.*)?$/.exec(l) || /^\s+(\w+)\s*=\s*(?:fields|serializers|ma)\.(\w+)\(/.exec(l);
    if (m && !m[1].startsWith('_') && m[1] !== 'model_config') fields.push({ name: m[1], type: m[2].trim().slice(0, 40) });
  }
  return fields;
};
/** Shapes declared by name in one file: zod, valibot, yup, Joi and TypeBox objects, pydantic models, serializers, typed dicts. */
export function shapesOf(text, lang) {
  const out = [];
  const add = (name, idx, fields, lib) => { if (out.length < 30 && fields.length && !out.some((s) => s.name === name)) out.push({ name, line: lineAt(text, idx), ...(lib ? { lib } : {}), fields: marked(fields, 24) }); };
  if (lang === 'Python') {
    for (const c of pyClasses(text)) if (c.shape && !/\bBaseSettings\b/.test(c.bases)) add(c.name, c.index, pyShapeFields(c.body), /\b(Schema|Serializer|ModelSerializer)\b/.test(c.bases) ? 'serializer' : /\bTypedDict\b/.test(c.bases) ? 'typed dict' : 'pydantic');
  } else if (['TypeScript', 'JavaScript', 'Vue', 'Svelte', 'Astro'].includes(lang)) {
    for (const m of text.matchAll(new RegExp('(?:^|\\n)[ \\t]*(?:export\\s+)?(?:const|let|var)\\s+([A-Za-z_$][\\w$]*)\\s*(?::[^=\\n]+)?=\\s*' + OBJECT_CALL, 'g'))) {
      const lib = libOf(text, m[2]); if (!lib) continue; // an object() call from a library we do not know is not a shape
      add(m[1], m.index + m[0].indexOf(m[1]), topKeys(balanced(text, m.index + m[0].length - 1).body), lib);
    }
  }
  return out;
}
/** A shape written in place, with no name of its own: .input(z.object({ ... })). Returns { line, lib, fields } or null. */
export function inlineShape(text, span) {
  const seg = text.slice(span.start, span.end); const m = new RegExp(OBJECT_CALL).exec(seg); if (!m) return null;
  const lib = libOf(text, m[1]); if (!lib) return null;
  const fields = topKeys(balanced(seg, m.index + m[0].length - 1).body);
  return fields.length ? { line: lineAt(text, span.start + m.index), lib, fields: marked(fields, 24) } : null;
}
/** Names of the inputs inside the form that starts near idx: name="email", register("email"). */
export function formFields(text, idx) {
  const start = text.lastIndexOf('<', idx); const tag = /^<([A-Za-z][\w.:-]*)/.exec(text.slice(start, start + 60))?.[1]; if (start < 0 || !tag) return [];
  const close = text.indexOf(`</${tag}`, idx); const inner = close > 0 && close - idx < 8000 ? text.slice(idx, close) : text.slice(idx, idx + 1500);
  return [...new Set([...inner.matchAll(/\bname\s*=\s*\{?\s*["'`]([A-Za-z_][\w.-]{0,40})["'`]|\bregister\(\s*["'`]([A-Za-z_][\w.-]{0,40})["'`]/g)].map((m) => m[1] || m[2]))].slice(0, 12);
}

// ---- handlers: the text of one way in, the checks its own lines show, the shape it takes and what it calls
const lineEnd = (text, i) => { const n = text.indexOf('\n', i); return n < 0 ? text.length : n; };
/** End of the statement that starts at `from`: a function with its body, a call with its arguments, a chain of calls. */
function stmtEnd(text, from, max = 9000) {
  let d = 0, opened = false;
  for (let i = from; i < text.length && i < from + max; i++) {
    const ch = text[i];
    if (ch === '(' || ch === '{' || ch === '[') { d++; opened = true; }
    else if (ch === ')' || ch === '}' || ch === ']') { if (--d < 0) return i; }
    else if (d === 0 && opened && (ch === ';' || ch === ',' || ch === '\n')) { if (ch === '\n' && /^\s*(?:[.{)]|=>|\?\.)/.test(text.slice(i + 1, i + 80))) continue; return i; }
  }
  return Math.min(text.length, from + max);
}
/** A Python handler: its decorators, the def with its parameters, and the indented body. */
function pyBlock(text, idx, maxLines = 90) {
  const m = /^([ \t]*)(?:async[ \t]+)?def[ \t]+\w+/m.exec(text.slice(idx));
  if (!m || m.index > 800) return { start: idx, end: lineEnd(text, idx) };
  const indent = m[1].length; let i = idx + m.index, d = 0;
  for (; i < text.length; i++) { const ch = text[i]; if (ch === '(' || ch === '[' || ch === '{') d++; else if (ch === ')' || ch === ']' || ch === '}') d--; else if (ch === '\n' && d <= 0) break; }
  let end = i, n = 0;
  while (end < text.length && n++ < maxLines) { const nl = lineEnd(text, end + 1); const line = text.slice(end + 1, nl); if (line.trim() && /^[ \t]*/.exec(line)[0].length <= indent) break; end = nl; }
  return { start: idx, end };
}
/** Where a handler's text sits. `how` is 'file' (the whole file is the handler), 'line', 'call' (handlers may be passed by name) or nothing. */
export function handlerSpans(text, idx, lang, how) {
  if (how === 'file') return [{ start: 0, end: Math.min(text.length, 6000) }];
  if (how === 'line') return [{ start: idx, end: lineEnd(text, idx) }];
  if (lang === 'Python') return [pyBlock(text, idx)];
  const main = { start: idx, end: stmtEnd(text, idx) }; const out = [main];
  if (how === 'call') for (const m of [...text.slice(main.start, main.end).matchAll(/[,(]\s*([A-Za-z_$][\w$]*)\s*(?=[,)])/g)].slice(0, 4)) { const body = bodyOf(text, m[1]); const at = body.length > 20 ? text.indexOf(body) : -1; if (at >= 0) out.push({ start: at, end: at + body.length }); }
  return out;
}
/** A handler's spans, then the functions of the same file that it calls: a check, or the query itself, often sits in a small helper next to the handler. One call deep. */
export function withLocalCalls(text, spans) {
  const out = [...spans]; const seen = new Set();
  for (const s of spans) for (const m of text.slice(s.start, s.end).matchAll(/(?<![\w$.])([A-Za-z_$][\w$]*)\s*\(/g)) {
    if (out.length >= spans.length + 4) return out;
    if (seen.has(m[1]) || SKIP_CALL.has(m[1])) continue; seen.add(m[1]);
    const body = bodyOf(text, m[1]); const at = body.length > 10 ? text.indexOf(body) : -1;
    if (at >= 0 && !out.some((x) => at >= x.start && at < x.end)) out.push({ start: at, end: at + body.length });
  }
  return out;
}
/** Checks the given lines show: { session: 14, input: 16 }. The number is the line of the first sign of each. */
export function guardsIn(text, spans) {
  const out = {};
  for (const [id, re] of Object.entries(GUARD_SIGNALS)) for (const s of spans) { const m = re.exec(text.slice(s.start, s.end)); if (m) { out[id] = lineAt(text, s.start + m.index); break; } }
  return out;
}
/** Checks declared once for a whole file, such as router.use(requireAuth) or APIRouter(dependencies=[...]). They cover the routes declared after them. */
export function fileGuards(text, lang) {
  const out = []; const take = (args, idx) => { for (const [id, re] of Object.entries(GUARD_SIGNALS)) if (re.test(args)) out.push({ id, idx, line: lineAt(text, idx) }); };
  if (lang === 'Python') for (const m of text.matchAll(/\b(?:APIRouter|FastAPI|Blueprint)\([^)]*?dependencies\s*=\s*\[([^\]]*)\]/g)) take(m[1], m.index);
  else for (const m of text.matchAll(/\b(?:app|router|api|server|route|routes)\.use\(\s*([^'"`\s][^\n]{0,200})/g)) take(m[1], m.index);
  return out;
}
/**
 * The named shape a handler takes: the first known shape its text mentions, preferring one that is parsed or validated there.
 * A shape checked against the route's own address (its params or query) says where, not what, so one checked against the body wins over it.
 */
export function takesOf(text, spans, known) {
  let first = null, where = null;
  for (const s of spans) {
    const seg = text.slice(s.start, s.end).replace(/response_model\s*=\s*[\w.[\]]+|->\s*[\w.[\]]+/g, (x) => ' '.repeat(x.length));
    for (const m of seg.matchAll(/[A-Za-z_$][\w$]*/g)) {
      if (!known.has(m[0])) continue;
      const checked = /^\s*(?:\(\s*\))?\s*\.(?:safeParse|parse|validate|load|model_validate)\w*(?:\(\s*([\w$.]*))?|^\s*\(\s*data\s*=/.exec(seg.slice(m.index + m[0].length, m.index + m[0].length + 60));
      if (!checked) { first ||= m[0]; continue; }
      if (!/^(?:context|ctx|params|props|query|searchParams)\b|\.(?:params|query|searchParams|args)$/.test(checked[1] || '')) return m[0];
      where ||= m[0];
    }
  }
  return where || first;
}
const localsOf = (text) => new Set([...text.matchAll(/(?:^|\n)\s*(?:export\s+)?(?:async\s+)?(?:function\s+|(?:const|let|var)\s+|def\s+|func\s+)([A-Za-z_$][\w$]*)/g)].map((m) => m[1]));
/** What a handler calls: functions defined in other files, and outside hosts. ctx is { imported, known }. */
export function callsOf(text, spans, ctx) {
  ctx = { ...ctx, text, locals: localsOf(text) }; const out = []; const seen = new Set();
  for (const s of spans) {
    const seg = text.slice(s.start, s.end); effectsOf(seg, ctx, 0, out, seen);
    // a call through an imported module or object: drafts.draft_reply(ticket)
    for (const m of seg.matchAll(/\b([A-Za-z_$][\w$]*)\.([A-Za-z_$][\w$]*)\s*\(/g)) { const k = 'function ' + m[2]; if (ctx.imported.has(m[1]) && ctx.known?.has(m[2]) && !seen.has(k) && out.length < 8) { seen.add(k); out.push({ type: 'function', target: m[2], file: ctx.known.get(m[2]), through: m[1] }); } }
    // a function handed to the framework to run first: Depends(get_db)
    for (const m of seg.matchAll(/\bDepends\(\s*([A-Za-z_]\w*)\s*\)/g)) { const k = 'function ' + m[1]; const file = ctx.imported.get(m[1]) || ctx.known?.get(m[1]); if (file && !seen.has(k) && out.length < 8) { seen.add(k); out.push({ type: 'function', target: m[1], file }); } }
  }
  // in the order the handler reaches them, each with the line it is first called on
  const first = (e) => { const re = new RegExp('(?<![\\w$])' + esc(e.target) + '(?![\\w$])'); for (let k = 0; k < spans.length; k++) { const m = re.exec(text.slice(spans[k].start, spans[k].end)); if (m) return { order: k * 1e7 + m.index, at: lineAt(text, spans[k].start + m.index) }; } return { order: 1e12 }; };
  return out.filter((e) => e.type === 'function' || e.type === 'external').map((e) => ({ e, ...first(e) })).sort((a, b) => a.order - b.order).slice(0, 8).map(({ e, at }) => (at ? { ...e, at } : e));
}
/** Names a file binds to each outside package it imports, and the variables built from them: stripe -> { Stripe, stripe }. pkgOf maps an import to a package worth following, or null. */
export function packageBindings(text, lang, pkgOf) {
  const map = new Map(); const add = (pkg, name) => { if (!pkg || !/^[A-Za-z_$][\w$]*$/.test(name || '')) return; if (!map.has(pkg)) map.set(pkg, new Set()); map.get(pkg).add(name); };
  if (lang === 'Python') {
    for (const m of text.matchAll(/^[ \t]*import[ \t]+([\w.]+)(?:[ \t]+as[ \t]+(\w+))?/gm)) add(pkgOf(m[1]), m[2] || m[1].split('.')[0]);
    for (const m of text.matchAll(/^[ \t]*from[ \t]+([\w.]+)[ \t]+import[ \t]+(\([^)]*\)|[^\n]+)/gm)) { const pkg = pkgOf(m[1]); if (pkg) for (const part of m[2].replace(/[()]/g, '').split(',')) add(pkg, part.replace(/#.*$/, '').trim().split(/\s+as\s+/).pop().trim()); }
  } else {
    for (const m of text.matchAll(/\bimport\s+(?:type\s+)?([^'"`;]{1,400}?)\s+from\s*['"]([^'"\n]+)['"]/g)) { const pkg = pkgOf(m[2]); if (pkg) for (const part of m[1].replace(/[{}]/g, ',').split(',')) add(pkg, part.trim().replace(/^type\s+/, '').replace(/^\*\s+as\s+/, '').split(/\s+as\s+/).pop().trim()); }
    for (const m of text.matchAll(/\b(?:const|let|var)\s+(\{[^}]*\}|[A-Za-z_$][\w$]*)\s*=\s*require\(\s*['"]([^'"\n]+)['"]\s*\)/g)) { const pkg = pkgOf(m[2]); if (pkg) for (const part of m[1].replace(/[{}]/g, ',').split(',')) add(pkg, part.trim().split(/\s*:\s*/).pop().trim()); }
  }
  // a variable built from a binding carries it: const stripe = new Stripe(key), client = OpenAI()
  if (map.size) for (const m of text.matchAll(/(?:^|\n)[ \t]*(?:export\s+)?(?:const\s+|let\s+|var\s+)?([A-Za-z_$][\w$]*)\s*(?::[^=\n]+)?=\s*(?:await\s+)?(?:new\s+)?([A-Za-z_$][\w$]*)\s*[.(]/g)) for (const names of map.values()) if (names.has(m[2])) names.add(m[1]);
  return map;
}
/**
 * Outside packages a stretch of code reaches, with the line of the first use of each.
 * Either through its own file's bindings, or through a name imported from a repo file that binds one, such as `db` from lib/db.ts.
 */
export function usesIn(text, spans, bindings, imported, bindingsOfFile, skip) {
  const out = [];
  const first = (names) => { const re = new RegExp('(?<![\\w$.])(?:' + names.map(esc).join('|') + ')(?![\\w$])'); for (const s of spans) { const m = re.exec(text.slice(s.start, s.end)); if (m) return lineAt(text, s.start + m.index); } return 0; };
  for (const [pkg, names] of bindings) { const line = first([...names]); if (line) out.push({ pkg, line }); }
  // `skip` holds the functions already followed on their own, so they are not counted a second time here
  // Called or read from: `db.post.count(`, `sendMail(`, a tagged sql template. A name that is only handed on does not count.
  const firstUsed = (name) => { const re = new RegExp('(?<![\\w$.])' + esc(name) + '(?=\\s*(?:\\?\\.|[.(\\[`]))'); for (const s of spans) { const m = re.exec(text.slice(s.start, s.end)); if (m) return lineAt(text, s.start + m.index); } return 0; };
  for (const [name, file] of imported || []) {
    if (skip?.has(name)) continue; const far = bindingsOfFile(file); if (!far.size) continue;
    // When the name is the client itself (`db`, `stripe`), any mention of it counts, for that package alone. Any other name from a file that holds a client
    // counts only where it is used: getServerSession(authOptions) does not send the mail that authOptions knows how to send.
    const own = [...far].filter(([, names]) => names.has(name)).map(([pkg]) => pkg);
    const line = own.length ? first([name]) : firstUsed(name);
    if (line) for (const pkg of own.length ? own : far.keys()) if (!out.some((u) => u.pkg === pkg)) out.push({ pkg, line, via: file });
  }
  return out;
}
/** Names a Python file imports from other files in the repo: local name -> resolved file path. */
export function importedNamesPy(text, resolve) {
  const map = new Map();
  for (const m of text.matchAll(/^[ \t]*from[ \t]+(\.*)([\w.]*)[ \t]+import[ \t]+(\([^)]*\)|[^\n]+)/gm)) {
    const home = resolve(m[2], m[1].length);
    for (const part of m[3].replace(/[()]/g, '').split(',')) {
      const [orig, alias] = part.replace(/#.*$/, '').trim().split(/\s+as\s+/).map((x) => x.trim()); if (!/^[A-Za-z_]\w*$/.test(orig || '')) continue;
      const file = resolve((m[2] ? m[2] + '.' : '') + orig, m[1].length) || home; // `from app.services import drafts` names a module
      if (file) map.set(alias || orig, file);
    }
  }
  return map;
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
