# taxonomy: architecture

The system is described as six layers, from what people see down to what keeps it running.

## Experience

_What people see and touch: pages, screens, components, client-side state._

### UI primitives

The design system: buttons, dialogs, inputs, toasts and other building blocks built on Radix UI and Tailwind. Every screen is assembled from these.

- Provides the buttons, inputs, dialogs, menus and toasts used on every screen
- Wraps Radix UI primitives in Tailwind styles
- Holds no data and makes no network calls

Depends on: Core library (calls).

Code: `components/ui/`

### App components

Product-specific components: the post editor, navigation, sign-in form, billing form, post list and MDX renderers. Several call the API directly from the browser.

- Renders the block editor and saves posts through the API
- Shows the sign-in form and starts GitHub or email sign-in
- Creates and deletes posts from the dashboard
- Opens Stripe checkout or the billing portal
- Renders MDX content for the docs and the blog

Depends on: UI primitives (renders); Core library (calls); REST API (calls, carries name, post content); MySQL (PlanetScale) (reads-writes); Input validation (calls); Post editor (renders); Vercel Analytics (calls); App shell and styles (renders).

Code: `components/`

### Marketing and blog

Public landing page, pricing page and blog. Content comes from MDX files in content/, compiled by Contentlayer.

- Shows the landing page with the repo's GitHub star count
- Lists blog posts and renders each one from MDX
- Shows the pricing page

Depends on: App components (renders); Core library (calls); UI primitives (renders); App shell and styles (renders).

Code: `app/(marketing)/`

### Docs and guides

Public documentation and guides rendered from MDX, with a sidebar, search box and table of contents.

- Renders documentation pages from MDX files
- Builds the sidebar and the table of contents
- Lists the guides

Depends on: App components (renders); Core library (calls); App shell and styles (renders); UI primitives (renders).

Code: `app/(docs)/`

### Dashboard

Signed-in area: the list of your posts, billing, and account settings. Pages load data on the server with the current user's id.

- Lists the signed-in user's posts
- Shows the current plan and the billing controls
- Lets the user change their display name
- Redirects to login when there is no session

Depends on: App components (renders); Core library (calls); UI primitives (renders).

Code: `app/(dashboard)/dashboard/`

### Login and register

The two public screens where people sign in or create an account, by GitHub or by email magic link.

- Shows the login and register screens
- Hands the email or GitHub choice to NextAuth

Depends on: App components (renders); UI primitives (renders); Core library (calls); NextAuth endpoint (calls).

Code: `app/(auth)/`

### App shell and styles

Root layout that wraps every page with fonts, theme provider, analytics and toasts, plus the global and MDX stylesheets.

- Wraps every page with fonts, theme and toasts
- Loads Vercel Analytics
- Defines the global and MDX styles

Depends on: App components (renders); UI primitives (renders); Core library (calls).

Code: `app/`, `styles/`

### Post editor

The full-screen editor for one post. The page checks that the post belongs to the signed-in user before loading it.

- Loads one post after checking it belongs to the user
- Shows a not-found screen for other people's posts
- Hosts the Editor component full screen

Depends on: Core library (calls); UI primitives (renders); App components (renders); MySQL (PlanetScale) (reads-writes).

Code: `app/(editor)/editor/[postId]/loading.tsx`, `app/(editor)/editor/[postId]/not-found.tsx`, `app/(editor)/editor/[postId]/page.tsx`, `app/(editor)/editor/layout.tsx`, `hooks/use-lock-body.ts`

## Interface

_Where requests enter: API routes, server actions, webhooks, CLI commands, middleware._

### REST API

Route handlers for posts, user profile, Stripe checkout and the Stripe webhook, plus social-card image generation. Each handler checks the session itself.

- Creates, lists, updates and deletes posts for the signed-in user
- Stops free users at 3 posts
- Updates the user's display name
- Opens Stripe checkout or the billing portal
- Receives Stripe webhooks and records the subscription
- Draws social card images

Depends on: Core library (calls); Input validation (calls); Stripe (calls, carries email); MySQL (PlanetScale) (reads-writes, carries name, email).

Code: `app/api/`

### Auth middleware

Runs before /dashboard, /editor, /login and /register. Sends signed-out visitors to login and signed-in users away from the login pages.

- Redirects signed-out visitors from /dashboard and /editor to /login
- Sends signed-in users away from /login and /register

Depends on: Dashboard (authenticates); Post editor (authenticates).

Code: `middleware.ts`

### NextAuth endpoint

The /api/auth/* endpoint that NextAuth uses for sign-in, OAuth callbacks and sign-out. All behaviour is configured in lib/auth.ts.

- Serves every /api/auth request through NextAuth

Depends on: Core library (calls).

Code: `pages/api/auth/`

## Logic

_What the product actually does: services, domain rules, jobs, agents, shared libraries._

### Core library

Shared server logic: NextAuth configuration, the Prisma client, session lookup, the Stripe client and the check for whether a user is on the Pro plan.

- Configures NextAuth with GitHub and email sign-in
- Sends login emails through Postmark
- Creates the shared Prisma client
- Works out whether a user is on the Pro plan
- Creates the Stripe client

Depends on: Postmark (sends, carries email); MySQL (PlanetScale) (reads-writes, carries email, OAuth tokens); Stripe (calls); GitHub OAuth (authenticates, carries name, email, avatar URL).

Code: `lib/`

### Input validation

Zod schemas that validate form and API input for sign-in, posts, user names and the social-card image.

- Validates post titles and content
- Validates the sign-in email and the user name
- Validates social card parameters

Code: `lib/validations/`

## Data

_Where state lives: databases, schemas, migrations, caches, queues, file storage._

### Prisma schema

Defines five tables: users, accounts, sessions, verification tokens and posts, plus the SQL migrations that create them.

Depends on: MySQL (PlanetScale) (configures).

Code: `prisma/`

### MySQL (PlanetScale)

The only database. Holds user profiles, linked OAuth accounts, Stripe subscription ids and every post.

Code: `prisma/schema.prisma`

## External

_Third-party services the code calls: payments, email, AI models, auth providers, analytics._

### Vercel Analytics

Page-view analytics loaded in the root layout. Receives page URLs and anonymous visit data.

Code: `package.json`

### Postmark

Sends the sign-in and account activation emails. Receives the user's email address and a one-time login link.

Code: `package.json`

### Stripe

Handles checkout, the billing portal and subscription events. Card details never touch this app.

Code: `package.json`

### GitHub OAuth

Identity provider for the Sign in with GitHub button. Returns the user's name, email and avatar.

Code: `lib/auth.ts`

## Foundation

_What keeps it running: config, CI/CD, deploy, tests, tooling._

### Configuration

Typed environment variables (env.mjs), site and navigation config, Tailwind, Contentlayer and Next.js settings. No tests or CI live here.

Code: `.atlas/`, `LICENSE.md`, `README.md`, `config/`, `contentlayer.config.js`

## How things happen

### Sign in with an email link

A new visitor gets into the dashboard without a password.

1. **Login and register**: The visitor types their email on /login and submits the form.
2. **NextAuth endpoint**: NextAuth receives the request and creates a one-time verification token.
3. **Core library**: lib/auth.ts picks the activation or sign-in template depending on whether the email is verified.
4. **Postmark**: Postmark emails the magic link to the visitor.
5. **MySQL (PlanetScale)**: Clicking the link creates the user row and consumes the token.
6. **Auth middleware**: The middleware now sees a session token and lets the request through.
7. **Dashboard**: The dashboard loads the user's posts on the server.

### Write and save a post

The core loop of the product.

1. **Dashboard**: The user clicks New post. The browser calls POST /api/posts.
2. **REST API**: The handler checks the session and the 3-post limit for free users, then creates the row.
3. **Post editor**: The editor page opens after confirming that the post belongs to this user.
4. **App components**: The Editor component collects the title and block content and sends PATCH /api/posts/:id on save.
5. **Input validation**: The request body is validated with the post Zod schema.
6. **MySQL (PlanetScale)**: Prisma updates the post, filtered by author id.

### Upgrade to Pro

How money and subscription state move between the app and Stripe.

1. **Dashboard**: On the billing page the user clicks Upgrade.
2. **REST API**: GET /api/users/stripe creates a Stripe Checkout session with the user's id and email.
3. **Stripe**: The user pays on Stripe's hosted page. Stripe then calls the webhook.
4. **REST API**: POST /api/webhooks/stripe verifies the signature and reads the subscription.
5. **MySQL (PlanetScale)**: The user row gets the Stripe customer id, subscription id and period end.
6. **Core library**: getUserSubscriptionPlan now reports the user as Pro everywhere.

## How it could scale

It runs as stateless serverless functions, so more traffic is the easy part. The first limits are in the data layer and in how changes are checked before release.

### More people using it at once

- **Request handling keeps no state** (Core library). Now: Sessions are signed JWTs and nothing is held in server memory, so more instances can be added freely. Next: Nothing to change until the database becomes the bottleneck. `lib/auth.ts:19`

### More data

- **Post lists are not paginated** (REST API). Now: GET /api/posts and the dashboard load every post a user owns in one query. Next: Add a limit and cursor pagination before users have hundreds of posts. `app/api/posts/route.ts:23`
- **One database client per function instance** (MySQL (PlanetScale)). Now: Each serverless instance creates its own Prisma client and its own connections. Next: Move to pooled connections or a serverless driver as concurrent instances grow. `lib/db.ts:10`

### More customers or teams

- **No team or organisation concept** (Prisma schema). Now: Every row belongs to one user through authorId. Next: Selling to teams needs an organisation table, a tenant key on posts, and one place that enforces it. `prisma/schema.prisma:75`

### More people working on the code

- **No tests and no CI** (Configuration). Now: Changes are checked by hand. Lint runs on commit only. Next: Add CI with a type check and a few end-to-end tests of sign-in, posting and checkout before more people contribute.

### Cost as it grows

- **One usage limit, enforced in one handler** (REST API). Now: Free users are capped at 3 posts by a count in the create-post route. Next: Rate-limit the API and the public social-card route, which does real work on every request. `app/api/posts/route.ts:41`

### Running it day to day

- **No logs or error tracking** (REST API). Now: API errors return a bare 500 and nothing is recorded. Next: Add error tracking and structured logs so failures can be seen and traced. `app/api/users/[userId]/route.ts:48`


---
Written by R3po 0.1 from the code at `298a885` on 2026-11-28. Source of truth: `.r3po/passport.json`. 3D map: `.r3po/map.html`.
