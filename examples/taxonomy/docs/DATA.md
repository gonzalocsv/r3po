# taxonomy: data dictionary

Stores name, email, avatar URL and OAuth tokens for every user

Personal data lives in the users and accounts tables. Email addresses are also sent to Postmark for login emails and to Stripe at checkout. There is no data export or deletion feature.

## Account

Defined in `prisma/schema.prisma:13` (Prisma schema).

| Field | Type | Kind |
|---|---|---|
| `id` | String |  |
| `userId` | String |  |
| `type` | String |  |
| `provider` | String |  |
| `providerAccountId` | String |  |
| `refresh_token` | String? | Credential |
| `access_token` | String? | Credential |
| `expires_at` | Int? |  |
| `token_type` | String? |  |
| `scope` | String? |  |
| `id_token` | String? | Credential |
| `session_state` | String? |  |
| `createdAt` | DateTime |  |
| `updatedAt` | DateTime |  |

## Session

Defined in `prisma/schema.prisma:35` (Prisma schema).

| Field | Type | Kind |
|---|---|---|
| `id` | String |  |
| `sessionToken` | String | Credential |
| `userId` | String |  |
| `expires` | DateTime |  |

## User

Defined in `prisma/schema.prisma:45` (Prisma schema).

| Field | Type | Kind |
|---|---|---|
| `id` | String |  |
| `name` | String? | Personal data |
| `email` | String? | Personal data |
| `emailVerified` | DateTime? |  |
| `image` | String? | Personal data |
| `createdAt` | DateTime |  |
| `updatedAt` | DateTime |  |
| `stripeCustomerId` | String? |  |
| `stripeSubscriptionId` | String? |  |
| `stripePriceId` | String? |  |
| `stripeCurrentPeriodEnd` | DateTime? |  |

## VerificationToken

Defined in `prisma/schema.prisma:66` (Prisma schema).

| Field | Type | Kind |
|---|---|---|
| `identifier` | String |  |
| `token` | String | Credential |
| `expires` | DateTime |  |

## Post

Defined in `prisma/schema.prisma:75` (Prisma schema).

| Field | Type | Kind |
|---|---|---|
| `id` | String |  |
| `title` | String |  |
| `content` | Json? |  |
| `published` | Boolean |  |
| `createdAt` | DateTime |  |
| `updatedAt` | DateTime |  |
| `authorId` | String |  |

## Where personal data travels

| From | To | What | How |
|---|---|---|---|
| App components | REST API | name, post content | fetch from the browser |
| REST API | Stripe | email | checkout, portal, webhook |
| Core library | Postmark | email | login emails |
| Core library | MySQL (PlanetScale) | email, OAuth tokens | Prisma client |
| Core library | GitHub OAuth | name, email, avatar URL | Sign in with GitHub |
| REST API | MySQL (PlanetScale) | name, email | through lib/db |

## Outside services

- **Vercel Analytics**: Page-view analytics loaded in the root layout. Receives page URLs and anonymous visit data. Receives: page views.
- **Postmark**: Sends the sign-in and account activation emails. Receives the user's email address and a one-time login link. Receives: email.
- **Stripe**: Handles checkout, the billing portal and subscription events. Card details never touch this app. Receives: email, user id.
- **GitHub OAuth**: Identity provider for the Sign in with GitHub button. Returns the user's name, email and avatar. Receives: name, email, avatar URL.


---
Written by R3po 0.1 from the code at `298a885` on 2026-11-28. Source of truth: `.r3po/passport.json`. 3D map: `.r3po/map.html`.
