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
| | Tours | What happens when a person does one thing |
| | Documentation | What docs the repo has, and the full set R3po wrote from the code |
| | Start here | How do I run it and what do I read first |
| Trace | Buttons and forms | What does each control set off |
| | APIs | What are the ways in, who may call them, which buttons do |
| | Data | What is stored, which fields are personal, where they travel |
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

## Tours

A tour numbers the parts in a flow, moves the camera to keep them in view, and draws a thick ink thread along the steps taken so far.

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
