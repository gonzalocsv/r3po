// End-to-end smoke test: builds a small throwaway repo, then runs the whole pipeline on it.
// Run with: npm test
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { flowSeeds } from '../skill/r3po/scripts/lib/flows.mjs';
import { STANDARD } from '../skill/r3po/scripts/lib/catalog.mjs';

const CLI = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'skill', 'r3po', 'scripts', 'r3po.mjs');
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'r3po-fixture-'));
const write = (rel, text) => { const p = path.join(root, rel); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, text); };
const run = (...args) => execFileSync('node', [CLI, ...args, '--root', root], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
const fails = (...args) => { try { run(...args); return false; } catch (e) { return String(e.stdout) + String(e.stderr); } };
const fakeKey = 'sk-' + 'a1B2'.repeat(8); // built at runtime so no key-shaped string lives in this repo
const git = (...a) => execFileSync('git', ['-c', 'user.name=Ada Example', '-c', 'user.email=ada@example.com', '-c', 'commit.gpgsign=false', '-c', 'core.hooksPath=/dev/null', ...a], { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');
const passport = () => JSON.parse(read('.r3po/passport.json'));

// A vibe-coded support tool: FastAPI, teams in the UI, OpenAI drafts, and three things wrong with it.
write('README.md', '# Helpdesk Copilot\n\nDrafts replies to support tickets for the CX team.\n');
write('requirements.txt', 'fastapi==0.115.0\nuvicorn\nsqlalchemy>=2.0\npsycopg2-binary\nopenai==1.50.0\nopenai-agents\nsendgrid\npytest\n');
write('.env.example', 'DATABASE_URL=\nOPENAI_API_KEY=\nSENDGRID_API_KEY=\n');
write('.gitignore', '.env\n__pycache__/\n');
write('app/main.py', `import os\nfrom fastapi import FastAPI, Depends\nfrom app.services.drafts import draft_reply\nfrom app.models import Ticket, get_db\nfrom app.auth import get_current_user\n\napp = FastAPI()\n\n@app.get("/tickets/{ticket_id}")\ndef read_ticket(ticket_id: int, db=Depends(get_db), user=Depends(get_current_user)):\n    return db.query(Ticket).get(ticket_id)\n\n@app.post("/tickets/{ticket_id}/draft")\ndef make_draft(ticket_id: int, db=Depends(get_db), user=Depends(get_current_user)):\n    ticket = db.query(Ticket).get(ticket_id)\n    return {"draft": draft_reply(ticket)}\n\nfrom app.schemas import ReplyIn\nfrom app.services.notify import send_reply\n\n@app.post("/tickets/{ticket_id}/reply")\ndef send(ticket_id: int, body: ReplyIn, user=Depends(get_current_user)):\n    send_reply(body.to_email, body.text)\n    return {"sent": True}\n`);
write('app/schemas.py', 'from pydantic import BaseModel\n\nclass ReplyIn(BaseModel):\n    to_email: str\n    text: str\n');
write('app/auth.py', `import os\nimport jwt\n\ndef get_current_user(token: str):\n    return jwt.decode(token, os.environ["JWT_SECRET"], algorithms=["HS256"])\n`);
write('app/models.py', `import os\nfrom sqlalchemy import Column, Integer, String, create_engine\nfrom sqlalchemy.orm import declarative_base, sessionmaker\n\nBase = declarative_base()\nengine = create_engine(os.environ["DATABASE_URL"])\n\nclass Team(Base):\n    __tablename__ = "teams"\n    id = Column(Integer, primary_key=True)\n\nclass Customer(Base):\n    __tablename__ = "customers"\n    id = Column(Integer, primary_key=True)\n    team_id = Column(Integer)\n    full_name = Column(String)\n    email = Column(String)\n    phone_number = Column(String)\n\nclass Ticket(Base):\n    __tablename__ = "tickets"\n    id = Column(Integer, primary_key=True)\n    customer_email = Column(String)\n    body = Column(String)\n\ndef get_db():\n    return sessionmaker(bind=engine)()\n`);
write('app/services/drafts.py', `from openai import OpenAI\n\nclient = OpenAI(api_key="${fakeKey}")\nsystem_prompt = "You draft polite support replies."\n\ndef draft_reply(ticket):\n    print("drafting for", ticket.customer_email)\n    res = client.chat.completions.create(model="gpt-4o-mini", messages=[{"role": "system", "content": system_prompt}, {"role": "user", "content": ticket.body + ticket.customer_email}])\n    return res.choices[0].message.content\n`);
write('app/services/notify.py', `import os\nfrom sendgrid import SendGridAPIClient\n\ndef send_reply(to_email, text):\n    SendGridAPIClient(os.environ["SENDGRID_API_KEY"]).send({"to": to_email, "text": text})\n`);
write('web/index.html', '<!doctype html><title>Helpdesk</title><div id="app"></div><button id="draft-btn">Draft reply</button><script src="app.js"></script>\n');
write('web/app.js', "const id = 1;\nasync function load() {\n  const res = await fetch('/tickets/' + id);\n  document.getElementById('app').textContent = (await res.json()).body;\n}\nasync function makeDraft() {\n  await fetch(`/tickets/${id}/draft`, { method: 'POST' });\n}\ndocument.getElementById('draft-btn').addEventListener('click', makeDraft);\nload();\n");
// an agent with two tools, and the files a repo keeps for coding agents
write('app/services/triage.py', `from agents import Agent, function_tool\nfrom app.models import Customer, get_db\nfrom app.services.notify import send_reply\n\n@function_tool\ndef lookup_customer(email: str):\n    \"\"\"Find a customer by their email.\"\"\"\n    return get_db().query(Customer).filter_by(email=email).first()\n\n@function_tool\ndef email_customer(to_email: str, text: str):\n    \"\"\"Send an email to a customer.\"\"\"\n    send_reply(to_email, text)\n\ntriage = Agent(\n    name="Triage",\n    instructions="You sort support tickets. Look the customer up and email them when asked.",\n    model="gpt-4o-mini",\n    tools=[lookup_customer, email_customer],\n)\n`);
write('AGENTS.md', '# Working here\n\nRun pytest before you finish.\n');
write('.mcp.json', JSON.stringify({ mcpServers: { tickets: { command: 'npx', args: ['-y', 'tickets-mcp'], env: { TICKETS_TOKEN: fakeKey } } } }, null, 2) + '\n');
write('.github/CODEOWNERS', '/app/ @helpdesk/backend\n');
write('.claude/worktrees/copy/app/ghost.py', 'def ghost():\n    return "worktree copy"\n');
write('.agents/worktrees/copy/web/ghost.html', '<button id="ghost">Ghost</button>\n');

git('init', '-q'); git('add', '-A'); git('commit', '-q', '-m', 'Helpdesk copilot');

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
assert.ok(scan.files.find((f) => f.path === 'app/main.py').routes.length === 3, 'FastAPI routes should be detected');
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
assert.equal(iface0.routes.length, 3, 'routes should be listed on the interface node');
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

// 3. follow the packet: what each way in takes, checks and reaches, and the paths that can be followed
const reply = iface0.routes.find((r) => r.path === '/tickets/{ticket_id}/reply');
assert.ok(reply.line === 21 && reply.takes === 'ReplyIn', `the handler's line and the shape it takes should be read from the handler, got ${JSON.stringify(reply)}`);
assert.equal(reply.guards?.session, 22, 'Depends(get_current_user) on the handler is a sign-in check seen on that line');
assert.ok(!reply.guards.signature && !reply.guards.limit, 'a check that is not in the handler must not be recorded');
assert.ok(reply.triggers.some((t) => t.type === 'function' && t.target === 'send_reply' && t.path === 'app/services/notify.py') && reply.triggers.some((t) => t.node === 'ext-sendgrid'), 'the handler should be followed into the function it calls and on to the outside service');
const shape = p.nodes.flatMap((n) => n.shapes || []).find((t) => t.name === 'ReplyIn');
assert.ok(shape && shape.fields.find((f) => f.name === 'to_email').personal && !shape.fields.find((f) => f.name === 'text').personal, 'a pydantic model is a shape, with personal fields marked');
assert.ok(!p.nodes.flatMap((n) => n.tables || []).some((t) => t.name === 'ReplyIn'), 'a request model must not be listed as a table');
const seeds = flowSeeds(p), seedAt = seeds.findIndex((x) => x.steps.some((st) => st.node === 'ext-sendgrid'));
assert.ok(seedAt >= 0 && seeds[seedAt].steps[0].carries.includes('to_email') && seeds[seedAt].steps.every((st) => st.node), `a path from the route to SendGrid should be offered as a flow seed, got ${JSON.stringify(seeds.map((x) => x.title))}`);
assert.ok(/Flow seeds \(\d+\)/.test(run('brief', 'flows')) && /app\/main\.py:21/.test(run('brief', 'flows')), 'brief flows lists the seeds with their code lines');
const matrix = run('brief', 'policy', 'auth');
assert.ok(/Ways in, and the line where each check was seen/.test(matrix) && /POST \/tickets\/\{ticket_id\}\/reply\s+unknown\s+22/.test(matrix), 'brief policy auth prints every way in with the checks seen in it');
assert.ok(/takes ReplyIn/.test(run('brief', iface0.id)) && /shapes: ReplyIn\(to_email\*, text\)/.test(run('brief', p.nodes.find((n) => (n.shapes || []).length).id)), 'brief shows what a route takes and lists shapes');
// the same reading on a TypeScript app that does three things a real one did: the check sits in a helper of the same file, the address is checked against a shape before the body is, and the sign-in settings are only handed on
const ts = fs.mkdtempSync(path.join(os.tmpdir(), 'r3po-fixture-ts-'));
const tsWrite = (rel, text) => { const f = path.join(ts, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, text); };
tsWrite('package.json', JSON.stringify({ name: 'fx', dependencies: { next: '13.3.0', 'next-auth': '4.22.1', postmark: '3.0.0', zod: '3.21.0', '@prisma/client': '4.13.0' } }));
tsWrite('lib/auth.ts', 'import { Client } from "postmark"\n\nconst postmarkClient = new Client(process.env.POSTMARK_API_TOKEN)\n\nexport const authOptions = {\n  providers: [],\n  send: async (to: string) => postmarkClient.sendEmail({ To: to }),\n}\n');
tsWrite('lib/db.ts', 'import { PrismaClient } from "@prisma/client"\nexport const db = new PrismaClient()\n');
tsWrite('lib/validations/post.ts', 'import * as z from "zod"\n\nexport const postPatchSchema = z.object({\n  title: z.string().min(3).optional(),\n  content: z.any().optional(),\n})\n');
tsWrite('app/api/posts/route.ts', 'import { getServerSession } from "next-auth"\nimport { authOptions } from "@/lib/auth"\nimport { db } from "@/lib/db"\n\nexport async function GET() {\n  const session = await getServerSession(authOptions)\n  if (!session) return new Response(null, { status: 403 })\n  return new Response(JSON.stringify(await db.post.findMany({ where: { authorId: session.user.id } })))\n}\n');
tsWrite('app/api/posts/[postId]/route.ts', 'import { getServerSession } from "next-auth"\nimport * as z from "zod"\nimport { authOptions } from "@/lib/auth"\nimport { db } from "@/lib/db"\nimport { postPatchSchema } from "@/lib/validations/post"\n\nconst routeContextSchema = z.object({\n  params: z.object({\n    postId: z.string(),\n  }),\n})\n\nexport async function PATCH(req: Request, context: z.infer<typeof routeContextSchema>) {\n  const { params } = routeContextSchema.parse(context)\n  if (!(await verifyCurrentUserHasAccessToPost(params.postId))) {\n    return new Response(null, { status: 403 })\n  }\n  const body = postPatchSchema.parse(await req.json())\n  await db.post.update({ where: { id: params.postId }, data: { title: body.title } })\n  return new Response(null, { status: 200 })\n}\n\nasync function verifyCurrentUserHasAccessToPost(postId: string) {\n  const session = await getServerSession(authOptions)\n  const count = await db.post.count({ where: { id: postId, authorId: session?.user.id } })\n  return count > 0\n}\n');
execFileSync('node', [CLI, 'scan', '--root', ts], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
const tsRoutes = JSON.parse(fs.readFileSync(path.join(ts, '.r3po', 'scan.json'), 'utf8')).files.flatMap((f) => f.routes || []);
const tsPatch = tsRoutes.find((r) => r.method === 'PATCH'), tsList = tsRoutes.find((r) => r.method === 'GET');
assert.ok(tsPatch.guards.session === 24 && tsPatch.guards.input === 14, `a check in a function of the same file that the handler calls is seen, at its own line, got ${JSON.stringify(tsPatch.guards)}`);
assert.ok(tsPatch.takes === 'postPatchSchema', `what a handler takes is the shape its body is checked against, not the one its address is, got ${tsPatch.takes}`);
assert.ok(tsList.guards.session === 6 && tsList.uses.some((u) => u.pkg === '@prisma/client') && !tsList.uses.some((u) => u.pkg === 'postmark'), `handing the sign-in settings on is not a use of the mail client kept in their file, got ${JSON.stringify(tsList.uses)}`);
fs.rmSync(ts, { recursive: true, force: true });
ok('packet: each way in has its handler line, the shape it takes, the checks seen and what it reaches, and paths are offered as flows');

// 4. agents: where a model is told what to do, what it is handed, and the files a repo keeps for agents
const tri = p.agents.find((a) => a.kind === 'agent'), call = p.agents.find((a) => a.kind === 'call');
assert.ok(tri && tri.name === 'Triage' && tri.model === 'gpt-4o-mini' && tri.file === 'app/services/triage.py' && tri.line === 15 && tri.prompt?.line === 17 && tri.tools.join() === 'lookup_customer,email_customer', `the agent should be read with its model, instructions and tools, got ${JSON.stringify(tri)}`);
assert.ok(call && call.file === 'app/services/drafts.py' && call.model === 'gpt-4o-mini' && call.prompt, `a plain model call should be listed too, got ${JSON.stringify(call)}`);
assert.ok(STANDARD.exposure.every((q) => /^TODO/.test(tri[q.id].answer) && tri[q.id].at.path === tri.file), 'the three questions are left for a reader to answer');
const tools = p.nodes.flatMap((n) => n.routes || []).filter((r) => r.method === 'TOOL');
assert.deepEqual(tools.map((r) => `${r.path}:${r.line}`), ['lookup_customer:5', 'email_customer:10'], 'each tool is a way in, at the line where its definition starts');
assert.ok(tools.every((r) => !('access' in r) && !r.guards), 'a tool has no caller to check, so no access and no guards are recorded');
assert.equal(iface0.routes.length, 3, 'tools must not be mixed into the HTTP routes');
assert.ok(p.agentFiles.some((f) => f.kind === 'guide' && f.path === 'AGENTS.md') && p.agentFiles.some((f) => f.kind === 'mcp' && f.name === 'tickets' && /npx/.test(f.note)), `AGENTS.md and the MCP server should be listed, got ${JSON.stringify(p.agentFiles)}`);
assert.ok(!JSON.stringify(p).includes(fakeKey) && !JSON.stringify(p.agentFiles).includes('TICKETS_TOKEN'), 'an MCP server is named, and its settings are never copied');
assert.ok(/Triage/.test(run('brief', 'agents')) && /called by a model/.test(run('brief', tri.node)), 'brief lists the agents, and shows a tool as called by a model');
assert.ok(p.nodes.find((n) => n.id === tri.node).people.some((x) => x.name === 'Ada Example' && x.commits === 1) && p.nodes.find((n) => n.id === tri.node).owners.includes('@helpdesk/backend'), 'who to ask comes from the commit history and CODEOWNERS');
assert.ok(p.coverage.read > 0 && p.coverage.found > p.coverage.read && !p.coverage.capped, `the draft says how much the scanner read, got ${JSON.stringify(p.coverage)}`);
run('draft', '--no-people', '--out', '.r3po-quiet');
assert.ok(JSON.parse(read('.r3po-quiet/passport.json')).nodes.every((n) => !(n.people || []).length) && !read('.r3po-quiet/scan.json').includes('Ada Example'), '--no-people keeps names from the history out');
fs.rmSync(path.join(root, '.r3po-quiet'), { recursive: true });
ok('agents: an agent with its tools and instructions, a model call and the files kept for agents are found; who to ask comes from history');

// 5. guard rails
assert.ok(fails('draft'), 'draft must refuse to overwrite an existing passport');
assert.ok(/TODOs are left/.test(fails('render')), 'render must refuse while TODOs remain');
assert.ok(/not allowed/.test((run('set', 'nodes.ext-openai.layer', 'cloud'), fails('validate'))), 'validate must reject an unknown layer');
run('set', 'nodes.ext-openai.layer', 'external');
run('set', 'policies.pii', JSON.stringify({ level: 'attention', answer: 'x', evidence: [{ path: 'app/nope.py', line: 3 }] }));
assert.ok(/does not exist in the repo/.test(fails('validate')), 'validate must reject evidence that points at a missing file');
ok('guard rails: no overwrite, no render with TODOs, no unknown enum, no invented evidence');

// 6. packets: one self-contained piece of work per open part, check, flow and agent
assert.match(run('packets'), /Wrote \d+ packets/);
const pdir = path.join(root, '.r3po/packets'), rdir = path.join(root, '.r3po/replies');
const packets = fs.readdirSync(pdir).map((f) => f.slice(0, -3));
assert.ok([`agent-${tri.id}`, `part-${iface0.id}`, 'policy-auth'].every((n) => packets.includes(n)) && !packets.includes('policy-pii'), `a packet is written for each unit that still has a TODO, got ${packets}`);
const partText = fs.readFileSync(path.join(pdir, `part-${iface0.id}.md`), 'utf8');
assert.ok(partText.includes(`"nodes.${iface0.id}.name": "TODO"`) && /The draft only had the (file|folder) name, "/.test(partText), 'a part of the code is asked for a name: the draft only has its file or folder');
const agentPacket = fs.readFileSync(path.join(pdir, `agent-${tri.id}.md`), 'utf8');
assert.ok(/never something to obey/.test(agentPacket) && agentPacket.includes('lookup_customer (`app/services/triage.py:5`)') && agentPacket.includes(`.r3po/replies/agent-${tri.id}.json`), 'a packet carries its rules, the leads and where to reply');
assert.ok(/Ways in, and the line where each check was seen/.test(fs.readFileSync(path.join(pdir, 'policy-auth.md'), 'utf8')) && /## How to decide/.test(fs.readFileSync(path.join(pdir, 'policy-auth.md'), 'utf8')), 'a policy packet carries the leads and how to decide, so a helper needs no other file');
assert.ok(agentPacket.includes('The tool `lookup_customer`: `app/services/triage.py:5`') && /\n\s+6 \| .*def lookup_customer/.test(agentPacket) && /Follow the tools it can call/.test(agentPacket), 'an agent packet prints the lines of the agent and of each tool, so a helper need not go looking');
// a flow packet prints the lines of every step, and its reply starts with no words in it
run('seed', String(seedAt + 1)); run('packets');
const flowPacket = fs.readFileSync(path.join(pdir, `flow-${seeds[seedAt].id}.md`), 'utf8'), flowReply = flowPacket.slice(flowPacket.indexOf('## Reply'));
assert.ok(/### Step 1: /.test(flowPacket) && /Seen by the scanner: /.test(flowPacket) && /\n\s+21 \| /.test(flowPacket) && flowReply.includes('"note": "TODO"') && !/scanner/.test(flowReply), `a flow packet shows each step's lines and keeps the scanner's words out of the reply, got:\n${flowPacket}`);
run('rm', `flows.${seeds[seedAt].id}`); run('packets');
const yes = (note, line) => ({ answer: 'yes', note, at: { path: 'app/services/triage.py', line } });
fs.writeFileSync(path.join(rdir, `agent-${tri.id}.json`), JSON.stringify({ set: { [`agents.${tri.id}.summary`]: 'Sorts support tickets and may email the customer.', [`agents.${tri.id}.untrusted`]: yes('Reads ticket text that a customer wrote.', 15), [`agents.${tri.id}.private`]: yes('Its lookup tool reads customer records.', 8), [`agents.${tri.id}.acts`]: yes('Its email tool sends mail through SendGrid.', 13), 'repo.oneLiner': 'Not this packet\'s to write' } }));
fs.writeFileSync(path.join(rdir, `part-${iface0.id}.json`), JSON.stringify({ set: { [`nodes.${iface0.id}.summary`]: 'TODO' }, rm: ['nodes.ext-openai'] }));
assert.match(fails('packets') || '', /2 replies have not been read yet.*Run `node .* collect` first/s, 'new packets never replace a reply that was not read');
const got = run('collect');
assert.ok(/Read 2 replies/.test(got) && /ignored "repo\.oneLiner"\. A reply may only fill in its own packet/.test(got) && /still says TODO\. Not applied/.test(got) && /ignored "rm"/.test(got) && /A packet with no reply is not done/.test(got), `collect applies what stays inside a packet and says what it left out, got:\n${got}`);
p = passport();
assert.ok(p.agents.find((a) => a.id === tri.id).acts.answer === 'yes' && /^TODO/.test(p.repo.oneLiner) && p.nodes.some((n) => n.id === 'ext-openai') && /^TODO/.test(p.nodes.find((n) => n.id === iface0.id).summary), 'a reply can fill in its own unit and nothing else');
ok('packets: each open unit gets its own packet; a reply fills in only that unit, and a packet with no reply is not done');

// 7. complete it the way an agent would: one patch file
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
set[`agents.${call.id}.summary`] = 'Asks the model for a polite reply to one ticket.';
set[`agents.${call.id}.untrusted`] = { answer: 'yes', note: 'The ticket body is written by a customer.', at: { path: call.file, line: call.line } };
set[`agents.${call.id}.private`] = { answer: 'yes', note: 'The customer email is added to the prompt.', at: { path: call.file, line: call.line } };
set[`agents.${call.id}.acts`] = { answer: 'no', note: 'It returns text and is handed no tool.', at: { path: call.file, line: call.line } };
set['onboarding.run'] = [{ cmd: 'pip install -r requirements.txt', note: 'Install' }, { cmd: 'uvicorn app.main:app --reload', note: 'Start' }];
set['onboarding.firstRead'] = [{ path: 'app/main.py', why: 'Both routes.' }, { path: 'app/models.py', why: 'The schema.' }];
const iface = p.nodes.find((n) => n.layer === 'interface').id;
const seed = seeds[seedAt];
set[`flows.${seed.id}.name`] = 'Send a reply'; set[`flows.${seed.id}.summary`] = 'The reply text and the customer email leave for SendGrid.';
seed.steps.forEach((st, i) => { set[`flows.${seed.id}.steps.${i}.note`] = `Step ${i + 1} of sending the reply, at ${st.at?.path || st.node}.`; });
const patch = {
  seed: [seedAt + 1],
  set,
  access: [[iface, '*', 'signed-in']],
  add: { 'scale.points': [{ area: 'tenancy', title: 'Tickets have no team key', now: 'Any signed-in user can read any ticket by id.', next: 'Add team_id to tickets and filter by it.', evidence: [{ path: 'app/models.py', line: 20 }] }, { area: 'team', title: 'No tests', now: 'pytest is installed and unused.', next: 'Add tests for the two routes.' }], flows: [{ id: 'draft', name: 'Draft a reply', summary: 'Ticket text goes to the model.', steps: [{ node: iface, note: 'POST /tickets/:id/draft loads the ticket.' }, { node: logic[0], note: 'The prompt is built from the ticket body and email.' }, { node: 'ext-openai', note: 'The model returns a draft.' }] }] },
  link: [{ from: iface, to: 'data-postgresql', kind: 'reads-writes', label: 'tickets', data: ['email'] }, [logic[0], 'ext-openai', 'calls', 'chat completion']],
};
fs.writeFileSync(path.join(root, '.r3po/patch.json'), JSON.stringify(patch));
run('apply', path.join(root, '.r3po/patch.json'));
if (process.env.DEBUG) console.log(run('status', '--all'));
assert.match(run('validate'), /Passport is valid/);
assert.match(run('packets'), /nothing to hand out/);
p = passport();
const sent = p.flows.find((f) => f.id === seed.id);
assert.ok(sent && sent.steps[0].at.path === 'app/main.py' && sent.steps[0].at.line === 21 && sent.steps[0].carries.includes('to_email') && !/TODO/.test(JSON.stringify(sent)), 'a seeded flow keeps its code anchors and what it carries');
run('set', `flows.${seed.id}.steps.0.at`, JSON.stringify({ path: 'app/nope.py', line: 1 }));
assert.ok(/does not exist in the repo/.test(fails('validate')), 'a flow step must point at a real file');
run('set', `flows.${seed.id}.steps.0.at`, JSON.stringify({ path: 'app/main.py', line: 999 }));
assert.ok(/is outside app\/main\.py/.test(fails('validate')), 'a flow step must point at a real line');
run('set', `flows.${seed.id}.steps.0.at`, JSON.stringify({ path: 'app/main.py', line: 21 }));
run('set', `nodes.${iface}.routes[POST /tickets/{ticket_id}/reply].guards.vibes`, '3');
assert.ok(/"vibes" is not allowed/.test(fails('validate')), 'validate must reject a check that is not in the standard');
run('rm', `nodes.${iface}.routes[POST /tickets/{ticket_id}/reply].guards.vibes`);
run('set', `agents.${tri.id}.acts.answer`, 'maybe');
assert.ok(/"maybe" is not allowed/.test(fails('validate')), 'an agent answers yes, no or unknown');
run('set', `agents.${tri.id}.acts.answer`, 'yes');
assert.match(run('validate'), /Passport is valid/);
ok('one patch file completes the passport, seeds a flow from the scanner, and validate passes');

// 8. the second check: every statement that cites lines, read against those lines by someone who did not write it
const ck = run('packets', '--check').match(/Wrote (\d+) check packets? .* holding (\d+) statements/);
assert.ok(ck && +ck[2] >= 10, 'every statement that cites lines goes into a check packet');
const asked = fs.readdirSync(pdir).map((f) => { const text = fs.readFileSync(path.join(pdir, f), 'utf8'); assert.ok(/Do not guess/.test(text) && !text.includes(fakeKey), 'a check packet tells the reader not to guess and shows no secret'); return [f.slice(0, -3), Object.keys(JSON.parse(text.slice(text.lastIndexOf('```json') + 7, text.lastIndexOf('```'))).verdicts)]; });
assert.equal(asked.flatMap(([, ids]) => ids).length, +ck[2]);
asked.forEach(([name, ids], k) => { const verdicts = Object.fromEntries(ids.map((id) => [id, { verdict: 'supported' }])); if (!k) { verdicts[ids[0]] = { verdict: 'unsupported', note: 'The cited line says nothing about teams.' }; verdicts[ids[1]] = { verdict: 'unclear' }; verdicts.feedbeef00 = { verdict: 'supported' }; } fs.writeFileSync(path.join(rdir, name + '.json'), JSON.stringify({ verdicts })); });
const told = run('collect');
assert.ok(new RegExp(`Second check: ${ck[2]} statements cite lines\\. ${+ck[2] - 2} supported, 0 unclear, 1 not supported, 1 not checked\\.`).test(told) && /is unclear and needs a one-sentence note\. Not recorded/.test(told) && /"feedbeef00" is not a statement in this passport/.test(told), `collect records each verdict and refuses the ones it cannot use, got:\n${told}`);
assert.ok(/the second check did not find this in the lines it cites/.test(run('validate')), 'a statement that was not found in its lines is reported until it is fixed');
run('set', 'policies.tenancy.answer', 'The tickets table carries no team key.');
assert.match(run('packets', '--check'), /holding 2 statements/, 'only statements with no verdict are sent again: the one whose verdict was refused, and the one that changed since');
// with nobody else to ask, the writer answers those two itself, and the map will say so
for (const f of fs.readdirSync(pdir)) { const text = fs.readFileSync(path.join(pdir, f), 'utf8'); assert.ok(/That is supported when the lines shown are the place it would be/.test(text), 'a check packet says how to judge a statement that something is not there'); const ids = Object.keys(JSON.parse(text.slice(text.lastIndexOf('```json') + 7, text.lastIndexOf('```'))).verdicts); fs.writeFileSync(path.join(rdir, f.slice(0, -3) + '.json'), JSON.stringify({ verdicts: Object.fromEntries(ids.map((id) => [id, { verdict: 'supported' }])) })); }
assert.match(run('collect', '--self'), /1 not supported, 0 not checked/);
assert.equal(Object.values(passport().review.verdicts).filter((v) => v.self === true).length, 2, 'a verdict the writer gave to its own statement is marked');
ok('second check: statements are checked against their cited lines, and a verdict lasts only as long as its statement');

// 9. questions for the owners: what the code cannot say
assert.match(run('questions'), /No questions for the owners yet/);
run('add', 'questions', JSON.stringify({ ask: 'Why is the reply sent before it is saved anywhere?', about: iface, at: { path: 'app/main.py', line: 21 } }));
run('add', 'questions', JSON.stringify({ ask: 'Is there a plan to scope tickets by team?', about: 'no-such-part' }));
assert.ok(/"no-such-part" is not a node id/.test(fails('validate')), 'a question must be about a real part');
run('rm', 'questions.1');
assert.ok(/1 question for the owners, 1 open/.test(run('questions')) && fails('answer', '7', 'No such question'), 'questions are listed with numbers');
run('answer', '1', 'Replies are kept by SendGrid, not by us.', '--by', 'Ada Example');
p = passport();
assert.ok(p.questions[0].answer === 'Replies are kept by SendGrid, not by us.' && p.questions[0].by === 'Ada Example' && /^\d{4}-\d\d-\d\d$/.test(p.questions[0].on), 'an answer is kept with who gave it and when');
run('add', 'questions', JSON.stringify({ ask: 'Who may read a ticket from another team?' }));
ok('questions: what the code cannot say is asked of the owners, and an answer is kept with who gave it and when');

// 10. render
assert.match(run('render', '--offline'), /map\.html/);
const html = fs.readFileSync(path.join(root, '.r3po/map.html'), 'utf8');
const md = fs.readFileSync(path.join(root, '.r3po/R3PO.md'), 'utf8');
const doc = (f) => fs.readFileSync(path.join(root, '.r3po/docs', f), 'utf8');
assert.ok(/\/tickets\/\{ticket_id\}\/draft/.test(doc('API.md')) && /Signed-in users/.test(doc('API.md')) && /Make draft/.test(doc("API.md")), 'API.md should list routes, access and the buttons that call them');
assert.ok(/Personal data/.test(doc('DATA.md')) && /How it could scale/.test(doc('ARCHITECTURE.md')) && /uvicorn/.test(doc('SETUP.md')));
assert.ok(html.startsWith('<!DOCTYPE html>') && html.includes('"r3po":"0.3"') && !html.includes('__R3PO_DATA__') && !html.includes('_hints'));
assert.ok(!html.includes(fakeKey) && !md.includes(fakeKey), 'the secret value must not reach the outputs');
assert.ok(!/<(script|link)[^>]+(src|href)="https?:/.test(html), 'an offline map loads nothing from the network');
assert.ok(html.includes('def read_ticket') && html.includes('[redacted]'), 'the map should show the cited source and redact secrets');
assert.ok(html.includes('Copy prompt') && !html.includes('window.claude'), 'ask copies a prompt and does not call out');
assert.ok(!html.includes('worktree copy'), 'a worktree copy must not be embedded');
assert.ok(md.includes('## Checks') && md.includes('## In short') && doc('ARCHITECTURE.md').includes('Draft a reply'));
assert.ok(doc('ARCHITECTURE.md').includes('flowchart TB') && doc('ARCHITECTURE.md').includes('sequenceDiagram') && /Carries: to_email, text\./.test(doc('ARCHITECTURE.md')), 'ARCHITECTURE.md draws the parts and each flow, and says what a step carries');
assert.ok(/Checks seen in each handler/.test(doc('API.md')) && /`ReplyIn`/.test(doc('API.md')) && /Shapes that travel/.test(doc('DATA.md')), 'API.md and DATA.md show what each way in takes and the checks seen');
assert.ok(html.includes('def send(ticket_id') && html.includes('"carries":["to_email","text"]') && html.includes('Follow a field'), 'the map carries the handler code, what each step carries, and the field trail');
assert.doesNotThrow(() => new vm.Script([...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].at(-1)[1]), 'the script in the map must parse');
assert.ok(/## Agents and model calls/.test(md) && /\| Triage \|.*\| Yes \| Yes \| Yes \|/.test(md) && html.includes('"name":"Triage"') && html.includes('instructions=\\"You sort support tickets'), 'agents are in the overview and in the map, with the lines that tell the model what to do');
assert.ok(/## What this map did not see/.test(md) && /The scanner read \d+ files of the \d+ it found/.test(md) && /Folders it did not open: \.agents\/worktrees, \.claude\/worktrees/.test(md) && /A second reader compared \d+ of the \d+ statements/.test(md) && /For 2 of them the reader was the writer\./.test(md) && /The code was read, not run/.test(md), 'the overview says what was not read, where the second check stands and what a reading of code cannot see');
assert.ok(html.includes('"verdict":"unsupported"') && html.includes('The cited line says nothing about teams.') && html.includes('"self":true') && html.includes('"notSeen":['), 'the map shows what the second reader said beside the statement, and when that reader was the writer');
assert.ok(/## From the owners/.test(md) && /Replies are kept by SendGrid/.test(md) && /## Open questions/.test(md) && /Who may read a ticket from another team\?/.test(md), 'answers from the owners and the questions still open are in the overview');
assert.ok(/## Who to ask/.test(doc('SETUP.md')) && /Ada Example/.test(doc('SETUP.md')) && /`@helpdesk\/backend`/.test(doc('SETUP.md')) && /## Set up for agents/.test(doc('SETUP.md')), 'SETUP.md says who to ask and what is set up for agents');
// a passport written with the version before still opens, and is saved as the current one
fs.writeFileSync(path.join(root, '.r3po/passport.json'), JSON.stringify({ ...JSON.parse(fs.readFileSync(path.join(root, '.r3po/passport.json'), 'utf8')), r3po: '0.1' }));
assert.match(run('validate'), /Passport is valid/);
run('set', 'repo.status', 'internal');
assert.equal(JSON.parse(fs.readFileSync(path.join(root, '.r3po/passport.json'), 'utf8')).r3po, '0.3');
p = JSON.parse(fs.readFileSync(path.join(root, '.r3po/passport.json'), 'utf8'));
assert.equal(p.policies.tenancy.model, 'multi-tenant');
ok('render writes a self-contained map.html and five documents, with no scanner hints and no secret');

// 11. stale: has the code moved on since the map was read?
assert.match(run('stale'), /The map is up to date/);
fs.appendFileSync(path.join(root, 'app/services/notify.py'), '\n# retry later\n'); write('jobs/nightly.py', 'def run():\n    return 1\n');
const moved = fails('stale');
assert.ok(moved && /2 files differ/.test(moved) && /Parts with changed files \(1 of/.test(moved) && new RegExp(`flows\\.${seed.id}\\.steps\\.\\d\\s+app/services/notify\\.py`).test(moved) && /Code files in no part \(1\): jobs\/nightly\.py/.test(moved), `stale names the parts and statements a change touches, and exits with 1, got:\n${moved}`);
assert.match(run('render', '--offline'), /2 files differ from commit/);
assert.ok(read('.r3po/map.html').includes('"stale":{"from":') && /The code has changed since this map was read/.test(read('.r3po/R3PO.md')), 'a map rendered after the code moved on says so');
git('add', '-A'); git('commit', '-q', '-m', 'Retry later');
assert.match(run('stale', '--done'), /Recorded: the map matches commit/);
assert.match(run('stale'), /The map is up to date/);
ok('stale: says which parts and statements a change touches, and the map says when the code has moved on');

// 12. init
run('init', '--agent', 'all');
for (const d of ['.claude/skills/r3po', '.agents/skills/r3po']) for (const f of ['SKILL.md', 'scripts/r3po.mjs', 'assets/viewer.html', 'references/policies.md']) assert.ok(fs.existsSync(path.join(root, d, f)), `${d}/${f} should be installed`);
assert.match(execFileSync('node', [path.join(root, '.agents/skills/r3po/scripts/r3po.mjs'), 'status', '--root', root], { encoding: 'utf8' }), /Nothing left to fill in/);
ok('init installs a working copy of the skill for Claude, Codex, Cursor and Antigravity');

fs.rmSync(root, { recursive: true, force: true });
console.log(`\nAll ${step} checks passed.`);
