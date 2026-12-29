# Writing guide

The passport is read by people who did not write the code: a new developer, a product lead, a security reviewer, a CMO who built the tool. Write for a smart person who has never opened this repo.

## Rules

1. Plain words. If a non-engineer would not know the term, either explain it in five words or put it in the glossary.
2. Say what it does, then why it exists. Not how it is implemented.
3. Be specific to this repo. If the sentence would be true of any repo, delete it.
4. Present tense, active voice. "Sends login emails", not "Login emails are sent by".
5. No praise and no opinion. Not "robust", "clean", "well-structured", "simple".
6. Name real things: routes, tables, providers, limits. "Free users are capped at 3 posts" beats "enforces plan limits".
7. Never start with the node's own name or with "This module".

## Node names

32 characters or fewer. A noun phrase a teammate would say out loud.

| Draft name | Better |
|---|---|
| Api | REST API |
| Lib | Core library |
| Ui | UI primitives |
| Other experience | Post editor |
| middleware.ts | Auth middleware |
| [...nextauth].ts | NextAuth endpoint |
| App | Marketing and blog |

For datastores, name the engine and the host when known: "PostgreSQL (Supabase)". For external services, use the product name: "Stripe", "OpenAI".

## Node summaries

One or two sentences, 360 characters or fewer.

Pattern: **[What it does]. [The one thing a newcomer must know about it].**

| Weak | Strong |
|---|---|
| Contains the API routes for the application. | Route handlers for posts, user profile, Stripe checkout and the Stripe webhook. Each handler checks the session itself. |
| Utility functions and helpers. | Shared server logic: NextAuth configuration, the Prisma client, session lookup and the check for whether a user is on the Pro plan. |
| The database. | The only database. Holds user profiles, linked OAuth accounts, Stripe subscription ids and every post. |
| Stripe integration. | Handles checkout, the billing portal and subscription events. Card details never touch this app. |
| Handles AI functionality. | Builds the prompt from the customer's ticket and last five replies, calls the model, and stores the draft answer for an agent to approve. |

For external services, always say what data is sent to them.

## What it does

`does` is two to five statements per part. Each starts with a verb, fits on one line, and names something a reader could look for in the code.

| Weak | Strong |
|---|---|
| Handles posts | Creates, lists, updates and deletes posts for the signed-in user |
| Manages billing | Opens Stripe checkout or the billing portal |
| Business logic | Stops free users at 3 posts |
| Validation | Validates post titles and content |

Order them by what a newcomer most needs to know. Do not repeat the summary.

## Buttons and forms

The scanner writes `does` for each control from what its handler calls: "Calls POST /api/posts, then goes to /editor/:id." Keep it when it is right. Rewrite it when a plain sentence is clearer: "Creates an empty post and opens it in the editor."

`label` is the text a person sees on the control. Fix it when the scanner fell back to a handler name.

## repo.oneLiner and repo.purpose

`oneLiner`: 140 characters or fewer. What it is, in the words the owner would use.

- Weak: "A Next.js application with authentication and payments."
- Strong: "Internal tool that drafts replies to support tickets for the CX team to approve."

`purpose`: two to four sentences. The problem, who has it, what the repo does about it.

`highlights`: three to five sentences, each a fact a newcomer would otherwise learn the hard way. "Every API route checks the session itself. There is no shared guard in front of the API." Not a feature list.

`audience`: who uses the running product. "Paying customers", "The marketing team", "Developers learning Next.js".

`status`: `prototype` (experiment, demo, not relied on), `internal` (used inside one organisation), `production` (serves external users or customers), `unknown`.

## Flow notes

A flow is a story with a subject. Each note is one sentence saying what happens at that node in this story.

- Weak: "The API is called."
- Strong: "GET /api/users/stripe creates a Stripe Checkout session with the user's id and email."

Name the flow after what the user does: "Sign in with an email link", "Upgrade to Pro", "Ask the assistant a question". Two to nine steps. A node may appear twice.

`carries` is what arrives at a step, as a few names. Use the names the code uses (`email`, `ticketId`, `priceId`), not a description of them, so the map can follow one field from a form to a table. Name the personal fields first. Leave out what never matters to a reader, such as a request id.

- Weak: `["user data", "payload"]`
- Strong: `["email", "name", "priceId"]`

`at` is the line where the step happens: the handler's first line, the function that is called, the query that writes. Not the top of the file.

## Agents

`summary`: what the model is asked to do, and who or what starts it. "Answers questions about a team's notes. Started by the Ask box through POST /api/assistant."

Each of the three answers has a `note` of one sentence that names the thing, so a reader can check it.

| Weak | Strong |
|---|---|
| It processes user input | Reads the body of the support ticket, which a customer writes |
| Has database access | search_notes returns every note of the team id the model passes |
| Can perform actions | email_teammate sends mail to any address through Resend |

Write `no` only when you looked and it cannot. Write `unknown` when the lines do not say.

## Questions for the owners

A question is something the code cannot answer and a person can: why, whether it is meant, what the plan is. One or two sentences, with the place.

- Weak: "Is the API secure?"
- Strong: "DELETE /api/notes/[id] has no sign-in check while the other note routes do. Is that on purpose?"

Do not ask what you could find by reading. Do not answer a question yourself.

## Link labels

Optional, 30 characters or fewer, lower case. Say what travels or why: "checkout, portal, webhook", "login emails", "guards /dashboard", "fetch from the browser".

## Gotchas

Things that would cost a new person an hour. One sentence each, with the file when it helps.

- "API routes return 403, not 401, when there is no session."
- "Two auth endpoints exist. Only pages/api/auth/[...nextauth].ts is live."
- "The free-plan post cap is checked in app/api/posts/route.ts, not in the database."

Only write what you saw in the code. Do not pad the list.

## Glossary

Terms that are specific to this repo or its framework and appear in your summaries. Three to eight entries. Skip it if there are none.

## Policy answers

90 characters or fewer. A fact a reviewer can check.

| Weak | Strong |
|---|---|
| PII is handled properly | Stores name, email and avatar URL for every user |
| Uses authentication | NextAuth: GitHub OAuth or email magic link, JWT sessions |
| Multi-tenancy not implemented | Not multi-tenant. Rows are scoped to one user by authorId |
| Secure | 15 env vars, .env is git-ignored |
