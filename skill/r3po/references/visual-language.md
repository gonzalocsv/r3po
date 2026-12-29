# Visual language

The map is drawn by a fixed viewer, `assets/viewer.html`. Nothing about how a map looks is decided per repo, so anyone who has read one map can read every other one. This page is the legend for that viewer. Agents do not need it to build a passport. It is here so the meaning of every mark is written down.

## The idea

An architect's model on a drafting table. The interface around it is ink on paper and stays quiet. Colour belongs to the model. Nothing glows, nothing moves unless you asked a question that movement answers.

## The screen

| Area | What it is for |
|---|---|
| Rail, left | The repo's name, a strip showing the result of every check, search, and the list of things you can read. It can be hidden |
| Model, centre | The 3D model. It fills all the space the panel does not |
| Panel, right | One sheet that shows what you chose. It can be widened or closed |

There is one panel. Opening a part replaces what the panel shows and adds a way back.

### Sections in the rail

| Group | Section | Answers |
|---|---|---|
| Understand | Overview | What is this and who uses it |
| | Parts | What is it made of |
| | Tours | What happens when a person does one thing: the parts it touches, the lines of code at each step, and what is carried there |
| | Documentation | What docs the repo has, and the full set R3po wrote from the code |
| | Start here | A first hour, in order: run it, follow one request, read a few files, know who to ask |
| | Questions | What the code could not say, and what the owners answered. Shown only when there is a question |
| Trace | Buttons and forms | What does each control set off |
| | APIs | What are the ways in, who may call them, which buttons do, what each one takes, checks and reaches |
| | Agents | Where a model is told what to do, what it is handed, and three questions about each. Shown only when the repo has an agent, a tool or a file kept for agents |
| | Data | What is stored, what shapes travel, which fields are personal, and every place one field shows up |
| | Secrets and settings | Which keys exist and which parts read them |
| Review | Checks | The thirteen policy questions |
| | Scaling | What the code does today and what would have to change to grow |
| | Flags | Specific things worth knowing |
| | Ask a question | Copies a prompt about the whole repo, or one part, for you to paste into an agent |

## The stack

Six translucent floors, top to bottom, always in this order:

| Position | Layer | Colour |
|---|---|---|
| Top | Experience | Orange |
| | Interface | Ochre |
| | Logic | Teal |
| | Data | Blue |
| | External | Violet |
| Bottom | Foundation | Slate |

Reading downward follows a request: a person touches a screen, the request enters, logic runs, state changes, outside services are called, and everything rests on tooling. An empty floor means the repo has nothing on that layer.

## Shapes

One shape per kind. Shape never changes.

| Shape | Kind | Called in the viewer |
|---|---|---|
| Wide flat block | `ui` | Screens |
| Hexagonal column | `entry` | Way in |
| Square block | `service` | Logic |
| Diamond column | `job` | Background job |
| Floating faceted sphere | `ai` | AI |
| Stacked plates | `schema` | Data model |
| Cylinder | `datastore` | Database |
| Floating octahedron | `external` | Outside service |
| Pyramid | `config` | Settings |
| Truncated pyramid | `tooling` | Tooling |
| Floating dodecahedron | `test` | Tests |

Shapes that float are things that are not ordinary code in this repo.

## Size and position

Height grows with the logarithm of the lines of code. Datastores, outside services, settings and tests have a fixed height. Position on a floor has no meaning beyond tidiness: linked parts are placed roughly above each other.

## Lines

A thin ink line runs from a part to what it depends on, with an arrowhead at the target. Lines are faint at rest. They turn solid, with a dot travelling in the direction of the call, when they belong to the thing you selected.

## Colour by

The bar under the model recolours it to answer one question. Parts that are not part of the answer turn pale grey, like unpainted blocks.

| Choice | Colour means |
|---|---|
| Layer | The layer |
| Personal data | Magenta: personal data. Red: sensitive data. Amber: other data. Lines that carry personal data turn magenta |
| Tenancy | Green: scoped by tenant. Red: holds data and is not scoped, in a multi-tenant repo. Blue: not scoped, in a repo that is not multi-tenant |
| AI | Cyan: calls or is an AI model |
| Flags | Red, amber or blue for the most severe flag on the part |

## Selecting

Selecting a part draws an ink ring around it, lifts it slightly, turns its label black, pales everything it is not connected to, and raises one small tower per key file on top of it. Opening a button, an API route, a secret or a check in the panel highlights the parts involved in the same way.

Opening a file, or a check, shows the lines the map is standing on. The text is the file, set as text. The cited line has a thin ink bar. A long file shows those stretches, not every line. A file that can hold a secret is named and not shown. A lockfile is named and not shown.

Opening a way in shows its handler, from the line it starts at. A line where a check was seen has a thin green bar.

A place in the code, such as `lib/notes.ts:12`, is underlined when it is a link. It is a link only when the passport holds the repo's address on GitHub, GitLab or Bitbucket and the commit the map was read at. It opens that line at that commit, in a new tab. Otherwise it is plain text. A place that already does something when clicked, such as a row that opens a part, is never also a link.

## Fields and checks

A field name sits in a small grey chip. Magenta means a personal field. An ink chip with white text means a credential. A table, a shape, a form and a tour step all use the same chips.

A check seen in a handler is an outlined chip with its line number. The checks that were not seen are named in one plain sentence under the chips, with no warning mark: a check that is not in the handler's own lines, nor in a function of its file that it calls, can still sit in middleware or in a wrapper in another file. When none was seen, the heading says so.

## Agents

An agent is drawn as a row with a cyan mark, the colour of the AI lens. Opening it shows where it is defined, the lines that tell the model what to do, the tools it is handed as chips that open the tool, the agents it can start, and whether a limit on its steps was seen. Opening it also turns on the AI lens and highlights its part and the parts its tools live in.

Three questions follow, always the same: does it read text it does not control, can it see private data, can it send things out or change things. Yes is an amber triangle, no a green dot, not known a grey ring. When all three are yes, the row's mark is a red square, so it shows before the row is opened, and one red sentence says what that allows. They are the only red on the sheet.

A tool is a way in that a model calls. It is listed with the other ways in, with "Called by a model" where the others say who may call them, and it shows no checks: there is no caller to check.

## What a second reader said

A statement that cites lines can carry one more line under it, with the same marks as a level: green dot, "A second reader found this in the cited lines"; amber triangle, could not tell; red square, did not find it, with the reader's reason. When the writer of the statement was the only reader there was, the line starts "The writer, checking its own work," and the marks stay the same. A statement nobody checked carries nothing. A grey ring with "A file this cites has changed since the map was read" marks a statement that may be out of date.

## What the map did not see

The overview ends with a closed section of plain sentences: how many files the scanner read and which it did not, where the second check stands, and what a reading of code cannot see. It carries no mark and no colour. When the code has changed since the map was read, a section near the top of the overview says how many files differ and lists the parts they belong to, and the rail's footer says so too.

## Tours

A tour numbers the parts in a flow, moves the camera to keep them in view, and draws a thick ink thread along the steps taken so far. A numbered part always keeps its label: where two labels would overlap, the tour's label moves up or down one line instead of hiding.

The step you are on opens in the panel: its sentence, what it carries as chips, the place in the code, and the lines from there down. Back, Next step and End tour sit above the list and stay pinned to the top of the panel while the steps scroll under them.

On the model, a bead runs the last stretch of the thread, from the step before to the step you are on, and rests there before it runs again. When the step carries something, an ink tag at the middle of that stretch names up to three of the fields and counts the rest. With reduced motion on, the bead is not drawn and the tag stays.

## Moving around

| Input | Does |
|---|---|
| Drag | Turn the model |
| Shift-drag, right-drag or Space-drag | Move across it |
| Scroll or pinch | Zoom toward the cursor |
| Double-click a part | Frame it. Double-click empty space to fit everything |
| Arrow keys or W A S D | Move |
| Q and E | Turn |
| + and − | Zoom |
| F or 0 | Fit everything |
| Esc | Clear the selection |

The Spread slider changes the distance between floors.

## Words for levels

| Passport level | Shown as | Mark |
|---|---|---|
| `ok` | Fine | Green dot |
| `attention` | Worth a look | Amber triangle |
| `risk` | Problem | Red square |
| `unknown` | Not known | Grey ring |
| `na` | Does not apply | Grey dash |

Route access is shown as: Open to anyone, Signed-in users, Specific roles, Secret key or signature, Not checked.

## Changing the visual language

Do not restyle a map for one repo. If the language needs to change, change `assets/viewer.html`, this page and the standard version together, so every map changes at once.
