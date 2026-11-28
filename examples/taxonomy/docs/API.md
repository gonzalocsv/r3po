# taxonomy: API reference

## REST API

Route handlers for posts, user profile, Stripe checkout and the Stripe webhook, plus social-card image generation. Each handler checks the session itself.

| Method | Path | Who may call it | What it does | Set off by | Defined in |
|---|---|---|---|---|---|
| GET | `/api/og` | Open to anyone | Draws the social card image for a page. |  | `app/api/og/route.tsx` |
| DELETE | `/api/posts/[postId]` | Signed-in users |  | "Delete" in App components | `app/api/posts/[postId]/route.ts` |
| PATCH | `/api/posts/[postId]` | Signed-in users |  | "Save" in App components | `app/api/posts/[postId]/route.ts` |
| GET | `/api/posts` | Signed-in users |  |  | `app/api/posts/route.ts` |
| POST | `/api/posts` | Signed-in users | Creates a post. Free users are capped at 3. | "New post" in App components | `app/api/posts/route.ts` |
| PATCH | `/api/users/[userId]` | Signed-in users |  | "Save" in App components | `app/api/users/[userId]/route.ts` |
| GET | `/api/users/stripe` | Signed-in users | Returns a Stripe checkout or billing portal URL. | "Manage Subscription" in App components | `app/api/users/stripe/route.ts` |
| POST | `/api/webhooks/stripe` | Secret key or signature | Called by Stripe. The signature is verified before anything is read. |  | `app/api/webhooks/stripe/route.ts` |

## NextAuth endpoint

The /api/auth/* endpoint that NextAuth uses for sign-in, OAuth callbacks and sign-out. All behaviour is configured in lib/auth.ts.

| Method | Path | Who may call it | What it does | Set off by | Defined in |
|---|---|---|---|---|---|
| ANY | `/api/auth/[...nextauth]` | Open to anyone | Sign-in, OAuth callbacks and sign-out, handled by NextAuth. |  | `pages/api/auth/[...nextauth].ts` |

## Screens

| URL | Part | File |
|---|---|---|
| `/[...slug]` | Marketing and blog | `app/(marketing)/[...slug]/page.tsx` |
| `/blog/[...slug]` | Marketing and blog | `app/(marketing)/blog/[...slug]/page.tsx` |
| `/blog` | Marketing and blog | `app/(marketing)/blog/page.tsx` |
| `/` | Marketing and blog | `app/(marketing)/page.tsx` |
| `/pricing` | Marketing and blog | `app/(marketing)/pricing/page.tsx` |
| `/docs/[[...slug]]` | Docs and guides | `app/(docs)/docs/[[...slug]]/page.tsx` |
| `/guides/[...slug]` | Docs and guides | `app/(docs)/guides/[...slug]/page.tsx` |
| `/guides` | Docs and guides | `app/(docs)/guides/page.tsx` |
| `/dashboard/billing` | Dashboard | `app/(dashboard)/dashboard/billing/page.tsx` |
| `/dashboard` | Dashboard | `app/(dashboard)/dashboard/page.tsx` |
| `/dashboard/settings` | Dashboard | `app/(dashboard)/dashboard/settings/page.tsx` |
| `/login` | Login and register | `app/(auth)/login/page.tsx` |
| `/register` | Login and register | `app/(auth)/register/page.tsx` |
| `/editor/[postId]` | Post editor | `app/(editor)/editor/[postId]/page.tsx` |

## Buttons and forms

| Control | Part | What it sets off | Code |
|---|---|---|---|
| Manage Subscription (form) | App components | Calls GET /api/users/stripe. | `components/billing-form.tsx:57` |
| Save (form) | App components | Calls PATCH /api/posts/[postId]. | `components/editor.tsx:124` |
| New post (button) | App components | Calls POST /api/posts, then goes to /editor/:id. | `components/post-create-button.tsx:62` |
| Delete (button) | App components | Calls DELETE /api/posts/[postId]. | `components/post-operations.tsx:88` |
| Sign out (button) | App components | Starts sign out. | `components/user-account-nav.tsx:53` |
| Sign In with Email (form) | App components | Starts sign in with email. | `components/user-auth-form.tsx:61` |
| Github (button) | App components | Starts sign in with github. | `components/user-auth-form.tsx:104` |
| Save (form) | App components | Calls PATCH /api/users/[userId]. | `components/user-name-form.tsx:79` |


---
Written by R3po 0.1 from the code at `298a885` on 2026-11-28. Source of truth: `.r3po/passport.json`. 3D map: `.r3po/map.html`.
