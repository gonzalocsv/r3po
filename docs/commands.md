# Commands

Run them from the root of the repo you are mapping, not from this one. `r3po` below is however you invoke the script:

```sh
r3po() { node /path/to/r3po/skill/r3po/scripts/r3po.mjs "$@"; }
# or, after npm link in the clone, r3po is already on your PATH
```

`--root <dir>` maps some other directory. The default is the current one. Output goes to `.r3po/` unless you pass `--out`.

```
draft [--no-people]   Scan, and write .r3po/passport.json with TODOs. --no-people leaves names from the commit history out
status [--all]        What is left to fill in
brief                 The repo: node ids, and the routes it found
brief <node-id>       One part: files to open, routes, buttons, tables, shapes, links
brief policy <id>     Keyword hits for one check. Hits are leads, not proof
brief flows           Paths the scanner could follow from a button or a way in
brief agents          Agents and model calls: where each is defined, what it is told, its tools
seed <number>         Add one of those paths as a flow, with its code lines filled in
set <path> <value>    Set a field
add <path> <json>     Append to an array
rm <path>             Remove a field or an item. Removing a node removes its links
link <a> <b> [kind] [label] [--data email,name]
access <node> "<METHOD path>"|* <public|signed-in|role|key> [note]
merge <keep> <remove> Two parts that are one thing
apply <patch.json>    Many edits from one file
packets               One work packet per open part, check, flow and agent, in .r3po/packets/
packets --check       Check packets: each statement that cites lines, with those lines
collect [--self]      Apply the replies in .r3po/replies/ and say what is left
questions             List the questions for the owners
answer <n> "<text>" [--by <name>]   Record what an owner said
stale [--done]        What changed in the code since the map was read
validate              Values, paths, line numbers
render [--offline] [--allow-todo]
auto                  draft and render. Overwrites an existing passport
scan                  Only write .r3po/scan.json
init [--agent claude|codex|cursor|antigravity|gemini|grok|all] [--global]
standard              Print the allowed layers, kinds, tags and checks
```

`set` accepts JSON when the value is JSON, and a string otherwise.

```sh
r3po set nodes.exp-app.summary "Signed-in area: posts, billing, account settings."
r3po set nodes.exp-app.tags '["pii"]'
r3po link int-api data-mysql reads "Loads the signed-in user" --data email,name
r3po access int-api "*" signed-in
r3po access int-api "POST /api/webhooks/stripe" key "Verified with the Stripe signature"
```

Addresses look like `nodes.exp-app.summary`, `policies.pii.level`, `nodes.exp-app.actions[Save].does`, `nodes.data-mysql.tables[User].fields[email].personal`, `nodes.int-api.routes[POST /api/posts].note`, `flows.sign-in.steps.0.note`, `agents.triage.acts`. `brief <id>` prints the ids.

## Following a request

`brief <node-id>` prints each way in with the line its handler starts at, the shape it takes, the checks seen in the handler and what it calls:

```
"POST /api/notes" [unknown]  app/api/notes/route.ts:9  takes noteCreateSchema  checks seen: session@10 input@13  calls getCurrentUser(), saveNote(), PostgreSQL
```

`brief policy auth` prints that as a table for every way in, one column per check, and then the ways in that lack a check most of their peers have. Sign-in routes, callbacks, health checks and webhooks are not counted as peers. `brief policy authz` and `brief policy tenancy` do the same for the role check and the tenant key. A number is the line to open. A dash means the check was not seen in the handler's own lines. It can still be in middleware.

`brief flows` numbers the paths the scanner could follow: a form, the route it posts to, the functions that handler calls, the database or outside service at the end. `seed 2` adds path 2 as a flow. Its parts, code lines and field names are filled in. Its name, summary and the sentence for each step say TODO until you write them:

```sh
r3po brief flows
r3po seed 2
r3po set flows.save-note.name "Save a note"
r3po set flows.save-note.steps.0.note "The form collects a title, a body and the author's email."
r3po rm flows.save-note.steps.3
```

## Packets, and the second check

`packets` splits the open work into files a helper can do alone. Each one holds its rules, the leads, the lines of code when the work is about lines, what to write, and the reply to fill in.

```sh
r3po packets            # .r3po/packets/part-int-api.md, policy-auth.md, flow-save-note.md, agent-triage.md ...
r3po collect            # reads .r3po/replies/*.json
```

A reply may set only the fields of its own packet. `collect` ignores the rest and says so. A field that still says TODO is not applied, and a packet with no reply is listed as not done. Run `packets` again and it writes only what is still open. It stops when a reply has not been read yet, so new packets never replace work that was not collected.

`packets --check` is the second check. Each statement that cites lines is printed with those lines and nothing else, a few to a packet, for a reader that did not write it. The reply is a verdict per statement: `supported`, `unclear` or `unsupported`, with one sentence for the last two.

```sh
r3po packets --check
r3po collect            # collect --self when the writer answered them itself
```

A verdict belongs to the words and the lines under them. Change either and it is dropped, so the next `packets --check` sends only what changed. `validate` warns about every statement that came back unsupported until it is fixed.

## Questions, and when the code changes

```sh
r3po questions
r3po answer 2 "On purpose. The webhook has no session." --by "Maya Okafor"
```

`draft` writes a question for each way in that lacks a check most of its peers have. The agent adds its own with `add questions '{"ask": "...", "about": "<node-id>"}'`. Only `answer` fills one in, and it keeps who said it and when.

```sh
r3po stale              # exit code 1 when the code has moved on
r3po stale --done       # the map has been brought up to date
```

`stale` compares the working tree with the commit the map was read from. It lists the parts with changed files, the statements that cite a changed file, and new code files that are in no part. `render` writes the same note onto the first page of the map.

## Patches

A patch is one JSON file, applied in this order: merge, rm, seed, set, add, link, access. A real one, the Taxonomy map, is [`example-patch.json`](../skill/r3po/references/example-patch.json). The smallest useful shape:

```json
{
  "merge": [["exp-app", "exp-styles"]],
  "rm": ["nodes.ext-smtp-email"],
  "set": {
    "repo.oneLiner": "Internal tool that drafts replies for the CX team to approve.",
    "nodes.int-api.summary": "Route handlers. Each one checks the session itself."
  },
  "link": [
    { "from": "int-api", "to": "data-postgres", "kind": "reads", "label": "Loads the user", "data": ["email"] }
  ],
  "access": [["int-api", "*", "signed-in"]]
}
```

```sh
r3po apply .r3po/patch.json
r3po validate
r3po render
```

`validate` exits with an error while TODOs remain, unless you pass `--allow-todo`. `render` refuses to draw a map that still has TODOs or errors, same flag. `auto` is `draft --force` plus `render --allow-todo`, and it will tell you the result is unreviewed.

`render --offline` inlines three.js and leaves out the web fonts, so the file opens with no network and asks it for nothing.

Policy ids for `brief policy`: `pii`, `sensitive`, `auth`, `authz`, `tenancy`, `secrets`, `crypto`, `ai`, `logging`, `tests`, `delivery`, `deps`, `docs`.

Link kinds are whatever `standard` prints. If you pass one that is not in the list, the command names the ones that are.
