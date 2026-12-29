// End-to-end smoke test: builds a small throwaway repo, then runs the whole pipeline on it.
// Run with: npm test
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const CLI = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'skill', 'r3po', 'scripts', 'r3po.mjs');
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'r3po-fixture-'));
const write = (rel, text) => { const p = path.join(root, rel); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, text); };
const run = (...args) => execFileSync('node', [CLI, ...args, '--root', root], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
const fails = (...args) => { try { run(...args); return false; } catch (e) { return String(e.stdout) + String(e.stderr); } };
const fakeKey = 'sk-' + 'a1B2'.repeat(8); // built at runtime so no key-shaped string lives in this repo

// A vibe-coded support tool: FastAPI, teams in the UI, OpenAI drafts, and three things wrong with it.
write('README.md', '# Helpdesk Copilot\n\nDrafts replies to support tickets for the CX team.\n');
write('requirements.txt', 'fastapi==0.115.0\nuvicorn\nsqlalchemy>=2.0\npsycopg2-binary\nopenai==1.50.0\nsendgrid\npytest\n');
write('.env.example', 'DATABASE_URL=\nOPENAI_API_KEY=\nSENDGRID_API_KEY=\n');
write('.gitignore', '.env\n__pycache__/\n');
write('app/main.py', `import os\nfrom fastapi import FastAPI, Depends\nfrom app.services.drafts import draft_reply\nfrom app.models import Ticket, get_db\nfrom app.auth import get_current_user\n\napp = FastAPI()\n\n@app.get("/tickets/{ticket_id}")\ndef read_ticket(ticket_id: int, db=Depends(get_db), user=Depends(get_current_user)):\n    return db.query(Ticket).get(ticket_id)\n\n@app.post("/tickets/{ticket_id}/draft")\ndef make_draft(ticket_id: int, db=Depends(get_db), user=Depends(get_current_user)):\n    ticket = db.query(Ticket).get(ticket_id)\n    return {"draft": draft_reply(ticket)}\n`);
write('app/auth.py', `import os\nimport jwt\n\ndef get_current_user(token: str):\n    return jwt.decode(token, os.environ["JWT_SECRET"], algorithms=["HS256"])\n`);
write('app/models.py', `import os\nfrom sqlalchemy import Column, Integer, String, create_engine\nfrom sqlalchemy.orm import declarative_base, sessionmaker\n\nBase = declarative_base()\nengine = create_engine(os.environ["DATABASE_URL"])\n\nclass Team(Base):\n    __tablename__ = "teams"\n    id = Column(Integer, primary_key=True)\n\nclass Customer(Base):\n    __tablename__ = "customers"\n    id = Column(Integer, primary_key=True)\n    team_id = Column(Integer)\n    full_name = Column(String)\n    email = Column(String)\n    phone_number = Column(String)\n\nclass Ticket(Base):\n    __tablename__ = "tickets"\n    id = Column(Integer, primary_key=True)\n    customer_email = Column(String)\n    body = Column(String)\n\ndef get_db():\n    return sessionmaker(bind=engine)()\n`);
write('app/services/drafts.py', `from openai import OpenAI\n\nclient = OpenAI(api_key="${fakeKey}")\nsystem_prompt = "You draft polite support replies."\n\ndef draft_reply(ticket):\n    print("drafting for", ticket.customer_email)\n    res = client.chat.completions.create(model="gpt-4o-mini", messages=[{"role": "system", "content": system_prompt}, {"role": "user", "content": ticket.body + ticket.customer_email}])\n    return res.choices[0].message.content\n`);
write('app/services/notify.py', `import os\nfrom sendgrid import SendGridAPIClient\n\ndef send_reply(to_email, text):\n    SendGridAPIClient(os.environ["SENDGRID_API_KEY"]).send({"to": to_email, "text": text})\n`);
write('web/index.html', '<!doctype html><title>Helpdesk</title><div id="app"></div><button id="draft-btn">Draft reply</button><script src="app.js"></script>\n');
write('web/app.js', "const id = 1;\nasync function load() {\n  const res = await fetch('/tickets/' + id);\n  document.getElementById('app').textContent = (await res.json()).body;\n}\nasync function makeDraft() {\n  await fetch(`/tickets/${id}/draft`, { method: 'POST' });\n}\ndocument.getElementById('draft-btn').addEventListener('click', makeDraft);\nload();\n");
write('.claude/worktrees/copy/app/ghost.py', 'def ghost():\n    return "worktree copy"\n');
write('.agents/worktrees/copy/web/ghost.html', '<button id="ghost">Ghost</button>\n');

let step = 0; const ok = (msg) => console.log(`  ok ${++step}  ${msg}`);

// 1. draft
const out = run('draft');
assert.match(out, /TODOs to fill in/);
const scan = JSON.parse(fs.readFileSync(path.join(root, '.r3po/scan.json'), 'utf8'));
const names = scan.stack.map((t) => t.name);
for (const t of ['FastAPI', 'OpenAI', 'SQLAlchemy', 'PostgreSQL', 'SendGrid', 'Python', 'pytest']) assert.ok(names.includes(t), `stack should include ${t}, got ${names}`);
assert.ok(scan.signals.secretLiteral.length >= 1, 'hardcoded key should be detected');
assert.ok(!JSON.stringify(scan).includes(fakeKey), 'the secret value must never be written to the scan');
assert.ok(scan.signalCounts.pii >= 3 && scan.signalCounts.tenancy >= 1 && scan.signalCounts.ai >= 2);
assert.ok(scan.files.find((f) => f.path === 'app/main.py').routes.length === 2, 'FastAPI routes should be detected');
assert.ok(!scan.files.some((f) => f.path.startsWith('.claude/worktrees/') || f.path.startsWith('.agents/worktrees/')), 'agent worktrees are extra checkouts and must not be scanned');
assert.ok(scan.env.some((e) => e.name === 'JWT_SECRET'));
ok('scan detects stack, routes, env vars, PII, tenancy, AI and a hardcoded key without storing it');

let p = JSON.parse(fs.readFileSync(path.join(root, '.r3po/passport.json'), 'utf8'));
const ids = p.nodes.map((n) => n.id);
for (const layer of ['experience', 'interface', 'logic', 'data', 'external']) assert.ok(p.nodes.some((n) => n.layer === layer), `draft should have a node on ${layer}`);
assert.ok(ids.includes('ext-openai') && ids.includes('ext-sendgrid') && ids.includes('data-postgresql'));
assert.equal(p.policies.secrets.level, 'risk');
assert.ok(p.flags.some((f) => /secret/i.test(f.title)));
assert.ok(p.links.some((l) => l.to === 'ext-openai'), 'import of the OpenAI SDK should become a link');
ok(`draft builds ${p.nodes.length} nodes on five layers, links to external services, and flags the key`);

// 2. traceability: buttons, tables, function references, documentation inventory
const iface0 = p.nodes.find((n) => n.layer === 'interface');
assert.equal(iface0.routes.length, 2, 'routes should be listed on the interface node');
const action = p.nodes.flatMap((n) => n.actions || []).find((a) => a.handler === 'makeDraft');
assert.ok(action, 'the click handler should be found as a button');
assert.ok(action.triggers.some((t) => t.type === 'api' && t.node === iface0.id && /POST \/tickets\//.test(t.target)), 'the button should be matched to the FastAPI route it calls');
assert.ok(p.links.some((l) => l.to === iface0.id && l.kind === 'calls'), 'a matched button should create a link from the screen to the API');
const customer = p.nodes.flatMap((n) => n.tables || []).find((t) => t.name === 'Customer');
assert.ok(customer && customer.fields.find((f) => f.name === 'email').personal && !customer.fields.find((f) => f.name === 'team_id').personal, 'tables should list fields and mark personal ones');
const sym = p.nodes.flatMap((n) => n.files).flatMap((f) => f.symbols).find((y) => y.name === 'draft_reply');
assert.ok(sym.usedIn.some((u) => u.path === 'app/main.py'), 'draft_reply should be recorded as used in app/main.py');
assert.ok(p.onboarding.env.find((e) => e.name === 'DATABASE_URL').usedBy.length, 'each env var should list the parts that read it');
assert.ok(p.documentation.found.some((d) => d.kind === 'readme') && p.documentation.missing.includes('api-spec') && p.policies.docs);
ok('trace: button matched to its route, tables with personal fields, where a function is used, who reads each secret');

// 3. guard rails
assert.ok(fails('draft'), 'draft must refuse to overwrite an existing passport');
assert.ok(/TODOs are left/.test(fails('render')), 'render must refuse while TODOs remain');
assert.ok(/not allowed/.test((run('set', 'nodes.ext-openai.layer', 'cloud'), fails('validate'))), 'validate must reject an unknown layer');
run('set', 'nodes.ext-openai.layer', 'external');
run('set', 'policies.pii', JSON.stringify({ level: 'attention', answer: 'x', evidence: [{ path: 'app/nope.py', line: 3 }] }));
assert.ok(/does not exist in the repo/.test(fails('validate')), 'validate must reject evidence that points at a missing file');
ok('guard rails: no overwrite, no render with TODOs, no unknown enum, no invented evidence');

// 4. complete it the way an agent would: one patch file
const logic = p.nodes.filter((n) => n.layer === 'logic').map((n) => n.id);
const set = { 'repo.oneLiner': 'Drafts replies to support tickets for the CX team to approve.', 'repo.purpose': 'Support agents open a ticket and get a reply drafted by a model. The draft uses the ticket text.', 'repo.audience': 'Internal CX team', 'repo.status': 'internal' };
for (const n of p.nodes) { set[`nodes.${n.id}.summary`] = `Part of the helpdesk copilot that covers ${n.paths[0] || n.name}, described for the smoke test.`; if ((n.does || []).length) set[`nodes.${n.id}.does`] = ['Does one thing for the smoke test']; }
set['repo.highlights'] = ['Tickets are not scoped by team.', 'A key is hardcoded in the drafts service.', 'There are no tests.'];
set['scale.summary'] = 'The first limit is tenancy: tickets carry no team key.';
set['policies.docs.detail'] = 'The README is one line.';
const ev = [{ path: 'app/models.py', line: 12 }];
for (const id of ['pii', 'sensitive', 'auth', 'authz', 'crypto', 'ai', 'logging']) set[`policies.${id}`] = { level: 'attention', answer: 'Checked in the smoke test', detail: '', evidence: ev };
set['policies.tenancy'] = { level: 'risk', model: 'multi-tenant', answer: 'tickets has no team_id', detail: '', evidence: [{ path: 'app/models.py', line: 20 }] };
set['policies.secrets.detail'] = 'A key-shaped literal is passed to the OpenAI client.';
set['policies.tests.detail'] = 'pytest is installed, no tests exist.';
set['policies.delivery.detail'] = 'Started by hand with uvicorn. Nothing in the repo deploys it.';
for (const e of p.onboarding.env) set[`onboarding.env[${e.name}].purpose`] = 'Used by the app.';
set['onboarding.run'] = [{ cmd: 'pip install -r requirements.txt', note: 'Install' }, { cmd: 'uvicorn app.main:app --reload', note: 'Start' }];
set['onboarding.firstRead'] = [{ path: 'app/main.py', why: 'Both routes.' }, { path: 'app/models.py', why: 'The schema.' }];
const iface = p.nodes.find((n) => n.layer === 'interface').id;
const patch = {
  set,
  access: [[iface, '*', 'signed-in']],
  add: { 'scale.points': [{ area: 'tenancy', title: 'Tickets have no team key', now: 'Any signed-in user can read any ticket by id.', next: 'Add team_id to tickets and filter by it.', evidence: [{ path: 'app/models.py', line: 20 }] }, { area: 'team', title: 'No tests', now: 'pytest is installed and unused.', next: 'Add tests for the two routes.' }], flows: [{ id: 'draft', name: 'Draft a reply', summary: 'Ticket text goes to the model.', steps: [{ node: iface, note: 'POST /tickets/:id/draft loads the ticket.' }, { node: logic[0], note: 'The prompt is built from the ticket body and email.' }, { node: 'ext-openai', note: 'The model returns a draft.' }] }] },
  link: [{ from: iface, to: 'data-postgresql', kind: 'reads-writes', label: 'tickets', data: ['email'] }, [logic[0], 'ext-openai', 'calls', 'chat completion']],
};
fs.writeFileSync(path.join(root, '.r3po/patch.json'), JSON.stringify(patch));
run('apply', path.join(root, '.r3po/patch.json'));
if (process.env.DEBUG) console.log(run('status', '--all'));
assert.match(run('validate'), /Passport is valid/);
ok('one patch file completes the passport and validate passes');

// 5. render
assert.match(run('render', '--offline'), /map\.html/);
const html = fs.readFileSync(path.join(root, '.r3po/map.html'), 'utf8');
const md = fs.readFileSync(path.join(root, '.r3po/R3PO.md'), 'utf8');
const doc = (f) => fs.readFileSync(path.join(root, '.r3po/docs', f), 'utf8');
assert.ok(/\/tickets\/\{ticket_id\}\/draft/.test(doc('API.md')) && /Signed-in users/.test(doc('API.md')) && /Make draft/.test(doc("API.md")), 'API.md should list routes, access and the buttons that call them');
assert.ok(/Personal data/.test(doc('DATA.md')) && /How it could scale/.test(doc('ARCHITECTURE.md')) && /uvicorn/.test(doc('SETUP.md')));
assert.ok(html.startsWith('<!DOCTYPE html>') && html.includes('"r3po":"0.1"') && !html.includes('__R3PO_DATA__') && !html.includes('_hints'));
assert.ok(!html.includes(fakeKey) && !md.includes(fakeKey), 'the secret value must not reach the outputs');
assert.ok(html.includes('def read_ticket') && html.includes('[redacted]'), 'the map should show the cited source and redact secrets');
assert.ok(html.includes('Copy prompt') && !html.includes('window.claude'), 'ask copies a prompt and does not call out');
assert.ok(!html.includes('worktree copy'), 'a worktree copy must not be embedded');
assert.ok(md.includes('## Checks') && md.includes('## In short') && doc('ARCHITECTURE.md').includes('Draft a reply'));
p = JSON.parse(fs.readFileSync(path.join(root, '.r3po/passport.json'), 'utf8'));
assert.equal(p.policies.tenancy.model, 'multi-tenant');
ok('render writes a self-contained map.html and five documents, with no scanner hints and no secret');

// 6. init
run('init', '--agent', 'all');
for (const d of ['.claude/skills/r3po', '.agents/skills/r3po']) for (const f of ['SKILL.md', 'scripts/r3po.mjs', 'assets/viewer.html', 'references/policies.md']) assert.ok(fs.existsSync(path.join(root, d, f)), `${d}/${f} should be installed`);
assert.match(execFileSync('node', [path.join(root, '.agents/skills/r3po/scripts/r3po.mjs'), 'status', '--root', root], { encoding: 'utf8' }), /Nothing left to fill in/);
ok('init installs a working copy of the skill for Claude, Codex, Cursor and Antigravity');

fs.rmSync(root, { recursive: true, force: true });
console.log(`\nAll ${step} checks passed.`);
