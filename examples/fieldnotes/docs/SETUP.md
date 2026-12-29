# fieldnotes: setup guide

## You will need

- Node.js

## Run it

```sh
npm install   # Install dependencies
cp .env.example .env   # Then fill in the nine values
npm run db:push   # Create the tables in the database DATABASE_URL points at
npm run dev   # Start the dev server
```

## Secrets and settings

Names only. Values are never read or stored.

| Name | What it is for | Secret | Required | Read by |
|---|---|---|---|---|
| `DATABASE_URL` | Where the PostgreSQL database is. Prisma reads it. | yes | yes | Database schema |
| `GITHUB_ID` | The id of the GitHub OAuth app used for sign-in. | no | yes | Sign-in and sessions |
| `GITHUB_SECRET` | The secret of that GitHub OAuth app. | yes | yes | Sign-in and sessions |
| `NEXTAUTH_SECRET` | Signs the session tokens. NextAuth reads it by name, so no file in the repo mentions it. | yes | yes |  |
| `OPENAI_API_KEY` | Pays for the note summaries and the assistant. The OpenAI client reads it by name. | yes | yes |  |
| `RESEND_API_KEY` | Lets the assistant's email tool send mail through Resend. | yes | yes | Assistant and its tools |
| `STRIPE_API_KEY` | Creates checkout sessions for the Pro plan. | yes | yes | Billing |
| `STRIPE_PRO_PRICE_ID` | Which Stripe price the Pro plan charges. | no | yes | Billing |
| `STRIPE_WEBHOOK_SECRET` | Checks that a webhook really comes from Stripe. | yes | yes | Notes, billing and AI API |

## Read these first

- `app/api/notes/route.ts`: The main thing the app does, in 26 lines: check the user, check the limit, summarise, save.
- `features/notes/store.ts`: Every query on notes. Read which ones filter by team and which one does not.
- `features/assistant/agent.ts`: The agent, its instructions and its three tools.
- `features/auth/session.ts`: How a handler finds out who is asking. Every checked route calls it.
- `prisma/schema.prisma`: The three tables: Team, User and Note.

## Who to ask

The people who changed each part most in the last year, from the commit history, and the owners a CODEOWNERS file names.

| Part | Changed it most | Named as owner |
|---|---|---|
| Note, ask and upgrade UI | Priya Raman, Jonas Weber, Maya Okafor | `@fieldnotes/core` |
| Home and sign-in pages | Maya Okafor | `@fieldnotes/core` |
| Notes, billing and AI API | Maya Okafor, Jonas Weber, Priya Raman | `@fieldnotes/core` `@fieldnotes/payments` |
| Assistant and its tools | Priya Raman | `@fieldnotes/ai` |
| Notes store | Jonas Weber, Maya Okafor | `@fieldnotes/core` |
| Billing | Jonas Weber | `@fieldnotes/payments` |
| Sign-in and sessions | Maya Okafor | `@fieldnotes/core` |
| Note summaries | Priya Raman | `@fieldnotes/ai` |
| Database schema | Maya Okafor | `@fieldnotes/core` |
| Configuration | Priya Raman, Maya Okafor | `@fieldnotes/core` |

## Set up for agents

- **Instructions for coding agents**: AGENTS.md (`AGENTS.md`)
- **MCP servers set up for the repo**: fieldnotes-db (`.mcp.json`)

## Things that will surprise you

- The free limit is counted first and the note is saved after. Two saves at the same moment can both pass.
- The Stripe webhook needs the raw body. Parse it as JSON before the signature check and the check fails.
- .mcp.json starts tools/db-mcp.mjs, and that file is not in the repo.
- AGENTS.md asks you to check with the owners before touching features/billing.


---
Written by R3po 0.3 from the code at `216ad09` on 2026-12-29. Source of truth: `.r3po/passport.json`. 3D map: `.r3po/map.html`.
