# taxonomy: architecture

The system is described as six layers, from what people see down to what keeps it running.

## Map

```mermaid
flowchart TB
  subgraph L_experience["Experience"]
    n0["UI kit"]
    n1["App components"]
    n2["Public marketing site"]
    n3["Docs and guides"]
    n4["Account dashboard"]
    n5["Sign-in and sign-up pages"]
    n6["App shell and styles"]
    n7["Post editor page"]
  end
  subgraph L_interface["Interface"]
    n8["REST API"]
    n9["Sign-in redirect middleware"]
    n10["NextAuth endpoint"]
  end
  subgraph L_logic["Logic"]
    n11["Core library"]
    n12["Validation schemas"]
  end
  subgraph L_data["Data"]
    n13["Database schema"]
    n15["MySQL"]
  end
  subgraph L_external["External"]
    n16["Vercel Analytics"]
    n17["Postmark"]
    n18["Stripe"]
    n19["GitHub"]
  end
  subgraph L_foundation["Foundation"]
    n14["Configuration"]
  end
  n0 -->|calls| n11
  n1 -->|renders| n0
  n4 -->|renders| n1
  n1 -->|calls| n11
  n8 -->|calls| n11
  n3 -->|renders| n1
  n1 -->|calls| n8
  n4 -->|calls| n11
  n2 -->|renders| n1
  n2 -->|calls| n11
  n3 -->|calls| n11
  n5 -->|renders| n1
  n2 -->|renders| n0
  n4 -->|renders| n0
  n7 -->|calls| n11
  n8 -->|calls| n12
  n6 -->|renders| n1
  n1 -->|calls| n12
  n5 -->|renders| n0
  n5 -->|calls| n11
  n3 -->|renders| n6
  n7 -->|renders| n0
  n7 -->|renders| n1
  n2 -->|renders| n6
  n1 -->|calls| n7
  n3 -->|renders| n0
  n7 -->|reads| n15
  n8 -->|calls| n18
  n6 -->|renders| n0
  n6 -->|calls| n11
  n1 -->|calls| n16
  n1 -->|renders| n6
  n11 -->|sends| n17
  n11 -->|reads-writes| n15
  n11 -->|calls| n18
  n10 -->|calls| n11
  n9 -->|authenticates| n4
  n9 -->|authenticates| n7
  n9 -->|authenticates| n5
  n1 -->|calls| n10
  n11 -->|authenticates| n19
  n8 -->|reads-writes| n15
  n18 -->|triggers| n8
  n4 -->|reads| n15
  n4 -->|calls| n18
  n2 -->|calls| n19
```

## Experience

_What people see and touch: pages, screens, components, client-side state._

### UI kit

Shared interface building blocks used across the app: buttons, menus, dialogs, sheets, toasts, cards and form inputs. Most are styled wrappers over Radix primitives with Tailwind classes, so screens share one look.

- Defines the Button component and its variants: default, destructive, outline, secondary, ghost and link
- Provides dropdown, context and menubar menus with items, checkboxes, radio items and submenus
- Queues toast notifications in a reducer that keeps one toast at a time
- Supplies dialog, alert dialog, sheet, command palette, select and input components

Depends on: Core library (calls).

Code: `components/ui/`

### App components

Feature components for the app's pages: the sign-in form, the name form, the post editor, post actions, the billing form, navigation, the dashboard shell and MDX rendering. They call the API to create, save and delete posts and to save the user's name.

- Starts sign-in by email link or with GitHub from the auth form
- Saves the post editor's title and body with a PATCH to the posts API
- Creates and deletes posts, and saves the user's name, through the API routes
- Asks the API for a Stripe link from the billing form and sends the browser to it
- Renders the dashboard header, shell, navigation and MDX content

Depends on: UI kit (renders); Core library (calls); REST API (calls); Validation schemas (calls); Post editor page (calls); Vercel Analytics (calls); App shell and styles (renders); NextAuth endpoint (calls, carries email).

Code: `components/`

### Public marketing site

The public pages that introduce the app: home, pricing, blog and standalone pages, all wrapped in a shared header and footer. Visitors reach sign-in from here, and the home page shows the project's GitHub star count.

- Serves the home page, pricing page, blog index and MDX blog posts and pages
- Links visitors to the login page from the header and pricing call to action
- Fetches the repository's GitHub star count for the home page

Depends on: App components (renders); Core library (calls); UI kit (renders); App shell and styles (renders); GitHub (calls).

Code: `app/(marketing)/`

### Docs and guides

The public documentation and guides section, rendered from Contentlayer MDX files. Each page gets its own title, description and social preview image, and the guides index lists published guides by date.

- Renders documentation pages from the docs content by slug, with a table of contents
- Renders guide pages from the guides content and lists published guides, newest first
- Builds page metadata and an Open Graph image URL for each doc and guide

Depends on: App components (renders); Core library (calls); App shell and styles (renders); UI kit (renders).

Code: `app/(docs)/`

### Account dashboard

The signed-in area of the app: the posts list, billing page and settings page, all inside a shared layout with navigation and an account menu. Each page checks for a current user and sends signed-out visitors to sign-in.

- Redirects visitors without a session to the sign-in page on the posts and billing pages
- Lists the signed-in user's own posts, newest updated first, with a create button
- Reads the user's subscription plan and cancel status from Stripe for the billing page
- Shows the user's name and email in the account menu of the dashboard layout

Depends on: App components (renders); Core library (calls); UI kit (renders); MySQL (reads); Stripe (calls).

Code: `app/(dashboard)/dashboard/`

### Sign-in and sign-up pages

The login and register pages. Each puts a heading and a few links around the shared sign-in form from components/user-auth-form.tsx, so both pages start the same two ways of signing in.

- Shows /login with the sign-in form and a link to /register
- Shows /register with the same form and links to the terms and privacy pages
- Renders UserAuthForm, which starts sign-in by email link or with GitHub

Depends on: App components (renders); UI kit (renders); Core library (calls).

Code: `app/(auth)/`

### App shell and styles

The root layout that wraps every page, and the global stylesheets. It loads the fonts, sets the default page title and social preview, and mounts the theme provider, the toaster and analytics once for the whole app.

- Loads the Inter and Cal Sans fonts and the global stylesheet
- Sets the default page title, description and social preview from the site config
- Wraps every page in a theme provider that follows the system theme
- Mounts the toaster, Vercel Analytics and the Tailwind indicator on every page

Depends on: App components (renders); UI kit (renders); Core library (calls).

Code: `app/`, `styles/`

### Post editor page

The editor page for a single post at /editor/[postId]. It loads the post only for the signed-in user who wrote it, and passes it to the editor component; it also includes the loading and not-found screens and two small hooks.

- Redirects visitors who are not signed in to the sign-in page
- Loads the post only when its author is the signed-in user, and shows not found otherwise
- Passes the post's title, content and published state to the editor component
- Provides the use-lock-body and use-mounted hooks that the mobile menu and table of contents use

Depends on: Core library (calls); UI kit (renders); App components (renders); MySQL (reads).

Code: `app/(editor)/editor/[postId]/loading.tsx`, `app/(editor)/editor/[postId]/not-found.tsx`, `app/(editor)/editor/[postId]/page.tsx`, `app/(editor)/editor/layout.tsx`, `hooks/use-lock-body.ts`

## Interface

_Where requests enter: API routes, server actions, webhooks, CLI commands, middleware._

### REST API

Route handlers under /api for posts, the user's name, Stripe billing, the Stripe webhook and the social preview image. The middleware does not cover /api, so each handler finds the session itself.

- Lets signed-in users list and create their posts at /api/posts
- Stops free users at 3 posts by checking their subscription plan
- Returns a Stripe billing portal link for pro users and a checkout link for free users
- Lets a user rename only their own account, matched against the session
- Reads Stripe checkout events after checking the webhook signature

Depends on: Core library (calls); Validation schemas (calls); Stripe (calls, carries email); MySQL (reads-writes, carries name).

Code: `app/api/`

### Sign-in redirect middleware

Request middleware that checks for a session token and redirects people in the right direction. Signed-out visitors go to the login page, and signed-in visitors are kept off the login and register pages.

- Sends signed-out visitors to /login, keeping the page they asked for in a from parameter
- Sends signed-in users away from /login and /register to /dashboard
- Runs only on /dashboard, /editor, /login and /register, so it does not cover /api

Depends on: Account dashboard (authenticates); Post editor page (authenticates); Sign-in and sign-up pages (authenticates).

Code: `middleware.ts`

### NextAuth endpoint

The one live route for signing in. It hands every request under /api/auth to NextAuth with the options from lib/auth.ts. A second copy under app/api/auth is switched off by the underscore in its file name.

- Hands every request under /api/auth to NextAuth with the shared auth options
- Is the only live copy: app/api/auth/[...nextauth]/_route.ts is not picked up as a route

Depends on: Core library (calls).

Code: `pages/api/auth/`

## Logic

_What the product actually does: services, domain rules, jobs, agents, shared libraries._

### Core library

Shared server code for sign-in, the database client, the current-user lookup, and the subscription plan lookup. NextAuth is set up here with GitHub and email providers, and sign-in emails are sent through Postmark.

- Configures NextAuth with GitHub and email sign-in and a JWT session
- Sends sign-in and activation emails through Postmark templates
- Copies the user's id, name, email and image into the session
- Counts a user as Pro when a Stripe price is set and the paid period has not been over for more than a day

Depends on: Postmark (sends, carries email); MySQL (reads-writes, carries name, email, image); Stripe (calls); GitHub (authenticates, carries name, email, image).

Code: `lib/`

### Validation schemas

Zod schemas that check input to the API routes before it reaches the database. They cover post edits, user names, the sign-in email, and OG image parameters.

- Limits post titles to 3 to 128 characters and accepts any post content
- Limits user names to 3 to 32 characters
- Requires the sign-in email to be a valid email address
- Accepts only light or dark for OG image mode, defaulting to dark

Code: `lib/validations/`

## Data

_Where state lives: databases, schemas, migrations, caches, queues, file storage._

### Database schema

Prisma schema and migrations for the MySQL database. Tables cover NextAuth accounts, sessions and verification tokens, users with Stripe billing fields, and posts.

Depends on: MySQL (configures).

Code: `prisma/`

### MySQL

Stores the users, accounts, sessions, verification tokens and posts, as defined in prisma/schema.prisma with the mysql provider. The user row also holds the Stripe customer, subscription, price and period end. The example env file names PlanetScale as the host.

Code: `prisma/schema.prisma`

## External

_Third-party services the code calls: payments, email, AI models, auth providers, analytics._

### Vercel Analytics

Vercel's page analytics, loaded on every page by the root layout through components/analytics.tsx. What it collects is decided by Vercel's script and cannot be read from this code.

Code: `package.json`

### Postmark

Sends the sign-in and account activation emails for the email login, using Postmark templates chosen in lib/auth.ts. The recipient address, the sign-in link and the product name are sent to Postmark.

Code: `package.json`

### Stripe

Takes payment for the Pro plan on its own hosted pages: Checkout to subscribe and the billing portal to manage. It gets the user's email when a checkout starts, and calls the app's webhook when a payment goes through.

Depends on: REST API (triggers).

Code: `package.json`

### GitHub

Signs users in with their GitHub account, and answers one API call for the repo's star count on the home page. That call sends a server-side access token and nothing about the visitor.

- Signs a user in through the GitHub provider set up in lib/auth.ts
- Returns the star count that the home page shows

## Foundation

_What keeps it running: config, CI/CD, deploy, tests, tooling._

### Configuration

Project settings: the typed environment variable check in env.mjs, site and docs content config, Contentlayer, Tailwind, TypeScript, Prettier, and package metadata. env.mjs declares which server variables the app needs and fails if any are missing.

Code: `LICENSE.md`, `README.md`, `config/`, `contentlayer.config.js`, `env.mjs`

## How things happen

_Each diagram follows its steps in order. An arrow is the move from one step to the next, with what is carried. It is not a record of which function called which._

### Write a post

A signed-in user creates an empty post, lands in the editor, and saves a title and content.

1. **App components**: The New post button sends a title of "Untitled Post" to POST /api/posts. `components/post-create-button.tsx:21` Carries: title.
2. **REST API**: POST /api/posts answers 403 when there is no session, then asks for the user's plan. `app/api/posts/route.ts:41` Carries: title, content.
3. **Core library**: getUserSubscriptionPlan reads the user's Stripe fields and decides whether they are on the Pro plan. `lib/subscription.ts:7`
4. **MySQL**: For a free user the handler counts their posts, and refuses a new one at 3 or more. `app/api/posts/route.ts:55`
5. **MySQL**: Creates the post with the session user's id as its author, and returns the new post's id. `app/api/posts/route.ts:69` Carries: title, content, authorId.
6. **Post editor page**: The editor page loads the post only when its author is the signed-in user, and shows not found otherwise. `app/(editor)/editor/[postId]/page.tsx:22` Carries: postId.
7. **App components**: Save in the editor sends the title and the editor's blocks to PATCH /api/posts/[postId]. `components/editor.tsx:86` Carries: title, content.
8. **REST API**: PATCH calls the ownership check, checks the body against postPatchSchema, and updates the post. A comment above the update says the content is not sanitised yet. `app/api/posts/[postId]/route.ts:44` Carries: title, content.

```mermaid
sequenceDiagram
  participant p0 as App components
  participant p1 as REST API
  participant p2 as Core library
  participant p3 as MySQL
  participant p4 as Post editor page
  p0->>p1: 2. title, content
  p1->>p2: 3. getUserSubscriptionPlan reads the user's Stripe…
  p2->>p3: 4. For a free user the handler counts their posts,…
  p3->>p3: 5. title, content, authorId
  p3->>p4: 6. postId
  p4->>p0: 7. title, content
  p0->>p1: 8. title, content
```

### Upgrade to Pro

A free user goes from the billing page to Stripe Checkout, and Stripe's webhook then marks them as Pro.

1. **App components**: The billing form's submit handler asks GET /api/users/stripe for a link. `components/billing-form.tsx:32`
2. **REST API**: GET /api/users/stripe answers 403 without a session user and email, then loads the user's plan. `app/api/users/stripe/route.ts:12` Carries: email.
3. **MySQL**: Finds the user row by id and reads its Stripe subscription, period end, customer and price. `lib/subscription.ts:10` Carries: stripeCustomerId, stripePriceId, stripeCurrentPeriodEnd.
4. **Stripe**: A free user gets a Checkout session for the Pro price, created with their email and with their user id in the metadata. `app/api/users/stripe/route.ts:35` Carries: email, userId.
5. **App components**: The form sends the browser to the Stripe address that came back. `components/billing-form.tsx:52`
6. **REST API**: Stripe calls POST /api/webhooks/stripe. The handler builds the event from the body, the Stripe-Signature header and the webhook secret, and answers 400 when that fails. `app/api/webhooks/stripe/route.ts:8` Carries: userId.
7. **MySQL**: On checkout.session.completed, saves the subscription id, customer id, price id and period end on the user row named in the event's metadata. `app/api/webhooks/stripe/route.ts:35` Carries: userId, stripeSubscriptionId, stripeCustomerId, stripePriceId, stripeCurrentPeriodEnd.
8. **Core library**: From then on the plan lookup counts the user as Pro: a price is set, and the paid period has not been over for more than a day. `lib/subscription.ts:27` Carries: stripePriceId, stripeCurrentPeriodEnd.

```mermaid
sequenceDiagram
  participant p0 as App components
  participant p1 as REST API
  participant p2 as MySQL
  participant p3 as Stripe
  participant p4 as Core library
  p0->>p1: 2. email
  p1->>p2: 3. stripeCustomerId, stripePriceId, stripeCurrentP…
  p2->>p3: 4. email, userId
  p3->>p0: 5. The form sends the browser to the Stripe addres…
  p0->>p1: 6. userId
  p1->>p2: 7. userId, stripeSubscriptionId, stripeCustomerId,…
  p2->>p4: 8. stripePriceId, stripeCurrentPeriodEnd
```

### Sign in with an email link

A visitor types an email address, gets a one-time link from Postmark, and comes back signed in.

1. **Sign-in and sign-up pages**: The login page shows the shared sign-in form. `app/(auth)/login/page.tsx:39`
2. **App components**: The form lower-cases the address and calls signIn("email"), with the page the visitor came from as the place to return to. `components/user-auth-form.tsx:34` Carries: email.
3. **NextAuth endpoint**: The call arrives at the NextAuth endpoint, which runs it with the options from lib/auth.ts. `pages/api/auth/[...nextauth].ts:6` Carries: email.
4. **MySQL**: sendVerificationRequest finds the user by email and reads only whether the address was verified before. `lib/auth.ts:32` Carries: email.
5. **Core library**: A verified address gets the sign-in template and a new one gets the activation template. `lib/auth.ts:41`
6. **Postmark**: Postmark is sent the address, the one-time sign-in link and the product name, and sends the email. `lib/auth.ts:48` Carries: email, url.
7. **Core library**: Sessions are kept as JWTs, so signing in writes no session row. `lib/auth.ts:19`
8. **Core library**: The jwt callback loads the user by email and puts the id, name, email and picture from the database into the token. `lib/auth.ts:83` Carries: email, name, id.
9. **Sign-in redirect middleware**: The middleware reads the token. A signed-in visitor is let into /dashboard and /editor, and is sent to /dashboard from /login. `middleware.ts:7`

```mermaid
sequenceDiagram
  participant p0 as Sign-in and sign-up pages
  participant p1 as App components
  participant p2 as NextAuth endpoint
  participant p3 as MySQL
  participant p4 as Core library
  participant p5 as Postmark
  participant p6 as Sign-in redirect middleware
  p0->>p1: 2. email
  p1->>p2: 3. email
  p2->>p3: 4. email
  p3->>p4: 5. A verified address gets the sign-in template an…
  p4->>p5: 6. email, url
  p5->>p4: 7. Sessions are kept as JWTs, so signing in writes…
  p4->>p4: 8. email, name, id
  p4->>p6: 9. The middleware reads the token. A signed-in vis…
```

### Change your name

A signed-in user types a new name on the settings page, and it is saved on their own user row.

1. **App components**: The name form sends the new name to PATCH /api/users/[userId], with the user's own id in the address. `components/user-name-form.tsx:46` Carries: name.
2. **REST API**: The handler answers 403 unless the id in the address is the session user's own, then checks the body against userNameSchema. `app/api/users/[userId]/route.ts:14` Carries: name.
3. **Validation schemas**: userNameSchema accepts a name of 3 to 32 characters. `lib/validations/user.ts:3` Carries: name.
4. **MySQL**: Updates the name on the row whose id is the session user's. `app/api/users/[userId]/route.ts:33` Carries: name.

```mermaid
sequenceDiagram
  participant p0 as App components
  participant p1 as REST API
  participant p2 as Validation schemas
  participant p3 as MySQL
  p0->>p1: 2. name
  p1->>p2: 3. name
  p2->>p3: 4. name
```

## How it could scale

Sessions are signed tokens and nothing is kept in memory, so more traffic is the easy part. The first limits are the post lists with no limit, and that nothing checks a change before release or records a failure after it.

### More people using it at once

- **Sessions are signed tokens, but each read queries the user row** (Core library). Now: Sessions are JWTs, so no instance holds state, but the jwt callback looks the user up by email whenever NextAuth reads a session. Next: Add instances freely, and read the user only at sign-in or when the profile changes once the database is the limit. `lib/auth.ts:19` `lib/auth.ts:84`

### More data

- **Post lists are loaded with no limit** (REST API). Now: GET /api/posts and the dashboard page each load every post the user owns in one query. Next: Add a limit and a cursor before an account holds hundreds of posts. `app/api/posts/route.ts:23` `app/(dashboard)/dashboard/page.tsx:23`

### More customers or teams

- **Data is keyed only by user id** (Database schema). Now: Each post belongs to one user through authorId, and there is no organisation or team table. Next: Selling to teams needs an organisation table, a tenant key on posts and one place that enforces it. `prisma/schema.prisma:82`

### More people working on the code

- **No tests and no CI** (Configuration). Now: There is no test script and no workflow folder, so every change is checked by hand. Next: Add a type check and a few end-to-end tests of sign-in, posting and checkout, and run them on every push. `package.json:9`

### Cost as it grows

- **No rate limit seen on any way in** (NextAuth endpoint). Now: No rate limit was seen in the middleware or in any handler, including the sign-in that sends a Postmark email for each request. Next: Limit sign-in emails per address and per caller, since each one is a paid send. `lib/auth.ts:31` `middleware.ts:5`

### Running it day to day

- **An unexpected API error is answered with 500 and not logged** (REST API). Now: The catch in each API handler answers an unexpected error with an empty 500 and writes no log line. Next: Add error tracking and one log line per failed request. `app/api/posts/route.ts:36` `app/api/posts/route.ts:81`


---
Written by R3po 0.3 from the code at `298a885` on 2026-12-29. Source of truth: `.r3po/passport.json`. 3D map: `.r3po/map.html`.
