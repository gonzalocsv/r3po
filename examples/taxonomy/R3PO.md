# taxonomy

> Example SaaS blog app on Next.js 13: marketing site, docs, a post editor, GitHub and email sign-in, Stripe subscriptions.

Taxonomy is an open source reference app that shows how a full product fits together on the Next.js 13 App Router. Signed-in users write posts in a rich editor and can upgrade to a paid plan. The repo also ships its own marketing pages, blog and documentation, written in MDX.

## In short

- One Next.js app holds everything: the marketing site, the docs, the dashboard and the API.
- All state lives in one MySQL database, reached through a single Prisma client in lib/db.ts.
- Sign-in is NextAuth with GitHub or an email link. There are no passwords.
- Every API route checks the session itself. There is no shared guard in front of the API.
- Data is scoped per user, not per team, and the upstream project is archived.

| | |
|---|---|
| Who uses it | Developers who want a working example to learn from. The upstream project is archived. |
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
| Does it store or process personal data (PII)? | Worth a look | Stores name, email, avatar URL and OAuth tokens for every user | `prisma/schema.prisma:45` `prisma/schema.prisma:19` `lib/auth.ts:29` |
| Does it handle health (PHI), financial, biometric or children's data? | Does not apply | No health, financial or biometric data. Cards stay in Stripe | `prisma/schema.prisma:45` |
| How do users prove who they are? | Fine | NextAuth: GitHub OAuth or email magic link, JWT sessions | `lib/auth.ts:25` `lib/auth.ts:19` `middleware.ts:5` |
| How is access to data and actions restricted? | Fine | No roles. Each user can only read and change their own records | `app/api/posts/[postId]/route.ts:83` `app/api/users/[userId]/route.ts:23` |
| Is it meant to serve multiple tenants, and are they isolated? | Fine | Not multi-tenant. Rows are scoped to one user by authorId | `prisma/schema.prisma:75` `app/api/posts/route.ts:14` |
| How are keys and credentials handled? | Fine | 15 env vars, .env is git-ignored | `.env.example` |
| What is hashed or encrypted, and with what? | Worth a look | Signed JWT sessions and verified Stripe webhooks. OAuth tokens stored as plain text | `app/api/webhooks/stripe/route.ts:15` `prisma/schema.prisma:19` |
| Does it call AI models, and what data is sent to them? | Does not apply | No AI model calls found |  |
| What is logged, and could logs contain personal data? | Worth a look | No logging or error tracking. API errors return a bare 500 | `app/api/users/[userId]/route.ts:48` |
| What is tested, and how? | Worth a look | No tests found |  |
| How does code reach production (CI/CD, hosting)? | Worth a look | No CI. Designed for Vercel, with no deploy config in the repo | `README.md` |
| Are dependencies pinned and maintained? | Fine | Lockfile committed (pnpm-lock.yaml) | `pnpm-lock.yaml` |
| Is it documented well enough for a new person to start? | Worth a look | README covers features and local setup. Nothing on architecture, API or data | `README.md` `.env.example` |

## Flags

- **No tests**. No test files were found, so changes are verified by hand.
- **No CI pipeline**. Nothing runs checks automatically when code changes.
- **Archived upstream**. The README says the project is archived, does not reflect current best practice and is not recommended for production.
- **OAuth tokens stored in plain text** (MySQL (PlanetScale)). The accounts table keeps GitHub access and refresh tokens unencrypted. Anyone with database access can use them.
- **No way to delete an account** (REST API). Users can rename themselves but cannot export or delete their personal data.
- **Plan limit enforced only in the API** (REST API). The free-plan post cap is a count check in one route handler. Any new write path must repeat it.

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
Written by R3po 0.1 from the code at `298a885` on 2026-11-28. Source of truth: `.r3po/passport.json`. 3D map: `.r3po/map.html`.
