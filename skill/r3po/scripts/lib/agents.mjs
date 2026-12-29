// Agents, tools and prompts. They are read by shape, not by framework: something given a name, a description and a schema is a tool,
// and a call that hands a model its instructions or its tools is an agent. Every result is a lead for the reader, like the rest of the scan.
import { lineAt, balanced } from './trace.mjs';

const NAME = '[\\w.:/-]{1,64}';
const key = (names) => new RegExp(`(?<![\\w$])["']?(?:${names})["']?\\s*[:=](?![=>])`);
const K = {
  // what the model is told. `prompt` comes last: in some kits it is the task, not the instructions.
  told: key('instructions|instruction|system|systemPrompt|system_prompt|system_message|systemMessage|systemInstruction|system_instruction|backstory|goal|state_modifier|stateModifier|messageModifier'),
  role: /["']?role["']?\s*[:=]\s*["'](?:system|developer)["']/,
  prompt: key('prompt'),
  model: key('model|llm|model_client|modelId|model_id|model_name'),
  tools: key('tools|allowedTools|allowed_tools|functions|toolsets'),
  hands: key('handoffs|subAgents|sub_agents|subagents|agents|team|participants'),
  mcp: key('mcpServers|mcp_servers'),
  // a cap on steps, turns, calls or spend
  limit: key('maxTurns|max_turns|maxSteps|max_steps|stopWhen|stop_when|maxIterations|max_iterations|max_iter|recursionLimit|recursion_limit|maxToolCalls|max_tool_calls|tool_calls_limit|request_limit|usage_limits|maxLlmCalls|max_llm_calls|runLimit|run_limit|maxBudgetUsd|max_budget_usd|max_consecutive_auto_reply'),
};
// the names at the top level of a list or an object: [a, b.c, 'Read', tool({...})] -> a, c, Read
function names(body, object) {
  let flat = '', depth = 0;
  for (const ch of body) { if ('([{'.includes(ch)) depth++; else if (')]}'.includes(ch)) depth--; else if (depth === 0) flat += ch; if (depth === 0 && ')]}'.includes(ch)) flat += ' '; }
  const out = [];
  for (const part of flat.split(',')) { const m = object ? /^\s*["']?([\w$.-]+)["']?\s*(?::|$)/.exec(part) : /(['"`])([^'"`]{1,64})\1|([A-Za-z_$][\w$.]*)\s*$/.exec(part.trim()); const n = m && (object ? m[1] : m[2] || m[3]); if (n && !/^(await|new|true|false|null|None|undefined)$/.test(n)) out.push(n.replace(/\.(asTool|as_tool)$/, '').split('.').pop()); }
  // a list of tools written out in place has no names at the top: take each one's own name
  if (!out.length && !object) for (const m of body.matchAll(new RegExp(`["']?name["']?\\s*:\\s*(['"\`])(${NAME})\\1`, 'g'))) out.push(m[2]);
  return [...new Set(out)].slice(0, 24);
}
// the same text with everything inside nested brackets blanked, so a key is only found at the top level and indexes stay true
const top = (body) => { let out = '', depth = 0; for (const ch of body) { if (')]}'.includes(ch)) depth--; out += depth > 0 && ch !== '\n' ? ' ' : ch; if ('([{'.includes(ch)) depth++; } return out; };
const GENERIC = /^(options|opts|agent|config|cfg|result|response|res|client|graph|app|runner|params|settings)$/i;
// the name an object gives itself at its own top level: tool({ name: 'x' }), tool(fn, { name: 'x' })
const OWN_NAME = /(?<![\w$])["']?name["']?\s*[:=]\s*['"`]/;
const NAMED = new RegExp(`(?<![\\w$])["']?(?:name|id)["']?\\s*[:=]\\s*(['"\`])([^'"\`\\n]{1,64})\\1`);
function ownName(args) { const flat = top(args); for (let i = flat.indexOf('{'); i >= 0; i = flat.indexOf('{', i + 1)) { const o = balanced(args, i).body; const m = NAMED.exec(top(o)); if (m) return NAMED.exec(o.slice(m.index))[2]; } return null; }
// the list or object that follows a key, here or in a constant of this file: tools: [a, b] | tools: TOOLS
function listAfter(args, re, text) {
  const m = re.exec(top(args)); if (!m) return null;
  let src = args, i = m.index + m[0].length; while (/\s/.test(src[i])) i++;
  const id = /^[A-Za-z_$][\w$]*(?=\s*[,)}\n]|$)/.exec(src.slice(i, i + 80));
  if (id) { const def = new RegExp(`(?:^|[^\\w$.])${id[0]}\\s*(?::[^=\\n]+)?=\\s*(?=[\\[{])`).exec(text); if (!def) return [id[0]]; src = text; i = def.index + def[0].length; }
  if (src[i] !== '[' && src[i] !== '{') return [];
  return names(balanced(src, i, src[i], src[i] === '[' ? ']' : '}').body, src[i] === '{');
}
// a string written in place, or the string a constant of this file holds: model: 'x' | model: MODEL
const lit = (s, text) => /(['"`])([^'"`\n]{2,80})\1/.exec(s)?.[2] || ((id) => id && new RegExp(`(?:^|[^\\w$.])${id}\\s*(?::[^=\\n]+)?=\\s*(['"\`])([^'"\`\\n]{2,80})\\1`).exec(text)?.[2])(/^\s*([A-Za-z_$][\w$]*)\s*$/.exec(s)?.[1]) || null;

/**
 * Tools declared in a file: [{ name, idx, how?, as? }]. `idx` and `how` let the handler pass read a tool the way it reads a route.
 * `as` is the variable or function that holds the tool, when that is not its name: an agent lists its tools by that.
 */
export function toolsOf(text, lang) {
  const out = []; const add = (name, idx, how, as, owner) => { if (name && out.length < 40 && !out.some((t) => t.name === name)) out.push({ name, idx, ...(how ? { how } : {}), ...(as && as !== name ? { as } : {}), ...(owner ? { owner } : {}) }); };
  if (lang === 'Python') {
    // `tool` under another name: from agents.decorators import tool as oa_tool
    const deco = ['tool', 'tool_plain', 'function_tool', 'beta_tool', 'beta_async_tool', 'kernel_function', ...[...text.matchAll(/\b(?:tool|function_tool|beta_tool)\s+as\s+(\w+)/g)].map((m) => m[1])].join('|');
    for (const m of text.matchAll(new RegExp(`^[ \\t]*@(?:([\\w.]+)\\.)?(?:${deco})\\b`, 'gm'))) {
      let i = m.index + m[0].length, args = '';
      if (text[i] === '(') { const b = balanced(text, i, '(', ')'); args = b.body; i = b.end + 1; }
      const def = /^[ \t]*\n(?:[ \t]*@[^\n]*\n)*[ \t]*(?:async\s+)?def\s+(\w+)/.exec(text.slice(i, i + 600)); if (!def) continue;
      add((new RegExp(`^\\s*(['"])(${NAME})\\1`).exec(args) || new RegExp(`\\bname(?:_override)?\\s*=\\s*(['"])(${NAME})\\1`).exec(args))?.[2] || def[1], m.index + m[0].search(/@/), null, def[1], m[1]);
    }
  } else if (lang === 'TypeScript' || lang === 'JavaScript') {
    // `tool` under another name: import { tool as aiTool }
    const fn = ['tool', 'dynamicTool', 'betaTool', 'betaZodTool', 'createTool', 'new\\s+FunctionTool', ...[...text.matchAll(/\btool\s+as\s+([\w$]+)/g)].map((m) => m[1])].join('|');
    // tool('name', ...), server.tool('name', ...), server.registerTool('name', ...)
    for (const m of text.matchAll(new RegExp(`(?:(?:const|let|var)\\s+([\\w$]+)\\s*(?::[^=\\n]+)?=\\s*)?(?<![\\w$])(?:[\\w$]+\\.)?(?:registerTool|${fn})\\(\\s*(['"\`])(${NAME})\\2`, 'g'))) add(m[3], m.index + m[0].search(/(?:[\w$]+\.)?[\w$]+\(\s*['"`]/), 'call', m[1]);
    // tool({ name, ... }) and tool(fn, { name }), or named by what it is assigned to: const search = tool({...}), search: tool({...})
    for (const m of text.matchAll(new RegExp(`(?:(?:const|let|var)\\s+([\\w$]+)\\s*(?::[^=\\n]+)?=\\s*|(?<![\\w$])([\\w$]+)\\s*:\\s*)?(?<![\\w$.])(?:${fn})\\(\\s*(?=[{(A-Za-z_$])`, 'g'))) {
      const open = m.index + m[0].lastIndexOf('('); const args = balanced(text, open, '(', ')').body;
      add(ownName(args) || m[1] || m[2], m.index + m[0].search(/\S/), 'call', m[1] || m[2]);
    }
  }
  // a tool written out for the API: { name, description, input_schema | parameters }. It has no handler in place.
  if (['Python', 'TypeScript', 'JavaScript'].includes(lang)) for (const m of text.matchAll(new RegExp(`(["']?)name\\1\\s*:\\s*(['"\`])(${NAME})\\2\\s*,\\s*["']?description["']?\\s*:`, 'g'))) if (/["']?(?:input_schema|inputSchema|parameters)["']?\s*:/.test(text.slice(m.index, m.index + 1500))) add(m[3], m.index, 'line');
  return out;
}

/**
 * Places in a file where a model is told what to do or handed tools: [{ name, kind, idx, model?, prompt?, tools, handsOff, limit? }].
 * kind is "agent" when it is given tools or other agents, "call" when it is one call to a model. prompt and limit are indexes into the text.
 */
export function agentsOf(text, lang) {
  const py = lang === 'Python'; if (!py && lang !== 'TypeScript' && lang !== 'JavaScript') return [];
  const out = []; const spans = []; const sdk = /claude[-_]agent[-_]sdk|claude[-_]code/.test(text);
  // the function this call sits in, if it sits in one: deeper indentation in Python, an open brace elsewhere
  const enclosing = (idx) => {
    const start = Math.max(0, idx - 2500), head = text.slice(start, idx); const m = [...head.matchAll(py ? /^([ \t]*)(?:async\s+)?def\s+(\w+)/gm : /(?:function\s+([\w$]+)\s*\(|(?:const|let|var)\s+([\w$]+)\s*(?::[^=\n]+)?=\s*(?:async\s*)?(?:\([^)]*\)|[\w$]+)\s*(?::[^=\n]+)?=>)/g)].at(-1); if (!m) return null;
    if (py) return /^[ \t]*/.exec(text.slice(text.lastIndexOf('\n', idx) + 1))[0].length > m[1].length ? m[2] : null;
    let depth = 0; for (const ch of head.slice(m.index)) depth += ch === '{' ? 1 : ch === '}' ? -1 : 0; return depth > 0 ? m[1] || m[2] : null;
  };
  const add = (idx, open, close, given, callee, always) => {
    if (out.length >= 20) return;
    let from = open, args = balanced(text, open, text[open], close, 9000).body;
    // the agent kit keeps what matters one level down: query({ prompt, options: { systemPrompt, allowedTools, ... } })
    const inner = callee === 'query' && /(?<![\w$])options\s*:\s*\{/.exec(top(args)); if (inner) { from = open + 1 + inner.index + inner[0].length - 1; args = balanced(text, from, '{', '}', 9000).body; }
    const flat = top(args); const at = (re, src = flat) => { const m = re.exec(src); return m ? from + 1 + m.index : null; };
    const tools = listAfter(args, K.tools, text), hands = listAfter(args, K.hands, text), mcp = listAfter(args, K.mcp, text);
    const told = at(K.told) ?? at(K.role, args) ?? (inner ? null : at(K.prompt));
    if (!always && !tools && !hands && told == null) return; // an Agent(...) with none of these is some other class
    const m = K.model.exec(flat); const model = (m ? lit(args.slice(m.index + m[0].length, m.index + m[0].length + 140).split(/\n|,\s*["']?\w+["']?\s*[:=]/)[0], text) : null) || (py ? /^\s*(['"])([\w.:/-]{3,80})\1\s*[,)]/.exec(args + ')')?.[2] : null) || null;
    const said = OWN_NAME.exec(flat) || NAMED.exec(flat);
    const name = (said && NAMED.exec(args.slice(said.index))[2]) || (given && !GENERIC.test(given) ? given : null) || enclosing(idx) || given || callee;
    // a limit is sometimes kept one level down: defaultOptions: { maxSteps: 12 }
    const kept = /(?<![\w$])["']?(?:defaultOptions|default_options|runConfig|run_config|modelSettings|model_settings)["']?\s*[:=]\s*[\w.]*[({]/.exec(flat);
    const limit = at(K.limit) ?? (kept ? ((i) => { const m = K.limit.exec(args.slice(i, i + 600)); return m ? from + 1 + i + m.index : null; })(kept.index) : null);
    spans.push([open, open + args.length + 2]);
    out.push({ name, ...(given && given !== name ? { as: given } : {}), kind: (tools && tools.length) || (hands && hands.length) || (mcp && mcp.length) || /Agent|agent|query|Options/.test(callee) ? 'agent' : 'call', idx, ...(model ? { model } : {}), ...(told != null ? { prompt: told } : {}), tools: [...(tools || []), ...(mcp || []).map((x) => 'mcp: ' + x)], handsOff: hands || [], ...(limit != null ? { limit } : {}) });
  };
  if (py) {
    for (const m of text.matchAll(/(?:^|[^\w.])(?:(\w+)\s*(?::[^=\n]+)?=\s*(?:await\s+)?)?((?:[\w.]*\.)?(?:[A-Z]\w*)?Agent|(?:[\w.]*\.)?create_\w*agent|ClaudeAgentOptions|ClaudeCodeOptions)\s*\(/gm)) {
      if (/\b(?:class|def)\s+$/.test(text.slice(Math.max(0, m.index - 12), m.index + m[0].length - m[2].length - 1).replace(/\w+\s*=\s*$/, ''))) continue;
      if (/\b(?:class|def)\s+[\w.]*$/.test(text.slice(Math.max(0, m.index - 20), m.index + m[0].lastIndexOf(m[2]) + m[2].length))) continue;
      add(m.index + m[0].lastIndexOf(m[2]), m.index + m[0].length - 1, ')', m[1], m[2].split('.').pop());
    }
    for (const m of text.matchAll(/[\w.]*\.(?:messages\.(?:create|stream)|responses\.(?:create|stream|parse)|chat\.completions\.(?:create|parse)|tool_runner|generate_content|converse)\s*\(/g)) add(m.index, m.index + m[0].length - 1, ')', null, 'model call', true);
  } else {
    for (const m of text.matchAll(/(?:(?:const|let|var)\s+([\w$]+)\s*(?::[^=\n]+)?=\s*(?:await\s+)?)?(?:new\s+((?:[\w$]+\.)*[\w$]*Agent)|(?<![\w$.])((?:[\w$]*Agent\.create)|create[\w$]*Agent|query))\s*(?:<[^>\n]*>)?\(\s*\{/g)) {
      if (m[3] === 'query' && !sdk) continue; // query({ ... }) is an agent only in the agent kit; anywhere else it is a database call
      add(m.index, m.index + m[0].length - 1, '}', m[1], m[2] || m[3], m[3] === 'query');
    }
    for (const m of text.matchAll(/(?<![\w$])(?:generateText|streamText|generateObject|streamObject|[\w$.]*\.(?:messages\.(?:create|stream)|responses\.(?:create|stream|parse)|chat\.completions\.(?:create|parse)|toolRunner|generateContent|converse))\s*\(\s*\{/g)) add(m.index, m.index + m[0].length - 1, '}', null, 'model call', true);
  }
  // a limit is often set where the agent is started, not where it is made: run(agent, input, { maxTurns: 5 })
  const lims = [...text.matchAll(new RegExp(K.limit.source, 'g'))].map((m) => m.index).filter((i) => !spans.some(([a, b]) => i > a && i < b)); // one inside an agent's own arguments is that agent's
  for (const a of out) {
    const v = a.as || a.name; if (a.limit != null || !lims.length || !/^[\w$]+$/.test(v)) continue;
    const word = new RegExp(`(?<![\\w$.])${v.replace(/\$/g, '\\$&')}(?![\\w$])`);
    // the call the limit is an argument of, from the start of its line: `run(agent, q, { maxTurns: 5 })`, `agent.generate(q, { maxSteps: 5 })`
    const callAt = (i) => { let d = 0; for (let k = i - 1; k >= Math.max(0, i - 800); k--) { if (text[k] === ')') d++; else if (text[k] === '(' && d-- === 0) return Math.max(text.lastIndexOf('\n', k) + 1, k - 80); } return -1; };
    const hit = lims.find((i) => { if (i < a.idx) return false; const from = callAt(i); return from >= 0 && word.test(text.slice(from, i)); }); if (hit != null) a.limit = hit;
  }
  return out.map((a) => ({ ...a, line: lineAt(text, a.idx), ...(a.prompt != null ? { prompt: lineAt(text, a.prompt) } : {}), ...(a.limit != null ? { limit: lineAt(text, a.limit) } : {}) }));
}

const front = (text, k) => new RegExp(`^${k}:[ \\t]*["']?([^\\n"']{1,200})`, 'm').exec((/^---\n([\s\S]*?)\n---/.exec(text) || [])[1] || '')?.[1]?.trim() || null;
/**
 * Files that tell an agent what to do or give it tools: [{ kind, name, path, note? }].
 * guide, skill, subagent and command are for coding agents working on the repo. mcp is a server set up for them. prompt is a prompt kept in its own file.
 * Only names are read from a server's settings: never its env or headers, which can hold secrets.
 */
export function agentFiles(all, read) {
  const out = []; const add = (kind, name, p, note) => { if (out.length < 60) out.push({ kind, name, path: p, ...(note ? { note: String(note).replace(/\s+/g, ' ').slice(0, 140) } : {}) }); };
  for (const p of all) {
    const base = p.slice(p.lastIndexOf('/') + 1), dir = p.slice(0, Math.max(0, p.lastIndexOf('/')));
    if (/^(AGENTS|CLAUDE|GEMINI)\.md$/.test(base) || /^\.(cursorrules|windsurfrules|clinerules)$/.test(base) || p === '.github/copilot-instructions.md' || /^\.cursor\/rules\/[^/]+$/.test(p)) add('guide', dir ? `${base} in ${dir}/` : base, p);
    else if (base === 'SKILL.md') { const t = read(p) || ''; add('skill', front(t, 'name') || dir.split('/').pop() || 'skill', p, front(t, 'description')); }
    else if (/^\.claude\/agents\/.+\.md$/.test(p)) { const t = read(p) || ''; add('subagent', front(t, 'name') || base.replace(/\.md$/, ''), p, front(t, 'description')); }
    else if (/^\.claude\/commands\/.+\.md$/.test(p)) add('command', '/' + p.slice('.claude/commands/'.length).replace(/\.md$/, '').replace(/\//g, ':'), p, front(read(p) || '', 'description'));
    else if (/^(\.mcp|mcp)\.json$/.test(base) || /^\.(cursor|vscode)\/mcp\.json$/.test(p)) { try { const j = JSON.parse(read(p) || '{}'); for (const [name, v] of Object.entries(j.mcpServers || j.servers || {})) add('mcp', name, p, v?.url ? 'Connects to ' + String(v.url).replace(/^(\w+:\/\/[^/?#]+).*$/, '$1') : v?.command ? 'Runs ' + String(v.command).split(/[\\/]/).pop() : ''); } catch { /* not JSON: nothing to list */ } }
    else if (/(^|\/)prompts?\/[^/]+\.(md|txt|prompt|jinja2?|j2|mustache|hbs|ya?ml)$/i.test(p) || /\.prompt(\.\w+)?$/i.test(base)) add('prompt', base, p);
  }
  return out;
}

/**
 * Everything in one file: { tools, agents }. On top of the two readings above it ties them together:
 * a tool attached by a decorator on the agent (`@support.tool`) is listed on that agent, and a plain function
 * that an agent is handed (`tools=[get_balance]`) is a tool, at the line where the function starts.
 */
export function readAgents(text, lang) {
  const tools = toolsOf(text, lang), agents = agentsOf(text, lang);
  for (const t of tools) { const a = t.owner && agents.find((x) => (x.as || x.name) === t.owner); if (a && !a.tools.includes(t.as || t.name)) a.tools.push(t.as || t.name); }
  const known = new Set(tools.flatMap((t) => [t.name, t.as])), py = lang === 'Python';
  for (const a of agents) for (const name of a.tools) {
    if (known.has(name) || !/^[A-Za-z_$][\w$]*$/.test(name) || tools.length >= 40) continue;
    const def = new RegExp(py ? `^(?:async\\s+)?def\\s+${name}\\s*\\(` : `^(?:export\\s+)?(?:async\\s+)?function\\s+${name.replace(/\$/g, '\\$&')}\\s*\\(`, 'm').exec(text);
    if (def) { tools.push({ name, idx: def.index }); known.add(name); }
  }
  return { tools: tools.map(({ owner, ...t }) => t), agents };
}
