# fieldnotes: architecture

The system is described as six layers, from what people see down to what keeps it running.

## Map

```mermaid
flowchart TB
  subgraph L_experience["Experience"]
    n0["Note, ask and upgrade UI"]
    n1["Home and sign-in pages"]
  end
  subgraph L_interface["Interface"]
    n2["Notes, billing and AI API"]
  end
  subgraph L_logic["Logic"]
    n3["Assistant and its tools"]
    n4["Notes store"]
    n5["Billing"]
    n6["Sign-in and sessions"]
    n7["Note summaries"]
  end
  subgraph L_data["Data"]
    n8["Database schema"]
    n10["PostgreSQL"]
  end
  subgraph L_external["External"]
    n11["OpenAI"]
    n12["Stripe"]
    n13["GitHub OAuth"]
    n14["Resend"]
  end
  subgraph L_foundation["Foundation"]
    n9["Configuration"]
  end
  n0 -->|calls| n2
  n2 -->|calls| n6
  n2 -->|calls| n4
  n2 -->|calls| n5
  n1 -->|renders| n0
  n2 -->|calls| n3
  n2 -->|calls| n7
  n2 -->|calls| n8
  n0 -->|reads-writes| n4
  n3 -->|calls| n8
  n3 -->|sends| n11
  n6 -->|calls| n8
  n5 -->|calls| n8
  n5 -->|sends| n12
  n4 -->|calls| n8
  n7 -->|sends| n11
  n8 -->|reads-writes| n10
  n6 -->|authenticates| n13
  n3 -->|sends| n14
  n12 -->|triggers| n2
  n3 -->|reads| n10
```

## Experience

_What people see and touch: pages, screens, components, client-side state._

### Note, ask and upgrade UI

Client-side widgets for the home page. One form saves a note with an optional share-with email, one box sends a question to the assistant and shows the answer, and one button starts the Pro upgrade checkout.

- Saves a note by posting its title, body and optional share-with email to /api/notes.
- Sends a question to /api/assistant and shows the returned answer under the ask box.
- Posts to /api/billing/checkout and sends the browser to the returned URL to upgrade to Pro.

Depends on: Notes, billing and AI API (calls); Notes store (reads-writes).

Code: `components/`

### Home and sign-in pages

Shows the Fieldnotes home page, which holds the note form, the ask box and the upgrade button. Also has a login page with a single button that starts GitHub sign-in.

- Renders the Fieldnotes home page with the note form, ask box and upgrade button.
- Starts GitHub sign-in through next-auth when the login page button is clicked.

Depends on: Note, ask and upgrade UI (renders).

Code: `app/`, `app/login/`

## Interface

_Where requests enter: API routes, server actions, webhooks, CLI commands, middleware._

### Notes, billing and AI API

Serves the notes, billing, assistant and sign-in endpoints the app calls. Notes are read and saved per team, and a free team stops at 20 notes. Stripe checkout and the Stripe webhook, and the OpenAI calls for note summaries and the assistant, also run here.

- Lists and saves notes for the signed-in user's team
- Stops free teams at 20 notes with a 402 response
- Sends note title and body to OpenAI for a summary before saving
- Creates a Stripe checkout session for the signed-in user
- Marks a team as Pro when Stripe reports a completed checkout, after checking the signature
- Deletes a note by id, and its handler has no sign-in check

Depends on: Sign-in and sessions (calls); Notes store (calls); Billing (calls); Assistant and its tools (calls); Note summaries (calls); Database schema (calls).

Code: `app/api/`

## Logic

_What the product actually does: services, domain rules, jobs, agents, shared libraries._

### Assistant and its tools

Answers questions about a team's notes using an OpenAI agent. It can search the team's notes, read a web page that a note links to, and email a teammate a summary.

- Searches a team's notes for a word, using the team id the model passes in
- Fetches a web page that a note links to
- Sends an email to a teammate through the Resend API

Depends on: Database schema (calls); OpenAI (sends, carries question, team id, note content); Resend (sends, carries email, note content); PostgreSQL (reads, carries note content).

Code: `features/assistant/`

### Notes store

Reads, counts, saves and deletes a team's notes in the database. It also reports whether a team on the free plan has reached the 20-note limit.

- Lists and counts a team's notes, newest first
- Reports when a non-pro team reaches 20 notes
- Saves a note with its summary under the author's team
- Deletes a note by id, taking only the id

Depends on: Database schema (calls); PostgreSQL (configures).

Code: `features/notes/`

### Billing

Starts a Stripe subscription checkout for a team's Pro plan and records the team as Pro once Stripe has a customer for it. It is the billing link between the app and Stripe.

- Creates a Stripe subscription checkout session for a user's team
- Passes the user's email and team id to Stripe checkout
- Sets a team's plan to pro and saves its Stripe customer id

Depends on: Database schema (calls); Stripe (sends, carries email, team id).

Code: `features/billing/`

### Sign-in and sessions

Signs users in with GitHub through next-auth, using JWT sessions. It finds the signed-in user's record by the session email, and returns null when there is no session.

- Signs users in with GitHub OAuth through next-auth, using JWT sessions.
- Finds the signed-in user by session email and returns the user record, or null with no session.

Depends on: Database schema (calls); GitHub OAuth (authenticates).

Code: `features/auth/`

### Note summaries

Turns a note's title and body into a two-line summary by sending the whole note to an OpenAI model. The summary is returned to the caller, which stores it with the note.

- Sends a note's title and full body to an OpenAI chat model
- Asks the model for a summary in two short lines
- Returns the summary text, or an empty string if the model returns none

Depends on: OpenAI (sends, carries note title, note body).

Code: `features/summary/`

## Data

_Where state lives: databases, schemas, migrations, caches, queues, file storage._

### Database schema

Prisma data model for the app's teams, users and notes. Each note and user row carries a teamId, so a team's data is kept together in PostgreSQL.

- Defines the Team, User and Note models and their relations
- Stores each team's plan and Stripe customer id on Team
- Stores each note's title, body and optional summary, scoped by teamId

Depends on: PostgreSQL (reads-writes).

Code: `prisma/`, `lib/`

### PostgreSQL

The PostgreSQL database that holds the app's teams, users and notes, as defined in prisma/schema.prisma. The notes code in features/notes/store.ts reads and writes it through Prisma.

Code: `prisma/schema.prisma`

## External

_Third-party services the code calls: payments, email, AI models, auth providers, analytics._

### OpenAI

Used for two things. The notes assistant in features/assistant/agent.ts runs a gpt-4o-mini agent that searches team notes, reads linked pages and can email a teammate. features/summary/summarize.ts sends a note's title and full body to gpt-4o-mini to get a two-line summary.

Code: `package.json`

### Stripe

Takes payment for the Pro plan. createCheckout in features/billing/stripe.ts opens a subscription checkout for a user's email and team id. markTeamPro sets the team's plan to pro and saves its Stripe customer id.

Depends on: Notes, billing and AI API (triggers).

Code: `package.json`

### GitHub OAuth

GitHub is the only way to sign in. NextAuth sends the user there and reads back their email.

### Resend

Sends email. The assistant's email tool posts the address, subject and text to its HTTP API.

## Foundation

_What keeps it running: config, CI/CD, deploy, tests, tooling._

### Configuration

Project setup for the fieldnotes app. package.json lists the Next.js, Prisma, OpenAI, Stripe and auth dependencies and the dev, build and db:push scripts. AGENTS.md gives contributor rules for builds, schema changes and billing code.

Code: `AGENTS.md`, `README.md`, `package.json`

## How things happen

_Each diagram follows its steps in order. An arrow is the move from one step to the next, with what is carried. It is not a record of which function called which._

### Save a note

A note's title, body and share-with email move from the form through the notes API, where a summary is requested from OpenAI, and then into the database as a saved note.

1. **Note, ask and upgrade UI**: Renders the Save note form with title, body and share-with email fields; submitting calls onSubmit. `components/note-form.tsx:14` Carries: title, body, shareWithEmail.
2. **Notes, billing and AI API**: Answers 401 when nobody is signed in, 402 when a free team is at 20 notes, otherwise summarizes the note and saves it as a 201. `app/api/notes/route.ts:13` Carries: title, body, shareWithEmail.
3. **Sign-in and sessions**: Returns the signed-in user's row, which carries their team id, or null when the session has no email. `features/auth/session.ts:6`
4. **Notes store**: Reports whether a team on any plan other than pro has reached the free note limit. `features/notes/store.ts:14`
5. **Notes store**: Counts the notes already saved for the team. `features/notes/store.ts:10`
6. **Note summaries**: Sends the note title and whole body to the model and returns the text of its reply. `features/summary/summarize.ts:7`
7. **OpenAI**: Calls OpenAI's gpt-4o-mini chat completion with the title and whole note body. `features/summary/summarize.ts:8` Carries: title, body.
8. **Notes store**: Passes the title, body, summary, team and author to the note store. `features/notes/store.ts:18`
9. **PostgreSQL**: Creates the note row through db.note.create with the title, body, summary, team and author. `features/notes/store.ts:19`

```mermaid
sequenceDiagram
  participant p0 as Note, ask and upgrade UI
  participant p1 as Notes, billing and AI API
  participant p2 as Sign-in and sessions
  participant p3 as Notes store
  participant p4 as Note summaries
  participant p5 as OpenAI
  participant p6 as PostgreSQL
  p0->>p1: 2. title, body, shareWithEmail
  p1->>p2: 3. Returns the signed-in user's row, which carries…
  p2->>p3: 4. Reports whether a team on any plan other than p…
  p3->>p3: 5. Counts the notes already saved for the team.
  p3->>p4: 6. Sends the note title and whole body to the mode…
  p4->>p5: 7. title, body
  p5->>p3: 8. Passes the title, body, summary, team and autho…
  p3->>p6: 9. Creates the note row through db.note.create wit…
```

### Ask the assistant

A question goes from the ask box to an agent that can search the team's notes, read a web page and send an email, and the answer comes back to the box.

1. **Note, ask and upgrade UI**: The ask box posts the question to /api/assistant and shows the answer under the button. `components/ask-box.tsx:7` Carries: question.
2. **Notes, billing and AI API**: Answers 401 when nobody is signed in. Otherwise it hands the question and the user's team id to the assistant. `app/api/assistant/route.ts:4` Carries: question.
3. **Sign-in and sessions**: Returns the signed-in user's row, which carries their team id, or null when the session has no email. `features/auth/session.ts:6`
4. **Assistant and its tools**: Puts the team id and the question into one prompt and runs the agent. No limit on its turns is set here. `features/assistant/agent.ts:35` Carries: teamId, question.
5. **OpenAI**: The agent runs on gpt-4o-mini with three tools. The model decides which to call, and with what. `features/assistant/agent.ts:28` Carries: teamId, question.
6. **PostgreSQL**: search_notes reads the notes of whichever team id the model passes, where the body holds the word. `features/assistant/agent.ts:11` Carries: teamId, word.
7. **Assistant and its tools**: fetch_page fetches any URL the model gives, and the text of that page goes back to the model. `features/assistant/agent.ts:18` Carries: url.
8. **Resend**: email_teammate posts the address, the subject and the text to Resend. All three come from the model. `features/assistant/mail.ts:3` Carries: to, subject, text.

```mermaid
sequenceDiagram
  participant p0 as Note, ask and upgrade UI
  participant p1 as Notes, billing and AI API
  participant p2 as Sign-in and sessions
  participant p3 as Assistant and its tools
  participant p4 as OpenAI
  participant p5 as PostgreSQL
  participant p6 as Resend
  p0->>p1: 2. question
  p1->>p2: 3. Returns the signed-in user's row, which carries…
  p2->>p3: 4. teamId, question
  p3->>p4: 5. teamId, question
  p4->>p5: 6. teamId, word
  p5->>p3: 7. url
  p3->>p6: 8. to, subject, text
```

### Upgrade a team to Pro

The signed-in user's email and team id move from the upgrade button through the checkout API to Stripe, which returns a checkout URL the browser is sent to.

1. **Note, ask and upgrade UI**: Upgrade to Pro button that calls upgrade(), which sends the browser to the URL returned by the checkout request. `components/upgrade-button.tsx:8`
2. **Notes, billing and AI API**: Answers 401 when nobody is signed in, otherwise creates a Stripe checkout for the user and returns its URL. `app/api/billing/checkout/route.ts:4`
3. **Sign-in and sessions**: Returns the signed-in user's row, which carries their team id, or null when the session has no email. `features/auth/session.ts:6`
4. **PostgreSQL**: Looks up the user record by the session's email address through db.user. `features/auth/session.ts:9`
5. **Billing**: Builds a subscription checkout session for the user's email and team id, with the Pro price and fixed success and cancel URLs. `features/billing/stripe.ts:6`
6. **Stripe**: Creates the Stripe checkout session in subscription mode with the user's email and team id as the customer and reference. `features/billing/stripe.ts:7` Carries: email, teamId.

```mermaid
sequenceDiagram
  participant p0 as Note, ask and upgrade UI
  participant p1 as Notes, billing and AI API
  participant p2 as Sign-in and sessions
  participant p3 as PostgreSQL
  participant p4 as Billing
  participant p5 as Stripe
  p0->>p1: 2. Answers 401 when nobody is signed in, otherwise…
  p1->>p2: 3. Returns the signed-in user's row, which carries…
  p2->>p3: 4. Looks up the user record by the session's email…
  p3->>p4: 5. Builds a subscription checkout session for the…
  p4->>p5: 6. email, teamId
```

## How it could scale

The first limits are on the save path and in the data layer: every save waits for OpenAI, the notes list has no page size, and each query adds its team filter by hand.

### More people using it at once

- **Saving a note waits for OpenAI** (Notes, billing and AI API). Now: POST /api/notes calls the model and only then saves, so a slow model is a slow save and a failed call is a lost note. Next: Save first and write the summary from a background job. `app/api/notes/route.ts:23`

### More data

- **The notes list has no page size** (Notes store). Now: listNotes returns every note of the team, newest first. Next: Add a limit and a cursor, and an index on teamId. `features/notes/store.ts:7`

### More customers or teams

- **Each query adds its own team filter** (Notes store). Now: Listing and counting filter by teamId by hand. Deleting does not filter at all. Next: Put note access behind one function that always takes the team. `features/notes/store.ts:25` `features/notes/store.ts:7`

### More people working on the code

- **Nothing checks a change**. Now: There are no tests and no pipeline. A build by hand is the only check. Next: Add tests for the note routes, starting with delete, and run them on every push. `package.json:4`

### Cost as it grows

- **The assistant run sets no limit of its own** (Assistant and its tools). Now: The agent is started with no turn limit passed in, on a prompt that holds whatever the user typed. Whatever the kit does by default is the only cap. Next: Set a turn limit on the run, and a limit on how often one team can ask. `features/assistant/agent.ts:36`


---
Written by R3po 0.3 from the code at `216ad09` on 2026-12-29. Source of truth: `.r3po/passport.json`. 3D map: `.r3po/map.html`.
