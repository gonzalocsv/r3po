# taxonomy: setup guide

## You will need

- Node.js 16 (.nvmrc pins 16.18.0)
- pnpm
- a MySQL database
- a GitHub OAuth app, a Postmark account and a Stripe account in test mode

## Run it

```sh
pnpm install   # Installs dependencies, then runs prisma generate
cp .env.example .env.local   # Then give every variable a value. The app does not start while a required one is empty
pnpm dev   # Starts Contentlayer and the Next.js dev server together
```

## Secrets and settings

Names only. Values are never read or stored.

| Name | What it is for | Secret | Required | Read by |
|---|---|---|---|---|
| `DATABASE_URL` | MySQL connection string that Prisma reads. | yes | yes | Configuration, Database schema |
| `GITHUB_ACCESS_TOKEN` | Token for the GitHub API call that reads the repo's star count on the home page. | yes | yes | Configuration |
| `GITHUB_CLIENT_ID` | Id of the GitHub OAuth app used for sign-in. | no | yes | Configuration |
| `GITHUB_CLIENT_SECRET` | Secret of the GitHub OAuth app used for sign-in. | yes | yes | Configuration |
| `NEXT_PUBLIC_APP_URL` | Public base address of the site, used to build absolute links. The only variable sent to the browser. | no | yes | Configuration |
| `NEXTAUTH_SECRET` | Key NextAuth uses to sign and encrypt session tokens. | yes | yes | Configuration |
| `NEXTAUTH_URL` | Base address NextAuth uses for callbacks. Optional: a comment in env.mjs says it is only used in development. | no | no | Configuration |
| `NODE_ENV` | Set by Next.js. In production lib/db.ts makes one Prisma client, and otherwise it reuses a cached one. | no | no | App components, Core library |
| `POSTMARK_ACTIVATION_TEMPLATE` | Id of the Postmark template for the first sign-in email to a new address. | no | yes | Configuration |
| `POSTMARK_API_TOKEN` | Postmark server token for sending sign-in emails. | yes | yes | Configuration |
| `POSTMARK_SIGN_IN_TEMPLATE` | Id of the Postmark template for a returning user's sign-in email. | no | yes | Configuration |
| `SMTP_FROM` | The From address on sign-in emails. Despite the name, mail goes through Postmark's API and not SMTP. | no | yes | Configuration |
| `STRIPE_API_KEY` | Stripe secret key for Checkout, the billing portal and reading subscriptions. | yes | yes | Configuration |
| `STRIPE_PRO_MONTHLY_PLAN_ID` | Stripe price id of the Pro plan. | no | yes | Configuration |
| `STRIPE_WEBHOOK_SECRET` | Secret the webhook handler uses to check Stripe's signature. | yes | yes | Configuration |

## Read these first

- `README.md`: What the project is, its feature list and the archive notice.
- `prisma/schema.prisma`: The whole data model, in five tables.
- `lib/auth.ts`: How sign-in works, and where GitHub, Postmark and the database plug in.
- `middleware.ts`: Which pages need a session, and that /api is not among them.
- `app/api/posts/route.ts`: The pattern the API routes follow: read the session, check the input, query by user.
- `env.mjs`: Every environment variable, with the check that stops the app when one is missing.

## Things that will surprise you

- API routes answer 403, not 401, when there is no session.
- Two NextAuth endpoints exist. Only pages/api/auth/[...nextauth].ts is live: app/api/auth/[...nextauth]/_route.ts is switched off by its underscore.
- The free-plan limit of 3 posts is a count in app/api/posts/route.ts, not a rule in the database.
- pnpm dev starts two processes, Contentlayer and Next.js. The blog, docs and guides are built from the MDX files in content/.
- env.mjs is imported by next.config.mjs, so the app does not start until every required variable has a value, including the Stripe, Postmark and GitHub ones.
- The README's three setup steps do not create the database tables. The schema and two migrations are in prisma/.

## Words used here

- **Route group**: A folder in parentheses, such as (dashboard). It gives pages a shared layout without adding to the address.
- **Pro plan**: A user with a Stripe price set whose paid period has not been over for more than a day, as decided in lib/subscription.ts.
- **Email link**: A one-time sign-in address sent by email through Postmark, used instead of a password.
- **Contentlayer**: The build step that turns the MDX files in content/ into typed data for the blog, docs and guides.
- **Social preview image**: The picture a link shows when it is shared. GET /api/og draws it from a heading passed in the address.


---
Written by R3po 0.3 from the code at `298a885` on 2026-12-29. Source of truth: `.r3po/passport.json`. 3D map: `.r3po/map.html`.
