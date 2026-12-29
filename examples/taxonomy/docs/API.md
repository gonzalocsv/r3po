# taxonomy: API reference

## REST API

Route handlers under /api for posts, the user's name, Stripe billing, the Stripe webhook and the social preview image. The middleware does not cover /api, so each handler finds the session itself.

| Method | Path | Who may call it | Takes | What it does | Set off by | Defined in |
|---|---|---|---|---|---|---|
| GET | `/api/og` | Open to anyone | `ogImageSchema` | Draws the social preview image that the public pages point to. It reads no user data. |  | `app/api/og/route.tsx:15` |
| DELETE | `/api/posts/[postId]` | Open to anyone | `routeContextSchema` | Meant for the post's author. The check it calls, at line 83, has no branch for a missing session, so these lines turn nobody away for lacking one. Read, not run. | "Delete" in App components | `app/api/posts/[postId]/route.ts:14` |
| PATCH | `/api/posts/[postId]` | Open to anyone | `postPatchSchema` | Meant for the post's author. The check it calls, at line 83, has no branch for a missing session, so these lines turn nobody away for lacking one. Read, not run. | "Save" in App components | `app/api/posts/[postId]/route.ts:44` |
| GET | `/api/posts` | Signed-in users |  | Answers 403 when there is no session. |  | `app/api/posts/route.ts:14` |
| POST | `/api/posts` | Signed-in users | `postCreateSchema` | Answers 403 when there is no session. | "New post" in App components | `app/api/posts/route.ts:41` |
| PATCH | `/api/users/[userId]` | Signed-in users | `userNameSchema` | Answers 403 unless the id in the address is the session user's own. | "Save" in App components | `app/api/users/[userId]/route.ts:14` |
| GET | `/api/users/stripe` | Signed-in users |  | Answers 403 without a session user and email. | "Manage Subscription" in App components | `app/api/users/stripe/route.ts:12` |
| POST | `/api/webhooks/stripe` | Secret key or signature |  | The event is built from the Stripe-Signature header and the webhook secret. |  | `app/api/webhooks/stripe/route.ts:8` |

## NextAuth endpoint

The one live route for signing in. It hands every request under /api/auth to NextAuth with the options from lib/auth.ts. A second copy under app/api/auth is switched off by the underscore in its file name.

| Method | Path | Who may call it | Takes | What it does | Set off by | Defined in |
|---|---|---|---|---|---|---|
| ANY | `/api/auth/[...nextauth]` | Open to anyone |  | The way in for signing in itself. |  | `pages/api/auth/[...nextauth].ts:6` |

## Checks seen in each handler

Read from each handler's own lines and the functions of its file that it calls. A number is the line where a sign of that check was seen. A dash means it was not seen there: the check can still sit in middleware, a wrapper in another file or a framework setting.

| Way in | Sign-in check | Role check | Tenant scope | Input check | Rate limit | Signature check |
|---|---|---|---|---|---|---|
| `GET /api/og` | – | – | – | 21 | – | – |
| `DELETE /api/posts/[postId]` | 84 | – | – | 20 | – | – |
| `PATCH /api/posts/[postId]` | 84 | – | – | 50 | – | – |
| `GET /api/posts` | 16 | – | – | – | – | – |
| `POST /api/posts` | 43 | – | – | 67 | – | – |
| `PATCH /api/users/[userId]` | 23 | – | – | 20 | – | – |
| `GET /api/users/stripe` | 14 | – | – | – | – | – |
| `POST /api/webhooks/stripe` | – | – | – | – | – | 10 |
| `ANY /api/auth/[...nextauth]` | – | – | – | – | – | – |

## Screens

| URL | Part | File |
|---|---|---|
| `/[...slug]` | Public marketing site | `app/(marketing)/[...slug]/page.tsx` |
| `/blog/[...slug]` | Public marketing site | `app/(marketing)/blog/[...slug]/page.tsx` |
| `/blog` | Public marketing site | `app/(marketing)/blog/page.tsx` |
| `/` | Public marketing site | `app/(marketing)/page.tsx` |
| `/pricing` | Public marketing site | `app/(marketing)/pricing/page.tsx` |
| `/docs/[[...slug]]` | Docs and guides | `app/(docs)/docs/[[...slug]]/page.tsx` |
| `/guides/[...slug]` | Docs and guides | `app/(docs)/guides/[...slug]/page.tsx` |
| `/guides` | Docs and guides | `app/(docs)/guides/page.tsx` |
| `/dashboard/billing` | Account dashboard | `app/(dashboard)/dashboard/billing/page.tsx` |
| `/dashboard` | Account dashboard | `app/(dashboard)/dashboard/page.tsx` |
| `/dashboard/settings` | Account dashboard | `app/(dashboard)/dashboard/settings/page.tsx` |
| `/login` | Sign-in and sign-up pages | `app/(auth)/login/page.tsx` |
| `/register` | Sign-in and sign-up pages | `app/(auth)/register/page.tsx` |
| `/editor/[postId]` | Post editor page | `app/(editor)/editor/[postId]/page.tsx` |

## Buttons and forms

| Control | Part | What it sets off | Code |
|---|---|---|---|
| Manage Subscription (form) | App components | Asks the API for a Stripe link and sends the browser to it: Checkout for a free user, the billing portal for a Pro user. | `components/billing-form.tsx:57` |
| Save (form) | App components | Saves the post's title and the editor's content. | `components/editor.tsx:124` |
| New post (button) | App components | Creates a post titled Untitled Post and opens it in the editor. | `components/post-create-button.tsx:62` |
| Delete (button) | App components | Deletes the post, after a confirmation dialog. | `components/post-operations.tsx:88` |
| Sign out (button) | App components | Signs the user out and returns to the login page. | `components/user-account-nav.tsx:53` |
| Sign In with Email (form) | App components | Asks NextAuth to email a sign-in link to the address typed. | `components/user-auth-form.tsx:61` |
| Github (button) | App components | Starts sign-in with GitHub. | `components/user-auth-form.tsx:104` |
| Save (form) | App components | Saves the user's display name. | `components/user-name-form.tsx:79` |


---
Written by R3po 0.3 from the code at `298a885` on 2026-12-29. Source of truth: `.r3po/passport.json`. 3D map: `.r3po/map.html`.
