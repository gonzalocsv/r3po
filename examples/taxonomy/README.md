# Taxonomy, mapped

A finished R3po of [shadcn-ui/taxonomy](https://github.com/shadcn-ui/taxonomy), an example Next.js 13 app: marketing site, docs, a post editor, GitHub and email sign-in, Stripe. Unlike the benchmark's app, it is real: nothing in it was planted for R3po to find. The scanner found 188 files at commit `298a885` and read 155 of them line by line. 135 of those are code: 7,304 lines. The app itself is not in this folder. This is only the map.

Open [`map.html`](map.html) in a browser. It is one file and it opens from disk: nothing has to be served. It was rendered with `--offline`, so three.js is inside it and it asks the network for nothing. That is why it weighs about 1 MB.

| File | |
|---|---|
| [`passport.json`](passport.json) | What the agents filled in. Source of the rest |
| [`R3PO.md`](R3PO.md) | The overview, rendered from the passport |
| [`docs/`](docs/) | Architecture, API, data, setup. Also rendered |
| [`map.html`](map.html) | The same content, as the 3D model |

What to look at:

- **Tours** follow four things a person does, with the lines of code at each step: write a post, upgrade to Pro, sign in with an email link, change your name.
- **Checks** has one problem. Deleting or changing a post relies on an ownership check that has no branch for a caller who is not signed in. The map says how it knows: from the lines it cites and from Prisma's documentation. It was read, not run.
- **Flags** start with the bad news: that problem, and that upstream is archived. That is the point of keeping this example. The picture includes the bad news, it does not sand it off.
- **Questions** holds five things the code could not say. Nobody has answered them.
- Under a check, a flag or a tour step, one line says what a second reader found in the lines it cites.

There is no Agents view, because this app calls no model. There is no "who to ask" either: the draft was made with `--no-people`, so the names in a public project's commit history are not copied here. [`../fieldnotes`](../fieldnotes) shows both.

## How it was made

A lead on a larger model drafted the passport, merged two parts, removed two and added one. Six helpers on a small model then wrote the 19 parts, 8 checks and 3 tours, one packet each. The lead corrected them, wrote the overview, the links the scanner could not see, the flags, the scaling points and the questions, and added the sign-in tour by hand.

Five parts were written a second time. Their first replies had kept folder names such as "Ui", because the packet had filled the name in. The packet now asks for it.

The helper that wrote the REST API part marked the two post routes as open to anyone. The helper that answered the authorization check had called it fine. The lead read the lines, checked Prisma's documentation and corrected the check. The first map of this same commit, made with the first version of the standard, had called it fine too.

Small-model readers who had written none of it did the second check. They found 60 of 63 statements in their cited lines and marked 3 not supported, all three the lead's own: a count of 15 that should have been 14, "any error" that should have been "an unexpected error", and a loose wording of when a user counts as Pro. Two of the corrections were then marked unclear, because they spoke of every handler and cited one. After those cited each handler, 63 of 63.

What this run changed in R3po itself is in the [benchmark notes](../../bench/README.md#a-real-app).

## Make it again

The edits that turned the draft into this passport are one patch, [`example-patch.json`](../../skill/r3po/references/example-patch.json). A fresh draft and that patch give this passport, less the second check, which `collect` records.

```sh
git clone https://github.com/shadcn-ui/taxonomy
cd taxonomy
node /path/to/r3po/skill/r3po/scripts/r3po.mjs draft --no-people
node /path/to/r3po/skill/r3po/scripts/r3po.mjs apply /path/to/r3po/skill/r3po/references/example-patch.json
node /path/to/r3po/skill/r3po/scripts/r3po.mjs render --offline
```

Taxonomy is MIT, by shadcn. The lines of its code that the map shows are quoted under that licence.
