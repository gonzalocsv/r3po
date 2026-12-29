# Starting a map

Clone this repo anywhere. You do not install it into the project you are mapping. You run the script from that project, so the scan sees the right tree.

You need Node 18 or newer.

```sh
git clone https://github.com/gonzalocsv/r3po.git
cd ~/src/the-app
node ~/src/r3po/skill/r3po/scripts/r3po.mjs init --agent all
```

`init` copies `skill/r3po` into the repo you are standing in.

- Claude Code looks in `.claude/skills/r3po/`.
- Codex, Cursor, Antigravity, Gemini and Grok look in `.agents/skills/r3po/`.
- `--agent all` writes both. `--agent cursor` writes only the one you named.
- `--global` writes under your home directory instead. Use that if you map a lot of repos and do not want the skill committed in each of them.

If `r3po` on your PATH would be less annoying than the long `node` line: from the clone, `npm link`. That only exposes the bin in `package.json`. There are still no package dependencies.

Then, in the agent, in the repo you want mapped:

> Use the r3po skill to map this repo.

The playbook it follows is [`SKILL.md`](../skill/r3po/SKILL.md). You do not have to walk the steps yourself. This is what it is supposed to do, in order.

1. Scan, and draft a passport. Anything that can be computed is filled in. The rest says TODO.
2. Read the README and a few entry files, then fix the shape. Folders are a first guess. Two folders that are one thing get merged. A 30-line file that is not load-bearing gets dropped. The aim is a few dozen parts a teammate would recognise, not one node per file.
3. Describe each part, and correct the buttons, routes, tables and shapes the scanner guessed. Personal-data guesses are marked. Confirm them or take the mark off.
4. Add the links the scanner cannot see. A URL assembled in code, a call that goes through a wrapper, a guard that sits in front of the API.
5. Answer the thirteen checks from [`policies.md`](../skill/r3po/references/policies.md). If the code does not say, the answer is `unknown`. Say what a person would have to look at. For sign-in, roles and tenancy it starts from a table of every way in and the checks the scanner saw in each handler, and opens the ones that stand out.
6. Describe every agent and model call the scanner found, and answer three questions about each: does it read text it does not control, can it see private data, can it send things out or change things.
7. Add one to four tours. A tour is one thing a person does, walked through the code in order. Signing in. The main action. Anything that takes money, or sends personal data out. The scanner offers the paths it could follow, from a form to a route to what the handler calls. The agent picks from those, reads the lines, and writes a sentence and the fields carried for each step.
8. Write what would have to change for it to grow, then the overview a newcomer actually needs, and the questions only an owner can answer. The highlights come last, once the rest is known.
9. Validate. Then have every statement that cites lines compared with those lines, by a reader that did not write it. Then render.

An agent that can start helpers hands steps 3 to 7 out as packets, a few to each helper, on the cheapest model it has. The lead keeps the shape, the overview and the corrections.

Edits go through the CLI. If you watch it open `passport.json` in an editor, stop it. The validator will also refuse a citation whose path or line number is not real.

`validate` should end with `Passport is valid.` Then `render` writes `.r3po/map.html`, `.r3po/R3PO.md` and `.r3po/docs/`. Open the HTML file in a browser.

The report at the end should say what the repo is, which checks came back as a problem or worth a look, which ones are still unknown, which agents can read outside text, see private data and act, which questions are open for you, what the second check found, what docs already existed, and the first limit it found. It should not tell you the repo is secure.

If you can answer one of the open questions, say so. The agent records your words with `answer`, and the map shows them with your name.

## Without an agent

```sh
node ~/src/r3po/skill/r3po/scripts/r3po.mjs auto
```

You get the draft map. Click around it. The sentences that still say TODO are the ones that needed a person. `auto` passes `--force` and will overwrite an existing passport, so do not run it on a map you have already finished.

## When the code changes

Do not redraft. `draft --force` throws away every description you wrote. Run `stale`. It names the parts with changed files, the statements that cite a changed file, and new files that are in no part. Update those, then `validate`, the second check, `stale --done` and `render`.

A map rendered while the code has moved on says so on its first page, with the number of files that differ.

Redraft only when you want to start over.

## Where the files live

`.r3po/` is the output. The passport is the source. The HTML and the Markdown are generated, and regenerating them is safe. Commit the folder if you want the map in the repo. This project's own [`.gitignore`](../.gitignore) ignores `.r3po/`, so a map of R3po itself stays local.

Send someone `.r3po/map.html` and [reading the map](reading-the-map.md). They do not need this repo to read it. They need a network connection unless you rendered with `--offline`.
