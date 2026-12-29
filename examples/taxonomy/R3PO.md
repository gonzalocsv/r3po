# taxonomy

> Example app on Next.js 13: marketing site, docs, a post editor, GitHub and email sign-in, and Stripe subscriptions.

Taxonomy is an open source example that shows how a whole product fits together on the Next.js 13 App Router. Signed-in users write posts in a block editor, and a free plan capped at 3 posts can be upgraded through Stripe. The same repo holds its marketing pages, blog and documentation, written in MDX. Its author has archived it and says it is not for production use.

## In short

- One Next.js app holds everything: the marketing site, the docs, the dashboard and the API.
- The middleware guards pages only. Every route under /api finds the session itself, and nothing shared stands in front of them.
- Sign-in is NextAuth with GitHub or an emailed link. There are no passwords, and sessions are JWTs.
- All state is in one MySQL database, reached through the single Prisma client in lib/db.ts.
- Upstream is archived. Its README says the code does not reflect current practice and is not for production.

| | |
|---|---|
| Who uses it | Developers learning the Next.js App Router from a working example. |
| Stage | prototype |
| Size | 135 files, 7304 lines of code |
| Languages | TypeScript 91%, JavaScript 5%, CSS 2%, SQL 1%, Prisma 1% |

## Read next

- [Architecture](docs/ARCHITECTURE.md): the parts, how they connect, and how it could grow
- [API reference](docs/API.md): every way in and who may call it
- [Data dictionary](docs/DATA.md): what is stored and where personal data travels
- [Setup guide](docs/SETUP.md): how to run it, settings, and what to read first

## Checks

| Question | Result | Answer | Evidence |
|---|---|---|---|
| Does it store or process personal data (PII)? | Worth a look | Stores name, email and image for each user in the users table | `prisma/schema.prisma:47` `prisma/schema.prisma:48` `lib/auth.ts:48` |
| Does it handle health (PHI), financial, biometric or children's data? | Does not apply | Cards handled by Stripe Checkout, only ids stored | `app/api/users/stripe/route.ts:35` `prisma/schema.prisma:58` |
| How do users prove who they are? | Worth a look | NextAuth: GitHub or email link, JWT sessions. 2 post routes have no stop for no session | `lib/auth.ts:19` `lib/auth.ts:25` `middleware.ts:45` |
| How is access to data and actions restricted? | Problem | No roles. Owner checked per handler, and the post check has no branch for no session | `app/api/posts/[postId]/route.ts:83` `app/api/posts/[postId]/route.ts:23` `app/api/posts/route.ts:31` |
| Is it meant to serve multiple tenants, and are they isolated? | Fine | Not multi-tenant. Posts are scoped to their author's user id | `app/api/posts/route.ts:31` `prisma/schema.prisma:82` `app/api/users/[userId]/route.ts:35` |
| How are keys and credentials handled? | Fine | 14 env vars declared in env.mjs, and local env files are git-ignored | `env.mjs:4` `env.mjs:22` `next.config.mjs:3` |
| What is hashed or encrypted, and with what? | Worth a look | OAuth access and refresh tokens stored in plain text on the accounts table | `prisma/schema.prisma:19` `prisma/schema.prisma:20` `lib/auth.ts:25` |
| Does it call AI models, and what data is sent to them? | Does not apply | No AI model calls found |  |
| What is logged, and could logs contain personal data? | Worth a look | No log line in the API handlers: an unexpected error gets a bare 500 | `app/api/posts/route.ts:81` `app/api/posts/[postId]/route.ts:74` `app/api/users/[userId]/route.ts:43` |
| What is tested, and how? | Worth a look | No tests found, and no test script in package.json | `package.json:9` |
| How does code reach production (CI/CD, hosting)? | Not known | No CI and no deploy config in the repo |  |
| Are dependencies pinned and maintained? | Fine | Lockfile committed (pnpm-lock.yaml) | `pnpm-lock.yaml` `package.json:70` |
| Is it documented well enough for a new person to start? | Worth a look | README covers purpose, features and local setup. Nothing on project structure or data | `README.md:2` `README.md:11` `README.md:19` |

## Flags

- **No sign-in stop on post changes** (REST API). DELETE and PATCH /api/posts/[postId] rely on a check that filters by session?.user.id and has no branch for a missing session. Prisma's documentation says a filter whose value is undefined is left out, so a caller with no session who knows a post id would pass. Read from the code, not run.
- **Archived upstream**. The README says the project is archived, does not reflect current best practices and is not recommended for production.
- **OAuth tokens stored in plain text** (MySQL). The accounts table keeps the provider's refresh, access and id tokens as plain text columns, so anyone who can read the database can read them as they are.
- **Post content saved without sanitising** (REST API). PATCH /api/posts/[postId] saves whatever it is sent as content. A comment in the handler says sanitising is still to do, and the schema accepts any value.
- **No tests**. There are no test files and no test script, so changes are checked by hand.
- **Plan limit lives in one handler** (REST API). The free-plan cap of 3 posts is a count in the create-post handler. Another way to create a post would have to repeat it.
- **No CI pipeline**. Nothing in the repo runs checks when code changes. A commit hook formats staged files, and another checks the commit message.
- **No way to delete an account** (REST API). The only user route changes a name. The API has no route to export or delete a user's data.
- **Two auth endpoints, one switched off** (NextAuth endpoint). pages/api/auth/[...nextauth].ts is the live one. app/api/auth/[...nextauth]/_route.ts holds the same handler and is not picked up as a route because of its underscore.

## Open questions

What the code could not say. Nobody has answered these yet.

- DELETE and PATCH /api/posts/[postId] have no stop for a caller with no session, while the other post routes answer 403. Is a sign-in check meant to stand in front of them? (REST API) `app/api/posts/[postId]/route.ts:83`
- No rate limit was seen in the code, including on the sign-in that sends an email for each request. Is one applied outside the repo, at the host or at Postmark? (NextAuth endpoint) `lib/auth.ts:31`
- Posts have a published field that nothing in the code sets, and no page shows a user's post to the public. Was publishing planned? (Database schema) `prisma/schema.prisma:79`
- GITHUB_ACCESS_TOKEN is required at startup, and its only use found is the star count on the home page. Is it needed for anything else? (Configuration) `env.mjs:12`
- How are the database tables created in a new environment: with prisma db push, or from the two migrations in prisma/migrations? (Database schema) `prisma/migrations/migration_lock.toml`

## What this map did not see

- The scanner read 155 files of the 188 it found, line by line.
- Not read that way: 30 files of settings, data or images, or in a language it does not know; 3 generated files, such as lockfiles, minified code and type declarations.
- 17 files that were read are in no part of the map: the draft put them in none, as it does with written content, or their part was removed afterwards.
- A second reader compared 63 of the 63 statements that cite lines with those lines: 63 supported, 0 unclear, 0 not supported.
- The code was read, not run. Nothing here was watched happening.
- A handler is followed one call deep. What happens further down is in a tour only when the writer followed it by hand.
- A check is looked for in the handler's own lines and in the functions of the same file that it calls. One that sits in middleware, a wrapper in another file or a framework setting shows as not seen here.
- A field is followed by its name. A field that is renamed on the way is lost.
- Agents, tools and prompts are found by their shape in the code. One that is put together while the program runs is not found.

## Built with

- **language**: JavaScript, Node.js, TypeScript 4.7.4
- **framework**: Next.js 13.3.2-canary.13
- **ui**: Lucide icons 0.92.0, Radix UI 1.0.3, React 18.2.0
- **styling**: Tailwind CSS 3.3.1
- **orm**: Prisma 4.13.0
- **auth**: NextAuth.js 4.22.1
- **payments**: Stripe 11.18.0
- **email**: Nodemailer (SMTP) 6.9.1, Postmark 3.0.15
- **analytics**: Vercel Analytics 1.0.0
- **tooling**: Contentlayer 0.3.1, ESLint 8.39.0, Husky 8.0.3, pnpm, Prettier 2.8.8, T3 Env 0.2.2, Zod 3.21.4

---
Written by R3po 0.3 from the code at `298a885` on 2026-12-29. Source of truth: `.r3po/passport.json`. 3D map: `.r3po/map.html`.
