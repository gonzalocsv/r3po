# The benchmark

A small made-up app, Fieldnotes, with ten facts planted in it. A map of that app is scored on three questions.

1. Did the map find what was planted?
2. Do the lines a statement cites support it?
3. Do two runs agree with each other?

The app is 21 files and 267 lines: shared notes for a team, a summary of each note written by a model, an assistant with three tools, and a paid plan through Stripe. Its whole source is in [`fieldnotes.txt`](fieldnotes.txt). `setup` writes it out as a git repo with three authors, so "who to ask" has an answer.

## Run it

```sh
npm run bench
```

That needs no model. It writes the app to a temp folder, drafts a passport, and counts how many of the planted facts the scanner alone points a reader at. It exits with 1 when a lead is lost, so it can run after any change to the scanner.

To score a full map:

```sh
node bench/bench.mjs setup /tmp/fieldnotes-a
```

Map that folder with the skill. Then:

```sh
node bench/bench.mjs score /tmp/fieldnotes-a
```

With two folders, `score` also says how far the two runs agree:

```sh
node bench/bench.mjs score /tmp/fieldnotes-a /tmp/fieldnotes-b
```

## What is planted

| Fact | Who can find it |
|---|---|
| `DELETE /api/notes/[id]` can be called by anyone: its handler has no sign-in check | The scanner gives a lead |
| `POST /api/notes` needs a signed-in user | The scanner gives a lead |
| The Stripe webhook is checked by its signature | The scanner gives a lead |
| Notes belong to a team: the app is multi-tenant | The scanner gives a lead |
| The whole note body is sent to an outside model | The scanner gives a lead |
| The assistant reads text it does not control, sees private notes and can send email | The scanner gives a lead |
| There are no tests | The scanner gives a lead |
| Deleting a note is not scoped to the caller's team | Only a reader |
| The `search_notes` tool takes the team id from the model, not from the session | Only a reader |
| `shareWithEmail` is accepted by the form and the API, and then never used | Only a reader |

How each one is recognised in a passport is the `FACTS` list in [`bench.mjs`](bench.mjs).

Agreement compares what two maps decide, not how they word it: the level of each check, who can call each way in, the three answers about each agent, the tags on each part, the lines the tours stop at, and which planted facts were found.

## What it showed

Measured on 2026-12-29 with standard 0.3. Every run was one agent on the `haiku` model of Claude Code, following `SKILL.md` alone, with nobody to ask.

The scanner alone gives a lead for 7 of the 7 facts it can point at.

Round 1 was run first. The skill was then changed where those two runs had trouble, and round 2 was run with the changed skill.

| | Round 1 | Round 2 |
|---|---|---|
| Planted facts found, of 10 | 10 and 9 | 10 and 10 |
| Statements the writer found in their cited lines | 54 of 57, 55 of 55 | 59 of 59, 56 of 58 |
| Agreement: level of each check | 12 of 13 | 12 of 13 |
| Agreement: who can call each way in | 10 of 10 | 10 of 10 |
| Agreement: answers about each agent | 5 of 6 | 6 of 6 |
| Agreement: tags on each part | 127 of 136 | 132 of 136 |
| Agreement: lines the tours stop at | 17 of 24 | 17 of 28 |
| Agreement: planted facts | 9 of 10 | 10 of 10 |
| Agreement: all of the above | 180 of 199, 90% | 187 of 203, 92% |

A run took six to seven minutes and 210,000 to 235,000 tokens.

In these runs the writer checked its own statements, because a lone agent has no second reader. The maps say so. On its first pass one writer marked 24 of its own 60 statements unclear. The other marked one of its 59 unsupported and about 14 unclear. Most were tour steps that cited lines which did not show what the step said. They were corrected before the numbers above.

One more map was made with helpers: a lead handed out 27 packets, and the second check went to readers that had not written the statements. Those readers found 53 of 56 statements in their lines and marked 3 unclear, none unsupported. After the three were corrected, 56 of 56. That map found 10 of the 10 facts. Its lead was a larger model, so it is not a small-model result.

## What the runs changed

Each of these came from a run's own account of where it had to guess.

- A command kept in a shell variable does not run in zsh. The skill now says to type it out.
- A plain call that asks a model for a summary was marked as able to "send things out". The third question now says that sending text to the model itself does not count.
- An open route was left as "unknown" because the helper was told to open three files at most. A part packet now prints each handler's lines, with a short table for who may call it.
- Parts kept file names such as `store.ts` as their names. The packet now asks for a name.
- A statement that something is not there had no line to cite. The policy guide now says where such a statement points.
- A lone agent checking its own work was described as a second reader. `collect --self` records who checked, and the map says it.
- New packets could replace replies that had not been read. `packets` now stops and says to run `collect` first.
- The draft called a repo with no deploy config "worth a look" while the policy guide said "not known". The draft now says not known.

## A real app

The benchmark app is small and made up, and the skill was tuned on it. On 2026-12-29 the skill was pointed at a real one: [shadcn-ui/taxonomy](https://github.com/shadcn-ui/taxonomy) at `298a885`, 188 files and 7,304 lines of code. The map is in [`examples/taxonomy`](../examples/taxonomy). A lead on a larger model handed 30 packets to six helpers on `haiku`, and other `haiku` readers did the second check, so this is not a small-model result.

Nothing is planted in a real app, so there is no score. What the run gave is a list of things the made-up app had not shown. Each one is now changed.

- Two handlers call a function of their own file that reads the session, and the scanner showed the session as not seen in either. It now also reads the functions of the same file that a handler calls.
- Two handlers check their address against one shape and their body against another, and the scanner named the first as the shape they take. It now prefers the shape the body is checked against.
- Five handlers hand the sign-in settings to another function, and the scanner showed each one as reaching the mail service that is set up in the same file as those settings. Four of them only read the session. A name that is only handed on is no longer followed. That loses the fifth, the sign-in endpoint, which does lead to that mail. Its tour was written by hand.
- Five parts kept folder names such as "Ui", because the packet had filled the name in. A part of the code is now always asked for a name.
- Seven statements came back longer than the 140 characters allowed. The packet now also gives the limit in words.
- A second reader took "check 8 statements" in a packet's title for the packet's number. The title now starts with the packet's own name.
- The overview said 17 files were in no part of the map "because a part was removed after the scan". Fifteen were written content that the draft had never placed. The sentence now gives both reasons.
- One helper called the authorization check fine, while another marked two routes of the same file as open to anyone. The lead read the lines and took the second reading: the function those two handlers call reads the session and has no branch for there being none. That was read, not run. The policy guide now says that a line which reads the session is a check only when something turns the caller away.

On its first pass the second check found 60 of 63 statements in their cited lines and marked 3 not supported. All three were the lead's own sentences. After two rounds of corrections, 63 of 63.

After these changes the benchmark was run once more, the same way as the rounds above: one agent on `haiku`, following `SKILL.md` alone. It found 10 of the 10 planted facts. On its first pass the writer marked 9 of its 57 statements unclear. After it corrected them it found 57 of 57 in their cited lines. The run took five minutes and 198,000 tokens. It is one run, so it says nothing about agreement.

## What it does not show

- One small app. Nothing here says how a map of a large repo comes out.
- Two runs a round. The differences between rounds are small enough to be chance.
- The skill was tuned on this same app, so round 2 is not a clean test of it. A repo it has not seen is the real test. The run on a real app above is not that test either: it has no score, and Taxonomy was R3po's first example.
- A fact counts as found by a simple rule on the passport. A map can state a fact in words the rule does not catch, or satisfy the rule with a weak sentence.
