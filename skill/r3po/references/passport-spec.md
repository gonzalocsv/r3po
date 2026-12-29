# Passport specification, version 0.2

`.r3po/passport.json` is the single source of truth. The map and `R3PO.md` are rendered from it. Machine-readable schema: `schema/passport.schema.json`. Print the allowed values at any time with `r3po.mjs standard`.

Conventions:

- A string that starts with `TODO` is unfinished. `render` refuses to run while any remain.
- Keys that start with `_` (such as `_hints`) are notes from the scanner for you. They are removed at render time. Do not add your own.
- Paths are relative to the repo root and use forward slashes. A folder path ends with `/`.
- A line number is 1-based and must exist in the file it belongs to.

Version 0.2 only adds fields: a handler's line, what it takes, the checks seen in it and what it reaches, the shapes that travel, and the code and data behind each flow step. Nothing from 0.1 was removed or renamed, so a 0.1 passport is still valid. The CLI reads it as 0.2 and writes it back as 0.2.

## Top level

```json
{
  "r3po": "0.2",
  "repo": {},
  "stack": [],
  "nodes": [],
  "links": [],
  "policies": {},
  "flows": [],
  "scale": {},
  "documentation": {},
  "onboarding": {},
  "flags": []
}
```

## repo

| Field | Type | Rule |
|---|---|---|
| `name` | string | Required |
| `url` | string or null | Filled by the scanner from git |
| `commit` | string or null | Filled by the scanner |
| `generatedAt`, `generatedBy` | string | Filled by the CLI |
| `oneLiner` | string | Required, 140 characters or fewer |
| `purpose` | string | Required, 2 to 4 sentences |
| `audience` | string | Required |
| `status` | enum | `prototype`, `internal`, `production`, `unknown` |
| `highlights` | string[] | 3 to 5 sentences a newcomer most needs. 170 characters or fewer each, at most 6 |
| `stats` | object | Filled by the scanner: `files`, `loc`, `languages[]`, `commits`, `contributors`, `aiCommitShare`, `lastCommit` |

`aiCommitShare` is the share of commits whose message carries an AI co-author trailer. It is null for shallow clones. Do not edit `stats`.

## stack

Filled by the scanner. Each item: `{ "name", "category", "version"?, "evidence": [paths], "role"? }`.

`category` is one of: `language`, `framework`, `ui`, `styling`, `database`, `orm`, `auth`, `payments`, `ai`, `email`, `storage`, `analytics`, `monitoring`, `queue`, `api`, `testing`, `tooling`, `infra`.

You may add an item the scanner missed, remove one that is not really used, and add `role`: one line on what the repo uses it for.

## nodes

A node is one part of the system as a teammate would name it.

| Field | Type | Rule |
|---|---|---|
| `id` | string | Lowercase letters, digits, hyphens. Unique. Do not change ids the draft made |
| `name` | string | Required, 32 characters or fewer |
| `layer` | enum | `experience`, `interface`, `logic`, `data`, `external`, `foundation`. See `layers.md` |
| `kind` | enum | `ui`, `entry`, `service`, `job`, `ai`, `datastore`, `schema`, `external`, `config`, `test`, `tooling`. See `layers.md` |
| `summary` | string | Required, 360 characters or fewer. See `writing-guide.md` |
| `paths` | string[] | Folders or files this node covers. Must exist. May be empty only for `datastore` and `external` |
| `loc`, `fileCount` | number | Filled by the scanner. Drives the node's height |
| `files` | object[] | Filled by the scanner. `{ "path", "loc", "summary"?, "symbols": [{ "name", "kind", "line", "summary"? }] }` |
| `tags` | enum[] | See below |
| `data` | string[] | Short names of the data handled: `"email"`, `"post content"`, `"invoice total"` |
| `does` | string[] | 2 to 5 statements of what the code does. 140 characters or fewer each, at most 6 |
| `routes` | object[] | Filled by the scanner. Ways in. See below |
| `actions` | object[] | Filled by the scanner. Buttons and forms. See below |
| `tables` | object[] | Filled by the scanner. Tables or models. See below |
| `shapes` | object[] | Filled by the scanner. What a request or a form must look like. See below |

You may add `summary` to a file or a symbol when it helps. It is optional.

Each symbol in `files[].symbols` may carry `uses` (how many other files use it) and `usedIn` (up to six `{ "path", "line" }` places). The scanner fills these. They are what the viewer shows under "Used in".

### routes

`{ "method", "path", "file", "line"?, "access", "note"?, "takes"?, "guards"?, "triggers"? }`

`method` is an HTTP verb, or `ANY`, or one of: `PAGE` (a screen with a URL), `ACTION` (a server action), `QUERY` and `MUTATION` (tRPC), `CMD` (a CLI command). `access` is who may call it:

| access | Meaning |
|---|---|
| `public` | Anyone, with no session |
| `signed-in` | Any signed-in user |
| `role` | Only users with a role or permission |
| `key` | A caller holding a secret key or a valid signature, such as a webhook or a cron |
| `unknown` | Not determined |

Set it with `access <node-id> "<METHOD path>" <access> [note]`, or `"*"` for every route on the node.

The scanner reads each handler's own lines and fills the rest:

| Field | Meaning |
|---|---|
| `line` | The line the handler starts at. The map shows the code from here |
| `takes` | The name of the shape the handler checks its input against, such as `"noteCreateSchema"`. See shapes |
| `guards` | The checks seen in the handler, each with the line it was seen at: `{ "session": 14, "input": 17 }` |
| `triggers` | What the handler reaches, in order. Same form as a button's triggers, plus `store` for a datastore |

`guards` uses these keys only:

| guard | The question it answers |
|---|---|
| `session` | Does it find out who is calling? |
| `role` | Does it check what the caller may do? |
| `tenant` | Does it limit the work to the caller's tenant? |
| `input` | Does it check the shape of what it was sent? |
| `limit` | Does it limit how often it can be called? |
| `signature` | Does it verify a signature on the request? |

A guard is a sign on one line, not proof. A missing guard means the sign is not in the handler's own lines: the check can still sit in middleware, in a wrapper in another file or in a framework setting. `access` is your answer after you looked. `guards` is where the scanner looked. Remove a guard that is wrong: `rm "nodes.int-api.routes[POST /api/posts].guards.session"`.

### actions

`{ "label", "kind", "file", "line", "handler"?, "does", "triggers": [], "fields"?, "takes"? }`

`kind` is `button`, `form`, `link` or `command`. `label` is the text on the control. `does` is one sentence on what happens. Each trigger is `{ "type", "target", "node"?, "path"?, "line"? }` where `type` is `api` (target is `"METHOD /path"`), `function`, `navigate`, `auth`, `external` or `store`. `node` is the part that receives it, when the scanner could match one. `path` and `line` say where the function is defined or where the service is used.

For a form, `fields` lists the names of its inputs and `takes` names the shape it is checked against before it is sent.

You may correct `label` and `does`, remove entries that are not real controls, and add ones the scanner missed.

### tables

`{ "name", "file", "line", "fields": [{ "name", "type"?, "personal"?, "secret"? }] }`

`personal: true` marks a field that holds personal data. `secret: true` marks a credential such as a password hash or an access token. Both start as guesses from the field name. Confirm them.

### shapes

`{ "name", "file", "line", "lib"?, "fields": [{ "name", "type"?, "personal"?, "secret"? }] }`

A shape is what a request body, a form or a message must look like: a zod, valibot, yup, joi or typebox object, a pydantic model, a serializer, a typed dict. A table is data at rest. A shape is data on the move. `lib` is the library it is written with. A shape written inline in a handler is named after it: `"create input"` or `"POST /api/notes body"`.

Fields are marked the same way as in tables. A route or a form points at a shape by name in `takes`.

### Tags

Tags draw coloured rings around a node and drive the lenses. Use a tag only when it is true for this node.

| tag | Use when the node |
|---|---|
| `pii` | Stores, reads or transmits personal data |
| `sensitive` | Handles health, financial, biometric or children's data |
| `auth` | Is part of signing in or checking a session |
| `tenant` | Has its data scoped by a tenant key |
| `secrets` | Reads or manages credentials beyond its own env vars, such as a vault client or a key store |
| `ai` | Calls an AI model, or is one |
| `public` | Can be reached without signing in |
| `payments` | Takes part in charging money |

## links

A link says "from depends on to". Direction matters: light on the map travels from `from` to `to`.

| Field | Type | Rule |
|---|---|---|
| `from`, `to` | node id | Both must exist. Not equal |
| `kind` | enum | See below |
| `label` | string | Optional, 30 characters or fewer |
| `data` | string[] | Optional. Personal or sensitive fields that travel along this link |
| `weight` | number | Filled by the scanner: number of imports |

| kind | Meaning |
|---|---|
| `calls` | Invokes code or an API in the target |
| `renders` | A screen uses a component |
| `reads`, `writes`, `reads-writes` | Accesses a datastore or schema |
| `sends` | Sends a message out: email, SMS, notification, event |
| `authenticates` | Guards the target, or delegates identity to it |
| `triggers` | Starts a job or workflow |
| `configures` | Defines the shape or settings of the target |
| `tests` | Exercises the target |

One link per ordered pair of nodes.

## policies

An object with exactly these thirteen keys: `pii`, `sensitive`, `auth`, `authz`, `tenancy`, `secrets`, `crypto`, `ai`, `logging`, `tests`, `delivery`, `deps`, `docs`. Shape, levels and decision tables are in `policies.md`. `tenancy` also has `model`.

## flows

```json
{
  "id": "upgrade",
  "name": "Upgrade to Pro",
  "summary": "How money and subscription state move between the app and Stripe.",
  "steps": [
    { "node": "exp-dashboard", "note": "On the billing page the user clicks Upgrade.", "at": { "path": "components/billing-form.tsx", "line": 31 } },
    { "node": "int-api", "note": "GET /api/users/stripe creates a Stripe Checkout session.", "at": { "path": "app/api/users/stripe/route.ts", "line": 12 }, "carries": ["user id", "email", "price id"] }
  ]
}
```

At least one flow. Two to nine steps each. Every `node` is a node id. Every `note` is one specific sentence.

| Step field | Rule |
|---|---|
| `at` | Optional. `{ "path", "line"? }`: the place in the code where this step happens. The path must exist and the line must be inside the file. The tour shows the code from that line |
| `carries` | Optional. Up to 8 short names, 40 characters or fewer each, of what arrives at this step: `["email", "ticket body"]`. Use the field names the code uses, so the map can follow one field across steps, shapes and tables |

`brief flows` lists the paths the scanner could follow from a button or a way in. `seed <number>` adds one as a flow with `node`, `at` and `carries` filled in and the words left as `TODO`. A flow with no `at` on any step still validates, with a warning.

## scale

`{ "summary", "points": [{ "area", "title", "now", "next", "node"?, "evidence"? }] }`

`area` is one of `traffic`, `data`, `tenancy`, `team`, `cost`, `operations`. At least two points. `title` is 70 characters or fewer. Rules and what to look for are in `scaling.md`.

## documentation

Filled by the scanner. `{ "found": [{ "kind", "path", "note"? }], "missing": [kind] }` where `kind` is one of `readme`, `docs-folder`, `api-spec`, `architecture`, `contributing`, `changelog`, `env-example`, `license`. Do not edit it. Your judgment of the documentation goes in `policies.docs`.

## onboarding

| Field | Type | Rule |
|---|---|---|
| `prerequisites` | string[] | What must be installed or available |
| `run` | `{ "cmd", "note" }[]` | At least one. Commands that work, in order |
| `env` | `{ "name", "purpose", "required", "secret", "usedBy", "usedIn" }[]` | One per environment variable. Names only, never values. `usedBy` (node ids) and `usedIn` (files) are filled by the scanner |
| `firstRead` | `{ "path", "why" }[]` | 3 to 6 files. Paths must exist |
| `gotchas` | string[] | See `writing-guide.md` |
| `glossary` | `{ "term", "meaning" }[]` | Optional |

## flags

`{ "severity": "info | attention | risk", "title", "detail", "node"?, "evidence"?: [{ "path", "line"? }] }`. See `policies.md`.

## Patch files

`apply <file>` runs many edits from one JSON file, in this order: `merge`, `rm`, `seed`, `set`, `add`, `link`, `access`.

```json
{
  "merge": [["keep-id", "remove-id"]],
  "rm": ["nodes.ext-smtp-email"],
  "seed": [1, 3],
  "set": {
    "repo.status": "internal",
    "nodes.int-api.name": "REST API",
    "nodes.int-api.summary": "Route handlers for posts and billing. Each handler checks the session itself.",
    "nodes.int-api.tags": ["auth", "pii"],
    "policies.pii": { "level": "attention", "answer": "Stores name and email", "detail": "...", "evidence": [{ "path": "prisma/schema.prisma", "line": 45 }] },
    "onboarding.env[DATABASE_URL].purpose": "PostgreSQL connection string."
  },
  "add": {
    "nodes": [{ "id": "ext-github", "name": "GitHub OAuth", "layer": "external", "kind": "external", "summary": "...", "paths": [], "files": [], "tags": ["auth"], "data": [] }],
    "flows": [{ "id": "sign-in", "name": "Sign in", "summary": "...", "steps": [] }],
    "flags": [{ "severity": "attention", "title": "No tests", "detail": "..." }],
    "onboarding.gotchas": ["API routes return 403 when there is no session."]
  },
  "link": [
    ["exp-forms", "int-api", "calls", "fetch from the browser"],
    { "from": "int-api", "to": "data-postgres", "kind": "reads-writes", "label": "through lib/db", "data": ["name", "email"] }
  ],
  "access": [
    ["int-api", "*", "signed-in"],
    ["int-api", "POST /api/webhooks/stripe", "key", "Verified with the Stripe signature."]
  ]
}
```

### Addressing fields

- Dots separate keys: `repo.status`, `policies.tenancy.model`.
- Inside `nodes` and `flows`, use the id: `nodes.int-api.summary`, `flows.upgrade.name`.
- Inside `onboarding.env` and `stack`, use the name: `onboarding.env[DATABASE_URL].purpose`.
- Use square brackets when the key contains dots or slashes: `nodes.int-api.files[app/api/posts/route.ts].summary`.
- A number is an array index, counted from 0: `flags.0.severity`, `flows.upgrade.steps.2.note`.
- Inside `actions`, use the label. Inside `tables`, `shapes` and `fields`, use the name: `nodes.exp-forms.actions[New post].does`, `nodes.data-schema.tables[User].fields[nickname].personal`.
- Inside `routes`, use the method and the path: `nodes.int-api.routes[POST /api/posts].note`.

`seed` takes the numbers printed by `brief flows`. It runs before `set`, so one patch can add a seed and write its words: `"flows.save-note.steps.0.note": "..."`. The flow's id is printed by `seed` and is made from the seed's title.

`set` replaces the value. To replace a whole array, set it: `"nodes.int-api.tags": ["auth"]`. To append one item, use `add`.

A complete real patch is in `example-patch.json`.
