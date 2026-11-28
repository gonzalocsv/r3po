# Layers and kinds

Every R3po map has the same six layers in the same order. A repo that has nothing on a layer still shows the layer, empty. That emptiness is information: a map with an empty Data layer tells you the repo keeps no state.

## The six layers

| # | id | Name | Holds | Typical folders |
|---|---|---|---|---|
| 1 | `experience` | Experience | What people see and touch | `components/`, `pages/`, `app/**/page.tsx`, `views/`, `templates/`, `styles/`, `hooks/`, `screens/` |
| 2 | `interface` | Interface | Where requests enter the system | `api/`, `routes/`, `controllers/`, `handlers/`, `webhooks/`, `actions/`, `cli/`, `middleware.*` |
| 3 | `logic` | Logic | What the product actually does | `lib/`, `services/`, `domain/`, `core/`, `jobs/`, `workers/`, `agents/`, `utils/` |
| 4 | `data` | Data | Where state lives | `prisma/`, `migrations/`, `models/`, `db/`, `schema.*`, `*.sql`, plus the databases themselves |
| 5 | `external` | External | Third-party services the code calls | No folder. Stripe, OpenAI, Postmark, Auth0, S3, Slack |
| 6 | `foundation` | Foundation | What keeps it running | `.github/`, `tests/`, `scripts/`, `infra/`, `Dockerfile`, config files |

## Choosing a layer: first match wins

Ask these questions in order. Stop at the first yes.

1. Is it a service this repo does not contain and reaches over the network? → `external`
2. Is it a database, cache, queue, bucket or file store, or the definition of its schema? → `data`
3. Is it tests, CI, deployment, build tooling or configuration? → `foundation`
4. Does a request from outside the process arrive here first? (HTTP route, webhook, server action, CLI command, queue consumer entry, cron entry, middleware) → `interface`
5. Does it render something a person sees, or hold client-side state for something they see? → `experience`
6. Everything else → `logic`

## Kinds

The kind decides the node's shape on the map. Pick the one that best describes most of the code in the node.

| kind | Layer | Use for | Shape |
|---|---|---|---|
| `ui` | experience | Pages, screens, components, styles | Wide flat block |
| `entry` | interface | Routes, handlers, webhooks, middleware, CLI commands | Hexagonal column |
| `service` | logic | Business logic, shared libraries, helpers | Square block |
| `job` | logic | Background jobs, workers, schedulers | Diamond column |
| `ai` | logic | Code whose main purpose is to call or orchestrate an AI model: agents, prompt builders, RAG pipelines | Floating faceted sphere |
| `schema` | data | ORM models, migrations, SQL files | Stacked plates |
| `datastore` | data | The database, cache, queue or bucket itself | Cylinder |
| `external` | external | Any third-party service | Floating octahedron |
| `config` | foundation | Configuration and environment setup | Pyramid |
| `tooling` | foundation | CI, deploy, scripts, build | Truncated pyramid |
| `test` | foundation | Tests of any kind | Floating dodecahedron |

Two rules the validator enforces:

- `datastore` nodes are always on the `data` layer.
- `external` kind and `external` layer always go together.

## Edge cases

**Next.js App Router.** `app/**/page.tsx` and `layout.tsx` are `experience`. `app/api/**/route.ts` is `interface`. A file that starts with `"use server"` is `interface` (server actions are entry points). A server component that queries the database directly is still `experience`: add a `reads` link from it to the datastore and mention it in the summary, because it means there is no API between the screen and the data.

**Remix, SvelteKit, Nuxt.** Route files that export both a loader and a component go in `experience`. Standalone API or server-only route files go in `interface`.

**Django, Rails, Laravel.** `views.py` and controllers are `interface`. Templates are `experience`. `models.py` and ActiveRecord models are `data` with kind `schema`. Serializers and forms are `logic`.

**FastAPI, Flask, Express.** Files that declare routes are `interface`. If one file declares routes and contains all the logic, it is one `interface` node. Say so in the summary and do not invent a `logic` node that does not exist.

**A single-file app** (a Streamlit script, a one-file bot). Use one node on the layer where a request enters, plus the datastore and external nodes it touches. Three or four nodes is a correct map for a small repo. The validator requires at least three.

**Monorepos.** Make one node per app or package per layer, not one node per folder. `apps/web` usually becomes one `experience` node and one `interface` node. Put the package name in the node name: "Web: dashboard", "Worker: billing jobs".

**Libraries and SDKs with no UI.** Experience is empty. The public API surface is `interface`. Internals are `logic`.

**Notebooks and data pipelines.** Notebooks are `experience` when people read their output, `logic` when they only run. Pipeline step definitions are `logic` with kind `job`. Input and output datasets are `data` with kind `datastore`.

**Agent and prompt code.** A folder of prompts, tools and agent loops is `logic` with kind `ai`. The model provider (OpenAI, Anthropic, Gemini) is a separate `external` node tagged `ai`. Always draw the link between them and list the data it carries.

**Auth.** Auth is not a layer. The sign-in screens are `experience`, the auth endpoint and middleware are `interface`, the auth configuration is `logic`, the identity provider is `external`. Tag each of them `auth`.

**Infrastructure as code.** Terraform, Pulumi, Helm and Dockerfiles are `foundation` with kind `tooling`. The cloud resources they create that the code talks to at runtime (a queue, a bucket) are `data` or `external` nodes of their own.

**Generated code, vendored code, fixtures.** Leave them out. Remove the node if the draft made one.

## Kinds of repo

The six layers hold for any repo. What changes is which layers are empty and what counts as a way in.

| Repo | Experience | Interface | Usually empty |
|---|---|---|---|
| Web app | Pages and components | Routes, server actions, middleware | |
| API or backend service | | Routes, handlers, consumers | Experience |
| CLI tool | Terminal output and prompts, if substantial | Commands (`CMD` routes) | Often Data |
| Library or SDK | | The public functions and classes | Experience, often Data and External |
| Mobile or desktop app | Screens and views | Deep links, push handlers, IPC | |
| Data pipeline | Reports and notebooks people read | Schedules and triggers | |
| Bot or agent | Messages it sends | Events it listens for | |
| Infrastructure repo | | | Everything except Foundation and External |
| Single script | | The script | Most |

When a section of the passport has nothing to hold, leave it empty. A CLI has no buttons. A library has no secrets. Do not invent entries to fill a section.

## How many nodes

| Repo size | Target |
|---|---|
| Under 1,000 lines | 3 to 8 nodes |
| 1,000 to 20,000 lines | 10 to 25 nodes |
| Over 20,000 lines | 20 to 40 nodes |

Never more than 12 on one layer. When a layer is crowded, merge by feature: "Billing screens", "Admin screens". A map that fits in one view is the goal. Detail belongs in each node's file list, which the viewer shows when the node is opened.
