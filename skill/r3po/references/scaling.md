# How it could scale

`scale` answers one question for a reader who is deciding whether to build on this repo: **what would have to change first if it had to serve ten times more people, data, customers or developers?**

It is read from the code. It is not a load test and not a prediction. Every point says what the code does now, what would need to change, and where you saw it.

```json
"scale": {
  "summary": "One or two sentences. Where the first limits are.",
  "points": [
    {
      "area": "data",
      "title": "Post lists are not paginated",
      "now": "GET /api/posts loads every post a user owns in one query.",
      "next": "Add a limit and cursor pagination before users have hundreds of posts.",
      "node": "int-api",
      "evidence": [{ "path": "app/api/posts/route.ts", "line": 23 }]
    }
  ]
}
```

Rules:

- Two to six points. At least two.
- `title` is 70 characters or fewer and states a fact, not advice: "No tests and no CI", not "Add tests".
- `now` describes today. `next` describes the change. One sentence each.
- A point may be good news. "Request handling keeps no state" is worth saying, because it tells the reader what they do not need to worry about.
- Add `node` when the point belongs to one part, and `evidence` whenever a file shows it.
- Do not give numbers you did not measure. No "handles 1,000 users".

## The six areas

Pick the area by what grows. Look for the listed things. Only write a point when you found something.

### `traffic`: more people using it at once

| Look for | Usually means |
|---|---|
| State kept in process memory: in-memory sessions, module-level caches, local files | Cannot run more than one instance |
| Sessions in signed tokens or a shared store | Instances can be added freely |
| Slow work done inside the request: sending email, calling an AI model, generating a file | Needs a queue or background job |
| No caching on pages or queries that rarely change | First easy win |
| A single long-running process (a bot, a websocket server, a cron inside the app) | Needs a plan before a second instance |

### `data`: more data

| Look for | Usually means |
|---|---|
| List queries with no limit: `findMany()`, `.all()`, `SELECT *` with no `LIMIT` | Pagination needed |
| Filters and sorts on columns with no index in the schema | Queries slow down as tables grow |
| Loops that query inside a loop | N+1 queries |
| Files or blobs stored in the database or on local disk | Move to object storage |
| A new database client per request or per function instance | Connection limits under load |
| SQLite or a JSON file as the main store | Single-writer limit |

### `tenancy`: more customers or teams

| Look for | Usually means |
|---|---|
| Data keyed only by user id | Teams need an organisation table and a tenant key |
| A tenant key repeated by hand in every query | One missed filter leaks data. Centralise it |
| Settings, limits or branding hardcoded for one customer | Needs per-tenant configuration |
| One shared API key for an outside service | Per-tenant quotas and billing are not possible |

### `team`: more people working on the code

| Look for | Usually means |
|---|---|
| No tests, or no CI | Every change is checked by hand |
| One very large file or part that everything imports | Merge conflicts and risky changes |
| Rules enforced in one handler rather than in a shared place | The next write path will miss them |
| No types, no lint, no formatter | Review carries the whole load |
| Little or no documentation | Onboarding depends on one person |

### `cost`: cost as it grows

| Look for | Usually means |
|---|---|
| An AI model call on every request, or on page load | Cost grows with traffic. Cache or batch |
| Whole documents or histories sent to a model each time | Trim the context |
| No rate limit on public or expensive routes | One caller can run up the bill |
| Paid outside services called from the browser with a shared key | No control over usage |
| No usage limits per user or plan | Nothing ties cost to revenue |

### `operations`: running it day to day

| Look for | Usually means |
|---|---|
| No logging or error tracking | Failures are invisible |
| No health check, no migrations tooling, manual deploy steps | Releases are risky |
| Secrets in files rather than a secret store | Rotation is manual |
| No backups mentioned, no way to export or delete a user's data | A support and compliance gap |
| A single region, a single database, no retry on outside calls | One failure stops everything |

## The summary

Write it last. Name the easy part and the first limit:

- "It runs as stateless serverless functions, so more traffic is the easy part. The first limits are in the data layer and in how changes are checked before release."
- "Everything runs in one process with an in-memory queue. A second instance is not possible without moving the queue and the sessions out."
