# fieldnotes

> Shared notes for small teams, with model-written summaries, an assistant and a paid Pro plan.

A team keeps its notes in one place. Each note gets a two-line summary from a model, and an assistant answers questions about the team's notes. Free teams stop at 20 notes, and Pro is paid through Stripe. The app is made up for the R3po benchmark and demo.

## In short

- DELETE /api/notes/[id] has no sign-in check and no team filter. Anyone who knows a note id can delete it.
- The notes assistant reads web pages, can read team notes and can send email. Its search tool takes the team id from the model.
- The whole body of every note is sent to OpenAI for a summary before the note is saved.
- Team filters are written by hand in each query. No layer adds them.
- shareWithEmail is typed in the form and checked by the API, and then nothing uses it.

| | |
|---|---|
| Who uses it | Nobody yet. It is a made-up app for trying R3po on. |
| Stage | prototype |
| Size | 21 files, 267 lines of code |
| Languages | TypeScript 88%, Prisma 12% |
| Commits naming an AI co-author | 0% of 7 |

## Read next

- [Architecture](docs/ARCHITECTURE.md): the parts, how they connect, and how it could grow
- [API reference](docs/API.md): every way in and who may call it
- [Data dictionary](docs/DATA.md): what is stored and where personal data travels
- [Setup guide](docs/SETUP.md): how to run it, settings, and what to read first

## Checks

| Question | Result | Answer | Evidence |
|---|---|---|---|
| Does it store or process personal data (PII)? | Worth a look | Stores name and email for each user on the User model | `prisma/schema.prisma:21` `features/billing/stripe.ts:9` `features/notes/schema.ts:7` |
| Does it handle health (PHI), financial, biometric or children's data? | Does not apply | Cards handled by Stripe Checkout, only ids stored |  |
| How do users prove who they are? | Worth a look | NextAuth with GitHub sign-in and JWT sessions; DELETE /api/notes/[id] shows no check | `features/auth/options.ts:6` `features/auth/session.ts:7` `app/api/notes/route.ts:9` |
| How is access to data and actions restricted? | Problem | No roles. DELETE /api/notes/[id] deletes any note by id, with no team check | `app/api/notes/[id]/route.ts:4` `features/notes/store.ts:25` `app/api/notes/route.ts:10` |
| Is it meant to serve multiple tenants, and are they isolated? | Problem | Multi-tenant by teamId; DELETE /api/notes/[id] removes a note by id alone | `prisma/schema.prisma:23` `prisma/schema.prisma:33` `app/api/notes/route.ts:10` |
| How are keys and credentials handled? | Fine | 9 env vars, .env is git-ignored | `.env.example` |
| What is hashed or encrypted, and with what? | Fine | Stripe webhook verified by signature. No passwords: GitHub signs users in | `app/api/webhooks/stripe/route.ts:6` `features/auth/options.ts:5` |
| Does it call AI models, and what data is sent to them? | Problem | Sends note text to OpenAI; assistant tools take teamId and recipient from the model | `features/assistant/agent.ts:10` `features/assistant/agent.ts:24` `features/assistant/agent.ts:36` |
| What is logged, and could logs contain personal data? | Worth a look | No logging or error tracking in the app code | `app/api/webhooks/stripe/route.ts:12` `features/auth/options.ts:4` |
| What is tested, and how? | Worth a look | No test files, and package.json has no test script | `package.json:4` |
| How does code reach production (CI/CD, hosting)? | Not known | No CI or deploy config in the repo |  |
| Are dependencies pinned and maintained? | Worth a look | No lockfile, versions can drift | `package.json` |
| Is it documented well enough for a new person to start? | Worth a look | README covers what it is. Nothing on setup, running or structure | `README.md:3` `README.md:5` |

## Flags

- **No tests**. No test files were found, so changes are verified by hand.
- **No CI pipeline**. Nothing runs checks automatically when code changes.
- **No lockfile**. No lockfile is committed, so two installs can bring in different versions. package.json itself pins exact versions.
- **Anyone can delete any note** (Notes, billing and AI API). DELETE /api/notes/[id] does not look for a user, and deleteNote removes the row by id alone. No sign-in and no team are involved.
- **A web page can steer the assistant into emailing a team's notes** (Assistant and its tools). The agent reads pages it is told to fetch, can read notes, and can send email to any address. Text on a page reaches the model with the same weight as the user's question.
- **The search tool takes the team id from the model** (Assistant and its tools). The route passes the user's team id into the prompt, but search_notes reads whichever team id the model puts in its arguments.
- **Every note body goes to OpenAI** (Note summaries). The title and the whole body are sent for a summary on every save. Nothing lets a team turn that off.
- **shareWithEmail is collected and then dropped** (Notes store). The form has the field and the API checks that it is an email. saveNote stores the title, the body and the summary, and not this.

## Agents and model calls

Every place the code tells a model what to do. The last three columns are leads on what could go wrong when text from outside reaches it.

| Name | What it is | Model | Where | Tools | Reads text it does not control | Can see private data | Can send things out or change things |
|---|---|---|---|---|---|---|---|
| Notes assistant | Answers a question about a team's notes, reading a web page a note links to when that helps, and may email a teammate a summary. A signed-in user's question from the ask box starts it through POST /api/assistant. | `gpt-4o-mini` | `features/assistant/agent.ts:28` | `search_notes` `fetch_page` `email_teammate` | Yes | Yes | Yes |
| summarizeNote | Asks the model for a two-line summary of a note's title and whole body. POST /api/notes starts it on every save, before the note is stored with that summary. | `gpt-4o-mini` | `features/summary/summarize.ts:8` | none seen | Yes | Yes | No |

## Open questions

What the code could not say. Nobody has answered these yet.

- DELETE /api/notes/[id] shows no sign-in check and no tenant scope in its handler, while most ways in next to it show them. Is that on purpose? (Notes, billing and AI API) `app/api/notes/[id]/route.ts:3`
- Is shareWithEmail meant to share the note? It is typed and checked, and then nothing uses it. (Notes store) `features/notes/schema.ts:7`
- Should search_notes take the team from the session, and not from the model? (Assistant and its tools) `features/assistant/agent.ts:10`
- Should email_teammate reach only people on the team, or ask a person before it sends? (Assistant and its tools) `features/assistant/agent.ts:24`
- .mcp.json starts tools/db-mcp.mjs, which is not in the repo. Where does it live? (Configuration) `.mcp.json:3`

## What this map did not see

- The scanner read 24 files of the 28 it found, line by line.
- Not read that way: 4 files of settings, data or images, or in a language it does not know.
- A second reader compared 56 of the 56 statements that cite lines with those lines: 56 supported, 0 unclear, 0 not supported.
- The code was read, not run. Nothing here was watched happening.
- A handler is followed one call deep. What happens further down is in a tour only when the writer followed it by hand.
- A check is looked for in the handler's own lines and in the functions of the same file that it calls. One that sits in middleware, a wrapper in another file or a framework setting shows as not seen here.
- A field is followed by its name. A field that is renamed on the way is lost.
- Agents, tools and prompts are found by their shape in the code. One that is put together while the program runs is not found.

## Built with

- **language**: Node.js, TypeScript 5.4.5
- **framework**: Next.js 14.2.0
- **ui**: React 18.3.0
- **orm**: Prisma 5.14.0
- **auth**: NextAuth.js 4.24.0
- **payments**: Stripe 15.8.0
- **ai**: OpenAI 4.47.0, OpenAI Agents SDK 0.1.0
- **tooling**: Zod 3.23.0

---
Written by R3po 0.3 from the code at `216ad09` on 2026-12-29. Source of truth: `.r3po/passport.json`. 3D map: `.r3po/map.html`.
