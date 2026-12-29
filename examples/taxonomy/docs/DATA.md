# taxonomy: data dictionary

Stores name, email and image for each user in the users table

The User model keeps name, email and image, and the email is the sign-in address. The sign-in link email is sent through Postmark to that address. The Stripe checkout route passes the user's email to Stripe as customer_email.

## Account

Defined in `prisma/schema.prisma:13` (Database schema).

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

Defined in `prisma/schema.prisma:35` (Database schema).

| Field | Type | Kind |
|---|---|---|
| `id` | String |  |
| `sessionToken` | String | Credential |
| `userId` | String |  |
| `expires` | DateTime |  |

## User

Defined in `prisma/schema.prisma:45` (Database schema).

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

Defined in `prisma/schema.prisma:66` (Database schema).

| Field | Type | Kind |
|---|---|---|
| `identifier` | String | Personal data |
| `token` | String | Credential |
| `expires` | DateTime |  |

## Post

Defined in `prisma/schema.prisma:75` (Database schema).

| Field | Type | Kind |
|---|---|---|
| `id` | String |  |
| `title` | String |  |
| `content` | Json? |  |
| `published` | Boolean |  |
| `createdAt` | DateTime |  |
| `updatedAt` | DateTime |  |
| `authorId` | String |  |

## Shapes that travel

What a request, a form or a message must look like. A table is data at rest. A shape is data on the move.

### routeContextSchema

Declared in `app/api/posts/[postId]/route.ts:8` (REST API), with zod. Taken by `DELETE /api/posts/[postId]`.

| Field | Type | Kind |
|---|---|---|
| `params` | object |  |

### postCreateSchema

Declared in `app/api/posts/route.ts:9` (REST API), with zod. Taken by `POST /api/posts`.

| Field | Type | Kind |
|---|---|---|
| `title` | string |  |
| `content` | string |  |

### userAuthSchema

Declared in `lib/validations/auth.ts:3` (Validation schemas), with zod. Taken by "Sign In with Email" in App components.

| Field | Type | Kind |
|---|---|---|
| `email` | string | Personal data |

### ogImageSchema

Declared in `lib/validations/og.ts:3` (Validation schemas), with zod. Taken by `GET /api/og`.

| Field | Type | Kind |
|---|---|---|
| `heading` | string |  |
| `type` | string |  |
| `mode` | enum |  |

### postPatchSchema

Declared in `lib/validations/post.ts:3` (Validation schemas), with zod. Taken by "Save" in App components, `PATCH /api/posts/[postId]`.

| Field | Type | Kind |
|---|---|---|
| `title` | string |  |
| `content` | any |  |

### userNameSchema

Declared in `lib/validations/user.ts:3` (Validation schemas), with zod. Taken by "Save" in App components, `PATCH /api/users/[userId]`.

| Field | Type | Kind |
|---|---|---|
| `name` | string | Personal data |

## Where personal data travels

| From | To | What | How |
|---|---|---|---|
| REST API | Stripe | email | checkout, portal |
| Core library | Postmark | email | login emails |
| Core library | MySQL | name, email, image | users, sessions, plan |
| App components | NextAuth endpoint | email | signIn() from the form |
| Core library | GitHub | name, email, image | github sign-in |
| REST API | MySQL | name | through lib/db |

## Outside services

- **Vercel Analytics**: Vercel's page analytics, loaded on every page by the root layout through components/analytics.tsx. What it collects is decided by Vercel's script and cannot be read from this code.
- **Postmark**: Sends the sign-in and account activation emails for the email login, using Postmark templates chosen in lib/auth.ts. The recipient address, the sign-in link and the product name are sent to Postmark. Receives: email, sign-in link.
- **Stripe**: Takes payment for the Pro plan on its own hosted pages: Checkout to subscribe and the billing portal to manage. It gets the user's email when a checkout starts, and calls the app's webhook when a payment goes through. Receives: email, Stripe customer id, Stripe subscription id.
- **GitHub**: Signs users in with their GitHub account, and answers one API call for the repo's star count on the home page. That call sends a server-side access token and nothing about the visitor. Receives: name, email, image.


---
Written by R3po 0.3 from the code at `298a885` on 2026-12-29. Source of truth: `.r3po/passport.json`. 3D map: `.r3po/map.html`.
