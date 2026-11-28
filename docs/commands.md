# Commands

Run them from the root of the repo you are mapping, not from this one. `R3PO` below is however you invoke the script:

```sh
R3PO="node /path/to/r3po/skill/r3po/scripts/r3po.mjs"
# or, after npm link in the clone:
R3PO=r3po
```

`--root <dir>` maps some other directory. The default is the current one. Output goes to `.r3po/` unless you pass `--out`.

```
draft                 Scan, and write .r3po/passport.json with TODOs
status [--all]        What is left to fill in
brief                 The repo: node ids, and the routes it found
brief <node-id>       One part: files to open, routes, buttons, tables, links
brief policy <id>     Keyword hits for one check. Hits are leads, not proof
set <path> <value>    Set a field
add <path> <json>     Append to an array
rm <path>             Remove a field or an item. Removing a node removes its links
link <a> <b> [kind] [label] [--data email,name]
access <node> "<METHOD path>"|* <public|signed-in|role|key> [note]
merge <keep> <remove> Two parts that are one thing
apply <patch.json>    Many edits from one file
validate              Values, paths, line numbers
render [--offline] [--allow-todo]
auto                  draft and render. Overwrites an existing passport
scan                  Only write .r3po/scan.json
init [--agent claude|codex|cursor|antigravity|gemini|grok|all] [--global]
standard              Print the allowed layers, kinds, tags and checks
```

`set` accepts JSON when the value is JSON, and a string otherwise.

```sh
$R3PO set nodes.exp-app.summary "Signed-in area: posts, billing, account settings."
$R3PO set nodes.exp-app.tags '["pii"]'
$R3PO link int-api data-mysql reads "Loads the signed-in user" --data email,name
$R3PO access int-api "*" signed-in
$R3PO access int-api "POST /api/webhooks/stripe" key "Verified with the Stripe signature"
```

Addresses look like `nodes.exp-app.summary`, `policies.pii.level`, `nodes.exp-app.actions[Save].does`, `nodes.data-mysql.tables[User].fields[email].personal`. `brief <id>` prints the ids.

A patch is one JSON file, applied in this order: merge, rm, set, add, link, access. A real one, the Taxonomy map, is [`example-patch.json`](../skill/r3po/references/example-patch.json). The smallest useful shape:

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
$R3PO apply .r3po/patch.json
$R3PO validate
$R3PO render
```

`validate` exits with an error while TODOs remain, unless you pass `--allow-todo`. `render` refuses to draw a map that still has TODOs or errors, same flag. `auto` is `draft --force` plus `render --allow-todo`, and it will tell you the result is unreviewed.

`render --offline` inlines three.js so the file opens with no network.

Policy ids for `brief policy`: `pii`, `sensitive`, `auth`, `authz`, `tenancy`, `secrets`, `crypto`, `ai`, `logging`, `tests`, `delivery`, `deps`, `docs`.

Link kinds are whatever `standard` prints. If you pass one that is not in the list, the command names the ones that are.
