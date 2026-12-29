# fieldnotes: API reference

## Notes, billing and AI API

Serves the notes, billing, assistant and sign-in endpoints the app calls. Notes are read and saved per team, and a free team stops at 20 notes. Stripe checkout and the Stripe webhook, and the OpenAI calls for note summaries and the assistant, also run here.

| Method | Path | Who may call it | Takes | What it does | Set off by | Defined in |
|---|---|---|---|---|---|---|
| POST | `/api/assistant` | Signed-in users |  |  | "Ask the assistant" in Note, ask and upgrade UI | `app/api/assistant/route.ts:4` |
| GET | `/api/auth/[...nextauth]` | Open to anyone |  |  |  | `app/api/auth/[...nextauth]/route.ts:5` |
| POST | `/api/auth/[...nextauth]` | Open to anyone |  |  |  | `app/api/auth/[...nextauth]/route.ts:5` |
| POST | `/api/billing/checkout` | Signed-in users |  |  | "Upgrade to Pro" in Note, ask and upgrade UI | `app/api/billing/checkout/route.ts:4` |
| DELETE | `/api/notes/[id]` | Open to anyone |  |  |  | `app/api/notes/[id]/route.ts:3` |
| GET | `/api/notes` | Signed-in users |  |  |  | `app/api/notes/route.ts:7` |
| POST | `/api/notes` | Signed-in users | `noteCreateSchema` |  | "Save note" in Note, ask and upgrade UI | `app/api/notes/route.ts:13` |
| POST | `/api/webhooks/stripe` | Secret key or signature |  |  |  | `app/api/webhooks/stripe/route.ts:4` |

## Assistant and its tools

Answers questions about a team's notes using an OpenAI agent. It can search the team's notes, read a web page that a note links to, and email a teammate a summary.

| Method | Path | Who may call it | Takes | What it does | Set off by | Defined in |
|---|---|---|---|---|---|---|
| TOOL | `search_notes` | Not checked |  |  |  | `features/assistant/agent.ts:7` |
| TOOL | `fetch_page` | Not checked |  |  |  | `features/assistant/agent.ts:14` |
| TOOL | `email_teammate` | Not checked |  |  |  | `features/assistant/agent.ts:21` |

## Checks seen in each handler

Read from each handler's own lines and the functions of its file that it calls. A number is the line where a sign of that check was seen. A dash means it was not seen there: the check can still sit in middleware, a wrapper in another file or a framework setting.

| Way in | Sign-in check | Role check | Tenant scope | Input check | Rate limit | Signature check |
|---|---|---|---|---|---|---|
| `POST /api/assistant` | 5 | – | 8 | – | – | – |
| `GET /api/auth/[...nextauth]` | – | – | – | – | – | – |
| `POST /api/auth/[...nextauth]` | – | – | – | – | – | – |
| `POST /api/billing/checkout` | 5 | – | – | – | – | – |
| `DELETE /api/notes/[id]` | – | – | – | – | – | – |
| `GET /api/notes` | 8 | – | 10 | – | – | – |
| `POST /api/notes` | 14 | – | 18 | 17 | – | – |
| `POST /api/webhooks/stripe` | – | – | – | – | – | 5 |

## Screens

| URL | Part | File |
|---|---|---|
| `/` | Home and sign-in pages | `app/page.tsx` |
| `/login` | Home and sign-in pages | `app/login/page.tsx` |

## Buttons and forms

| Control | Part | What it sets off | Code |
|---|---|---|---|
| Ask the assistant (form) | Note, ask and upgrade UI | Calls POST /api/assistant. | `components/ask-box.tsx:13` |
| Save note (form) | Note, ask and upgrade UI | Calls POST /api/notes. | `components/note-form.tsx:14` |
| Upgrade to Pro (button) | Note, ask and upgrade UI | Calls POST /api/billing/checkout. | `components/upgrade-button.tsx:8` |
| Sign in with GitHub (button) | Home and sign-in pages | Starts sign in with github. | `app/login/page.tsx:5` |


---
Written by R3po 0.3 from the code at `216ad09` on 2026-12-29. Source of truth: `.r3po/passport.json`. 3D map: `.r3po/map.html`.
