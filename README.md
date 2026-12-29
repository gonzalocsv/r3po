# R3po

A repository, drawn the same way every time.

An agent will build the app. It will not leave a picture a second person can trust: which part is which, what a button actually calls, where a name and an email go, which keys the process reads, what its own agents are allowed to do, what was documented, and what falls over first if the thing has to grow. R3po is that picture. The shape of it does not change from repo to repo, so the tenth one reads like the first.

![Taxonomy, mapped. Six floors, and the same text as the written overview in the panel on the right.](docs/map.jpg)

## Run it

Node 18 or newer. There is nothing to install.

```sh
git clone https://github.com/gonzalocsv/r3po.git
cd /path/to/the/repo/you/want/mapped
node /path/to/r3po/skill/r3po/scripts/r3po.mjs init --agent all
```

Then, in that repo, tell the agent: use the r3po skill to map this repo.

`init` copies the skill to where the agent looks.

| Agent | Folder |
|---|---|
| Claude Code | `.claude/skills/r3po/` |
| Codex, Cursor, Antigravity, Gemini, Grok | `.agents/skills/r3po/` |

`--global` puts the copy in your home directory instead, for every repo. Any other agent can be pointed at [`skill/r3po/SKILL.md`](skill/r3po/SKILL.md). It is a Markdown playbook and one Node script.

When it finishes, open `.r3po/map.html`.

No agent around:

```sh
node /path/to/r3po/skill/r3po/scripts/r3po.mjs auto
```

That is the unreviewed draft. Routes, buttons, tables and links are real. The sentences and the check answers still say TODO.

The longer version, including what to do when the code changes later, is [docs/start.md](docs/start.md).

## What gets written

All of it lands in `.r3po/`. The HTML is not hand-written. A fixed viewer is filled in from one file, `passport.json`, which is the only file the agent is allowed to edit.

| File | |
|---|---|
| `map.html` | The model and the writing, in one page |
| `R3PO.md`, `docs/` | Overview, architecture, API, data, setup |
| `passport.json` | The description the other files are rendered from |

The map is one file. It opens from disk with a double-click, and nothing has to be served. By default it loads three.js r128 from cdnjs. `render --offline` inlines the library, which adds about 600 KB. That file asks the network for nothing: it needs a browser and no more, and it uses the reader's own fonts.

A finished one is in [`examples/taxonomy`](examples/taxonomy): a map of [shadcn-ui/taxonomy](https://github.com/shadcn-ui/taxonomy), the screenshot above. Open `examples/taxonomy/map.html` if you want to click around before pointing this at your own code. It is a real app, and the one problem the map found in it is on the first screen. The one patch that turns a fresh draft of that repo into that passport is [`example-patch.json`](skill/r3po/references/example-patch.json).

A second one is in [`examples/fieldnotes`](examples/fieldnotes): the benchmark's made-up app. It has what Taxonomy has none of: an agent that answers yes to all three questions, data that belongs to teams, and people to ask, read from the commit history.

## Who does what

The scanner reads the tree on disk. No model, no network. It records the stack, the routes, the tables, the env vars, the buttons and the handlers they call, the agents and the tools they are handed, and where each function is used. For each way in it reads the handler's own lines: where it starts, the shape it takes, the checks it can see there, and what it reaches.

`draft` turns that into a passport and writes TODO on every field that needs a judgment.

The agent follows the playbook: eleven steps, and a decision table for each call. It changes the passport through the CLI (`set`, `add`, `link`, `apply`, and the rest). It does not open the JSON in an editor, and it does not write HTML. Two maps of two repos look like the same tool because the viewer was already built. That is also why a small model can run this. The hard parts are in the script and the tables, not in the prompt.

`validate` rejects a value that is not in the standard, and any evidence whose file or line is not in the repo.

`render` fills the template.

### With helpers

An agent that can start other agents does not do the reading itself. `packets` writes one small work order for each part, check, flow and agent: what to open, what to write, where to put the reply. Each helper gets a few, on the cheapest model there is. `collect` applies the replies that stay inside what their packet asked for, and names the ones that did not come back. A missing reply is never counted as done.

### A second reader

Before the map is drawn, `packets --check` takes every statement that cites lines and puts it next to those lines, for a reader that did not write it. The answer is supported, unclear or unsupported, and the map shows it beside the statement. Change the statement, or the lines it cites, and its verdict is dropped.

It runs on web apps, APIs, CLIs, libraries, mobile apps, pipelines, and a single script. A section that does not apply is left empty. Empty is a correct result. A repo with nothing on the Data floor keeps no state.

## Following a request

Boxes and arrows make you guess what moves between them. So the scanner follows what it can: from a form, to the route it posts to, to the functions that handler calls, to the database or the outside service at the end. `brief flows` lists those paths. The agent keeps the ones that are a real story, opens the lines, and writes one sentence per step.

On the map that is a tour. Each step shows the code where it happens and the fields that arrive there, with the personal ones marked. Open a route and you get its handler, the shape it takes, and the checks seen in those lines: sign-in, role, tenant, input, rate limit, signature. In Data, pick a field and see every place the map knows it by that name: the form, the shape, the steps, the table, and whether it leaves for an outside service or a model.

A check that was not seen in a handler is reported as not seen there. It is not reported as missing.

## Agents, tools and prompts

A repo that calls a model gets one more view. The scanner finds each agent and each plain model call, the prompt it is given, the tools it is handed, the agents it hands off to, and whether a limit on its steps was seen. It also lists MCP servers and the files that instruct coding agents: `AGENTS.md`, `CLAUDE.md`, skills, subagents, commands.

Then every agent gets the same three questions. Does it read text it does not control. Can it see private data. Can it send things out or change things. Each answer cites a line, or says unknown. One agent with three yes answers is the first thing the map tells you about.

## What the code cannot say

Why a route is open. Whether a missing limit is on purpose. Who to ask. The draft writes a few questions from what stood out, the agent adds its own, and a person answers them:

```sh
node /path/to/r3po/skill/r3po/scripts/r3po.mjs questions
node /path/to/r3po/skill/r3po/scripts/r3po.mjs answer 1 "On purpose. Delete links are signed." --by Maya
```

The agent never answers one. Next to each part the map lists the people who changed it most, read from the commit history, and its code owners when the repo names them. `draft --no-people` leaves the names out.

"Start here" turns that into a first hour: get it running, follow one request, the files to read first, who to ask, what is not settled.

## The checks

Thirteen questions, the same ones every time: personal data, sensitive data, authentication, authorization, tenancy, secrets, hashing and encryption, AI usage, logging, tests, delivery, dependencies, documentation.

Each answer cites a file and a line, or it is left as unknown. Unknown is a real answer. Guessing is not. "Fine" means the code showed evidence for that reading. It does not mean the repo is safe, and it is not a compliance opinion. The decision table for each question is [`policies.md`](skill/r3po/references/policies.md).

## The format is fixed

Nothing about the layout is chosen per repo. If a shape has to change, it changes for every map at once.

- [`passport-spec.md`](skill/r3po/references/passport-spec.md) — fields, limits, allowed values, the patch format
- [`layers.md`](skill/r3po/references/layers.md) — six layers, eleven kinds, and where a Django app or a one-file script sits
- [`scaling.md`](skill/r3po/references/scaling.md) — what to look for when a repo has to grow
- [`writing-guide.md`](skill/r3po/references/writing-guide.md) — how the sentences are supposed to sound
- [`visual-language.md`](skill/r3po/references/visual-language.md) — the legend
- [`passport.schema.json`](skill/r3po/schema/passport.schema.json) — the machine-readable schema

[Reading a map](docs/reading-the-map.md) is the short version of the legend. [Commands](docs/commands.md) is the CLI.

## Where it stops

Every map ends with what it did not see: how many files the scanner read line by line, the folders it did not open, how many statements a second reader compared with their lines, and what no reading of code can show. When the code moves on, `stale` names the parts and the statements that sit on changed files, and the map says so on its first page.

Links from a button to a route, and from a function to its callers, are pattern matches. They point at a file and a line. They miss a URL built from a string at runtime. Treat them as leads.

Scaling notes are read off the code. Nothing here sent traffic at a server.

The checks seen in a handler are signs on a line: a call to a session helper, a `.parse(`, a signature being verified. A check is also looked for in the functions of the same file that the handler calls. Middleware and wrappers in other files are not followed, and a handler is followed one call deep. Shapes are read from zod, valibot, yup, joi, typebox, superstruct and Convex validators, and from pydantic models, serializers and typed dicts.

Agents and tools are read by shape, in JavaScript, TypeScript and Python: the Claude Agent SDK, OpenAI Agents, the Vercel AI SDK, LangChain, MCP servers, Mastra, Pydantic AI, CrewAI and Google ADK. An agent set up in YAML, or put together at runtime, is not seen.

Imports are resolved in JavaScript, TypeScript and Python. Functions and their uses are found in Go, Rust, Ruby, Java, Kotlin, C#, Swift, PHP and Dart. Buttons are read from JSX, Vue, Svelte, Angular templates, HTML, htmx, SwiftUI, Compose and Flutter. Tables are read from Prisma, SQL, SQLAlchemy, Django, Drizzle, Mongoose and Convex.

A package it does not know yet is one line in `skill/r3po/scripts/lib/catalog.mjs`.

## This repo

```sh
npm test
```

The test builds a throwaway repo and runs the pipeline. It should print `All 13 checks passed.` The CLI has no dependencies. Do not add one. Notes for changing the standard are in [`AGENTS.md`](AGENTS.md).

```sh
npm run bench
```

The benchmark sets up a small made-up app with ten facts planted in it, and scores a map of that app: how many of the facts it found, how many statements their cited lines support, and whether two runs agree. How to run it and what it showed is in [`bench/README.md`](bench/README.md).

## License

MIT. three.js, which the offline map inlines, is MIT, by its authors. The Taxonomy example is MIT, by shadcn.
