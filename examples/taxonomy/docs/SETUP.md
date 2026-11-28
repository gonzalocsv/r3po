# taxonomy: setup guide

## You will need

- Node.js 18
- pnpm
- A MySQL database
- Stripe, Postmark and GitHub OAuth test credentials

## Run it

```sh
pnpm install   # Install dependencies
cp .env.example .env.local   # Then fill in the values
pnpm prisma db push   # Create the tables
pnpm dev   # Start the dev server on :3000
```

## Secrets and settings

Names only. Values are never read or stored.

| Name | What it is for | Secret | Required | Read by |
|---|---|---|---|---|
| `DATABASE_URL` | MySQL connection string used by Prisma. | yes | yes | Configuration, Prisma schema |
| `GITHUB_ACCESS_TOKEN` | Reads the repo's star count for the marketing page. | yes | no | Configuration |
| `GITHUB_CLIENT_ID` | GitHub OAuth app id for sign-in. | no | yes | Configuration |
| `GITHUB_CLIENT_SECRET` | GitHub OAuth app secret for sign-in. | yes | yes | Configuration |
| `NEXT_PUBLIC_APP_URL` | Public base URL, used to build absolute links. | no | yes | Configuration |
| `NEXTAUTH_SECRET` | Signs and encrypts session JWTs. | yes | yes | Configuration |
| `NEXTAUTH_URL` | Canonical URL NextAuth uses for callbacks. | no | yes | Configuration |
| `NODE_ENV` | Set by Next.js. Controls Prisma client caching in development. | no | no | App components, Core library |
| `POSTMARK_ACTIVATION_TEMPLATE` | Postmark template id for the first sign-in email. | no | yes | Configuration |
| `POSTMARK_API_TOKEN` | Postmark server token for sending login emails. | yes | yes | Configuration |
| `POSTMARK_SIGN_IN_TEMPLATE` | Postmark template id for returning-user sign-in emails. | no | yes | Configuration |
| `SMTP_FROM` | Sender address for login emails. | no | yes | Configuration |
| `STRIPE_API_KEY` | Stripe secret key for checkout and the billing portal. | yes | yes | Configuration |
| `STRIPE_PRO_MONTHLY_PLAN_ID` | Stripe price id of the Pro plan. | no | yes | Configuration |
| `STRIPE_WEBHOOK_SECRET` | Verifies that webhook calls really come from Stripe. | yes | yes | Configuration |

## Read these first

- `README.md`: Scope, features and the archive notice.
- `prisma/schema.prisma`: The whole data model fits on one screen.
- `lib/auth.ts`: How sign-in works and where Postmark and GitHub plug in.
- `middleware.ts`: Which routes need a session.
- `app/api/posts/route.ts`: The pattern every API route follows: session, validate, query by user.
- `env.mjs`: Every environment variable, typed and validated.

## Things that will surprise you

- Two auth endpoints exist. pages/api/auth/[...nextauth].ts is the live one. app/api/auth/[...nextauth]/_route.ts is disabled by its underscore.
- API routes return 403, not 401, when there is no session.
- Free users are capped at 3 posts. The check lives in app/api/posts/route.ts, not in the database.
- Blog and docs content is compiled by Contentlayer at build time. Editing MDX needs a dev-server rebuild.
- The upstream repo is archived and targets an early App Router. Expect deprecated Next.js patterns.

## Words used here

- **Route group**: A folder in parentheses like (dashboard). It groups pages under one layout without changing the URL.
- **Pro plan**: A user with an active Stripe subscription, decided by getUserSubscriptionPlan in lib/subscription.ts.
- **Magic link**: A one-time sign-in URL emailed through Postmark instead of a password.


---
Written by R3po 0.1 from the code at `298a885` on 2026-11-28. Source of truth: `.r3po/passport.json`. 3D map: `.r3po/map.html`.
