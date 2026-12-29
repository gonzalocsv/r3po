# fieldnotes: data dictionary

Stores name and email for each user on the User model

The User model holds email (unique) and an optional name, and each user is linked to a team. The email is also passed to Stripe as customer_email when a checkout starts. Note bodies from the team go to the notes assistant, and the email tool there takes its recipient address from the model's own arguments. The note form schema accepts shareWithEmail, but saveNote in features/notes/store.ts does not write it to the database. A person should check whether the assistant's email tool and the note body sent to the model need controls.

## Team

Defined in `prisma/schema.prisma:10` (Database schema).

| Field | Type | Kind |
|---|---|---|
| `id` | String |  |
| `name` | String | Personal data |
| `plan` | String |  |
| `stripeCustomerId` | String? |  |

## User

Defined in `prisma/schema.prisma:19` (Database schema).

| Field | Type | Kind |
|---|---|---|
| `id` | String |  |
| `email` | String | Personal data |
| `name` | String? | Personal data |
| `teamId` | String |  |

## Note

Defined in `prisma/schema.prisma:28` (Database schema).

| Field | Type | Kind |
|---|---|---|
| `id` | String |  |
| `title` | String |  |
| `body` | String |  |
| `summary` | String? |  |
| `teamId` | String |  |
| `authorId` | String |  |

## Shapes that travel

What a request, a form or a message must look like. A table is data at rest. A shape is data on the move.

### noteCreateSchema

Declared in `features/notes/schema.ts:4` (Notes store), with zod. Taken by "Save note" in Note, ask and upgrade UI, `POST /api/notes`.

| Field | Type | Kind |
|---|---|---|
| `title` | string |  |
| `body` | string |  |
| `shareWithEmail` | string | Personal data |

## Where personal data travels

| From | To | What | How |
|---|---|---|---|
| Assistant and its tools | OpenAI | question, team id, note content | Question, team id, tool results |
| Billing | Stripe | email, team id | Checkout session |
| Note summaries | OpenAI | note title, note body | Title and whole body |
| Assistant and its tools | Resend | email, note content | email_teammate |
| Assistant and its tools | PostgreSQL | note content | search_notes |

## Outside services

- **OpenAI**: Used for two things. The notes assistant in features/assistant/agent.ts runs a gpt-4o-mini agent that searches team notes, reads linked pages and can email a teammate. features/summary/summarize.ts sends a note's title and full body to gpt-4o-mini to get a two-line summary. Receives: note title, note body, team notes, assistant questions.
- **Stripe**: Takes payment for the Pro plan. createCheckout in features/billing/stripe.ts opens a subscription checkout for a user's email and team id. markTeamPro sets the team's plan to pro and saves its Stripe customer id. Receives: user email, team id, Stripe customer id.
- **GitHub OAuth**: GitHub is the only way to sign in. NextAuth sends the user there and reads back their email. Receives: email.
- **Resend**: Sends email. The assistant's email tool posts the address, subject and text to its HTTP API. Receives: email, note content.


---
Written by R3po 0.3 from the code at `216ad09` on 2026-12-29. Source of truth: `.r3po/passport.json`. 3D map: `.r3po/map.html`.
