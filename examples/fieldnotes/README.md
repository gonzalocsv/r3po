# Fieldnotes, mapped

A finished R3po of Fieldnotes, the made-up notes app that the [benchmark](../../bench/README.md) plants its ten facts in: a team's notes, a summary of each one written by a model, an assistant with three tools, and a paid plan through Stripe. The app itself is not in this folder. Its whole source is [`bench/fieldnotes.txt`](../../bench/fieldnotes.txt), 267 lines of code.

Open [`map.html`](map.html) in a browser. It is one file and it opens from disk: nothing has to be served. It was rendered with `--offline`, so three.js is inside it and it asks the network for nothing. That is why it weighs about 830 KB, where a default render of the same map is 230 KB.

| File | |
|---|---|
| [`passport.json`](passport.json) | What the agents filled in. Source of the rest |
| [`R3PO.md`](R3PO.md) | The overview, rendered from the passport |
| [`docs/`](docs/) | Architecture, API, data, setup. Also rendered |
| [`map.html`](map.html) | The same content, as the 3D model |

Like the [Taxonomy example](../taxonomy), it was made with standard 0.3. That one is a real app. This one is made up, so it can show what Taxonomy does not have: agents, teams, and who to ask. A map of someone else's project should not copy the names in its commit history, and that one does not.

- **Tours** show the lines of code at each step, and the fields carried to it. Start with "Ask the assistant".
- **Agents** lists the assistant, the plain call that writes summaries, and their tools, with three questions asked of each. The assistant answers yes to all three.
- **Questions** holds five things the code could not say. Nobody has answered them.
- **Start here** is a first hour. Who to ask is read from the commit history and the code owners file.
- Under a check, a flag or a tour step, one line says what a second reader found in the lines it cites.

How it was made. Helpers on a small model wrote the parts, the checks, the tours and the agents, one packet each. A lead on a larger model corrected a few of them and wrote the overview, the flags, the scaling points and the questions. Other small-model readers, who had written none of it, did the second check. They found 53 of 56 statements in their cited lines and marked 3 unclear. After those three were corrected, 56 of 56.

To make it again, write the app out and map that folder with the skill:

```sh
node bench/bench.mjs setup /tmp/fieldnotes
```
