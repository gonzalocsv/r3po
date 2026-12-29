# The thirteen policies

Every passport answers the same thirteen questions, so any two repos can be compared line by line. Each answer has this shape:

```json
{
  "level": "ok | attention | risk | unknown | na",
  "answer": "One line, 90 characters or fewer. A fact, not a verdict.",
  "detail": "Two or three sentences of context.",
  "evidence": [{ "path": "prisma/schema.prisma", "line": 45, "note": "User model: name, email" }],
  "nodes": ["data-postgres", "int-api"]
}
```

## What the levels mean

| level | Meaning | Use when |
|---|---|---|
| `ok` | Handled, and you saw the code that handles it | You can point at evidence |
| `attention` | Present and worth a human look. Not necessarily wrong | Personal data exists, a control is partial, something is missing that a production system would have |
| `risk` | A concrete problem you can point at | Hardcoded secret, tenant data readable across tenants, personal data sent to a model with no control, unauthenticated write endpoint |
| `unknown` | The code does not tell you | You looked and could not determine it. Say what a human should check in `detail` |
| `na` | The question does not apply | No users so no auth, no AI calls so no AI policy |

Rules that apply to every policy:

- `ok`, `attention` and `risk` need at least one evidence entry. No evidence means `unknown`.
- `answer` states what is true, and names where: "Stores name and email on the User model". It does not judge, and it does not say "personal data is handled" with no place attached.
- The cited line is the line that shows the finding. Line 1 of a long file counts only when that line is the finding.
- When the finding is that something is not there, cite the place where it would be and say what that place does not hold: the `scripts` block for "no test script", the handler for "no sign-in check". When it could be anywhere in the repo, such as no lockfile or no CI folder, give a path with no line. An entry with no line is not sent to the second check.
- `nodes` is optional. When you leave it out, the map highlights nodes by tag. Fill it in when you know exactly which nodes are involved.
- Run `brief policy <id>` first. It lists the scanner's keyword hits for that policy.

---

## pii

**Does it store or process personal data?**

Look at: the data schema (every table and model), request bodies and form fields, what is sent to external services, what is written to logs. `brief <node-id>` lists request bodies and form inputs as shapes, with the personal fields marked.

Personal data means anything that identifies a person: name, email, phone, address, date of birth, government id, IP address, photo, precise location, account identifiers tied to a person.

| What you find | level | answer template |
|---|---|---|
| No users and no personal fields anywhere | `na` | No personal data |
| Personal fields stored or processed | `attention` | Stores [fields] for [whom] |
| Personal data sent to a third party with no need, logged in clear, or exposed by an unauthenticated endpoint | `risk` | [fields] exposed through [where] |
| Schema is not in the repo or cannot be read | `unknown` | Schema not in repo |

Storing personal data is normal. It is `attention`, not `risk`, because a reader needs to know it is there.

Also do: tag every node that stores or handles it `pii`, list the fields in each node's `data`, and put `data` on every link the fields travel along. In a flow, list the personal fields in `carries` on every step they reach. The map's "Follow a field" is drawn from that.

## sensitive

**Does it handle health (PHI), financial, biometric or children's data?**

Look at: schema field names, upload handling, integrations with health, banking or identity-verification providers.

| What you find | level | answer template |
|---|---|---|
| None | `na` | No health, financial or biometric data |
| Card payments fully delegated to a provider (Stripe Checkout, hosted fields) | `na` | Cards handled by [provider], only ids stored |
| Sensitive fields stored or processed | `attention` | Stores [what], for example diagnosis codes |
| Sensitive fields stored unencrypted, logged, or sent to an AI model | `risk` | [what] sent to [where] in clear |

Tag the nodes `sensitive`. If the repo names a regime (HIPAA, PCI DSS, GDPR, SOC 2, COPPA) in docs or code, mention it in `detail`. Never state that the repo complies with one.

## auth

**How do users prove who they are?**

Look at: the auth library and its config, middleware, the login route, how each entry point gets the current user.

`brief policy auth` prints every way in and the line where each check was seen in its handler. Read it like this:

- A number is a line to open. Confirm it is the check before you rely on it: a line that reads the session is a check only when something turns the caller away for having none.
- A dash means the check is not in the handler's own lines, nor in a function of the same file that it calls. Look in middleware, in a wrapper in another file and in the framework's settings before you call the route open.
- The ways in listed under "Stand out from their peers" lack a check that most similar ways in have. Open those first. Sign-in pages, callbacks, health checks and webhooks are left out of that comparison, because they have no session by nature. They are still in the table, and still yours to judge.

| What you find | level | answer template |
|---|---|---|
| No users by design (a CLI, a static site, a library) | `na` | No users, nothing to sign in to |
| A maintained auth library or provider, and entry points check the session | `ok` | [Library]: [methods], [session type] sessions |
| Auth exists but some write or data-returning entry points do not check it | `attention` | [Library], but [n] routes are unguarded |
| Home-made password handling, or an app with user data and no auth at all | `risk` | No authentication on [what] |

Also do: tag sign-in screens, auth endpoints, middleware and auth config `auth`. Tag every entry point that is reachable without a session `public`. Record who may call each route with the `access` command, described in `passport-spec.md`. An unguarded route that writes data or returns someone's data is the evidence for `attention` or `risk` here.

## authz

**How is access to data and actions restricted?**

Authentication says who you are. Authorization says what you may do. Look at: role fields, permission checks, ownership filters in queries (`where: { userId }`), admin routes. `brief policy authz` prints the line where a role check was seen in each handler, and the handlers that lack one while their peers have it.

| What you find | level | answer template |
|---|---|---|
| No users | `na` | No users |
| Every query and mutation is filtered by owner, or roles are checked in one central place | `ok` | [Roles or "No roles"]. [How ownership is checked] |
| Checks exist but are repeated by hand in each handler, or some handlers skip them | `attention` | Ownership checked per handler, [n] handlers skip it |
| A record can be read or changed by id with no ownership check | `risk` | [route] returns any [record] by id |

To test for the `risk` row: find a handler that takes an id from the URL or body, and see whether the query also filters by the current user or tenant.

## tenancy

**Is it meant to serve multiple tenants, and are they isolated?**

A tenant is a customer organisation whose data must be invisible to other customers. Set `model` to one of:

| model | Meaning |
|---|---|
| `multi-tenant` | One deployment serves many organisations. There is an organisation, workspace, team or account table |
| `per-user` | Each user owns their own data. No organisation concept |
| `single-tenant` | One deployment per customer, or an internal tool for one company |
| `none` | No stored user data at all |
| `unknown` | Cannot tell |

Look at: tables named organisation, workspace, team, tenant or account. Tenant key columns (`tenant_id`, `org_id`, `workspace_id`). Row-level security (`create policy`, `enable row level security`). How queries are filtered. `brief policy tenancy` prints the line where a tenant key was seen in each handler. A handler that touches tenant data with no tenant key in its lines is the first place to look.

| What you find | level | answer template |
|---|---|---|
| `single-tenant`, `per-user` or `none` | `ok` or `na` | Not multi-tenant. [How data is scoped] |
| `multi-tenant`, and isolation is enforced in one place (database RLS, a query wrapper, a base repository) | `ok` | Multi-tenant by [key], enforced by [mechanism] |
| `multi-tenant`, and each query adds the tenant filter by hand | `attention` | Multi-tenant by [key], filtered per query |
| `multi-tenant`, and a table with tenant data has no tenant key or a query omits the filter | `risk` | [table] has no tenant key |
| Looks multi-tenant in the UI, but no tenant key in the schema | `risk` | UI has teams, data is not scoped by team |

Also do: tag every node whose data is scoped by tenant `tenant`. The Tenancy lens colours tagged nodes green and untagged data and entry nodes amber or red.

If the product is clearly intended for several customers but built per-user, say so in `detail`. This is the most common gap in fast-built tools.

## secrets

**How are keys and credentials handled?**

Look at: `brief policy secrets`, env files, config files, CI files, client-side code using secret env vars.

| What you find | level | answer template |
|---|---|---|
| No credentials needed | `na` | No secrets |
| Secrets read from environment, env files git-ignored, an example file lists names only | `ok` | [n] env vars, .env is git-ignored |
| Env files not git-ignored, or secret env vars exposed to the browser (`NEXT_PUBLIC_`, `VITE_` prefix on a key) | `attention` | [what] is exposed to the client |
| A real credential in the code or a committed env file | `risk` | Credential committed in [file] |

Never write the secret value anywhere. Evidence is path and line only. The scanner reports matches as `[redacted]`. Open the file to check whether it is a real key or a placeholder such as `sk-xxxx`.

## crypto

**What is hashed or encrypted, and with what?**

Look at: password storage, token generation, webhook signature checks, field encryption, use of `md5` or `sha1`.

| What you find | level | answer template |
|---|---|---|
| Nothing to protect | `na` | Nothing hashed or encrypted |
| Passwords hashed with bcrypt, scrypt or argon2. Tokens signed. Webhooks verified | `ok` | [What] with [algorithm] |
| Third-party tokens or sensitive fields stored in clear text. Webhooks not verified | `attention` | [What] stored in plain text |
| Passwords in clear text or hashed with MD5 or SHA-1. Home-made encryption | `risk` | Passwords hashed with [weak algorithm] |

SHA-256 for checksums, cache keys or content hashes is fine and not a finding. It is only a problem as a password hash.

An email or a name in clear text is personal data, and belongs to `pii`, not here. A provider's customer id is not a token. When sign-in is handed to a provider and no password is stored, say so: that and a verified webhook is `ok`.

## ai

**Does it call AI models, and what data is sent to them?**

Look at: AI SDK imports, prompt construction, what variables are interpolated into prompts, tool definitions, where model output goes.

| What you find | level | answer template |
|---|---|---|
| No model calls | `na` | No AI model calls |
| Calls a model with no user or personal data | `ok` | [Provider] for [purpose], no personal data sent |
| User content or personal data is sent to a model | `attention` | Sends [what] to [provider] for [purpose] |
| Sensitive data sent to a model, model output executed as code or SQL, or user input reaches a prompt with tool access and no checks | `risk` | [what] sent to [provider], or model output run as [what] |

Also do: tag the calling nodes and the provider node `ai`. Put `data` on the link to the provider listing what is sent. Add a flow that shows the path from user input to the model, with `at` on the step that builds the prompt and `carries` naming what goes into it. Describe every entry that `brief agents` lists, and answer its three questions: see `passport-spec.md`, section agents. An agent that reads text it does not control, can see private data and can send things out is `risk` here, and a flag.

In `detail`, name the models and say whether prompts are in the repo and where.

## logging

**What is logged, and could logs contain personal data?**

Look at: log calls near request handling, error tracking setup, analytics events.

| What you find | level | answer template |
|---|---|---|
| A script or library where logs do not matter | `na` | No runtime logging needed |
| Structured logging or error tracking, no personal fields logged | `ok` | [Tool], no personal data in logs |
| No logging or error tracking at all in a deployed service | `attention` | No logging or error tracking |
| Whole request bodies, user objects or tokens are logged | `risk` | Logs include [what] |

## tests

**What is tested, and how?**

The scanner fills this in. Improve `detail` with what is and is not covered.

| What you find | level |
|---|---|
| Tests exist and run in CI | `ok` |
| Tests exist but nothing runs them automatically, or a test tool is installed with no tests | `attention` |
| No tests | `attention` |

No tests is `attention`, never `risk`.

## delivery

**How does code reach production?**

Look at: CI workflow files, deploy config, Dockerfiles, README deploy notes.

| What you find | level | answer template |
|---|---|---|
| Not deployed (library, local tool) | `na` | Not deployed |
| CI runs checks and deploy is automated | `ok` | [CI] to [host] |
| Deploy is manual or by platform git integration, no checks | `attention` | [Host], no CI checks |
| Nothing in the repo says how it is deployed | `unknown` | No deploy config in repo |

## deps

**Are dependencies pinned and maintained?**

The scanner fills this in from lockfiles.

| What you find | level |
|---|---|
| Lockfile committed | `ok` |
| No lockfile, or dependencies with `*` or `latest` | `attention` |
| No dependency manifest | `na` |

If the README says the project is archived or unmaintained, add a flag.

## docs

**Is it documented well enough for a new person to start?**

The scanner lists what it found in `documentation.found` and what it did not in `documentation.missing`, and drafts the answer. Open the README and judge whether it covers three things: what the project is, how to run it, and how it is built.

| What you find | level | answer template |
|---|---|---|
| README covers what it is, how to run it and how it is built, or a docs folder does | `ok` | README and [what else] cover purpose, setup and structure |
| README exists but skips setup or structure. No architecture, API or data docs | `attention` | README covers [what]. Nothing on [what is missing] |
| No README, or a template README that says nothing about this project | `attention` | No README |

Missing documentation is `attention`, never `risk`. In `detail`, say what a newcomer would not find. Do not write the missing documentation yourself: `render` writes `R3PO.md` and `docs/` from the passport, and the viewer shows them next to what the repo already had.

---

## Flags

Policies answer fixed questions. Flags record specific things a new person should know about. Each flag has a `severity`:

| severity | Use for | Examples |
|---|---|---|
| `risk` | Something that can cause harm now | Committed credential. Endpoint that returns any user's data by id. Tenant data without a tenant key |
| `attention` | Something that will bite later | No tests. Tokens stored in clear. Archived upstream. A limit enforced in only one of several write paths |
| `info` | Worth knowing, no action implied | No CI. No account deletion. Two auth endpoints, one disabled |

A flag has a `title` of six words or fewer, a `detail` of one or two sentences, and `evidence`. Attach it to a node with `node` when it belongs to one part, so it shows on the Flags lens.

Write flags as facts. Do not write "critical vulnerability". Do not flag style, naming or framework choice.
