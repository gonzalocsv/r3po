# Reading a map

Three regions.

The left rail has the name of the repo, a strip of the thirteen checks, a search box, and the list of things you can read. Hide it if you want the model bigger.

The centre is the model. Drag to turn it. Shift-drag, right-drag, or hold Space and drag, to slide. Scroll or pinch to zoom. Double-click a part to frame it. Double-click empty space to fit everything. Arrow keys or W A S D move. Q and E turn. F, or 0, fits the whole model. Esc clears the selection. The Spread slider pulls the floors apart when the labels sit on top of each other.

The right side is one sheet. It shows whatever you picked, and it remembers how you got there. Widen it or close it.

## What the map did not see

The overview ends with a closed section of that name: how many files the scanner read line by line and how many it did not, the folders it did not open, where the second check stands, and what no reading of code can show. Read it once. It is the edge of everything else on the page.

If the code has changed since the map was read, the overview says so near the top, with the number of files that differ and the parts they belong to. A statement that cites a changed file carries a grey ring and a note.

## The floors

Top to bottom, always this order, including the floors that are empty:

1. **Experience**, orange. What a person sees and touches.
2. **Interface**, ochre. Where a request arrives. A route, a webhook, a CLI command, middleware.
3. **Logic**, teal. What the product does.
4. **Data**, blue. The schema, and the database itself.
5. **External**, violet. Stripe, GitHub, an email provider. Not code in this repo.
6. **Foundation**, slate. Config, CI, tests, scripts.

Read downward and you are following a request: someone touches a screen, the request enters, logic runs, state changes, an outside service gets a call, and the whole thing sits on tooling. An empty floor is a finding. No Data floor means the repo keeps no state.

How tall a block is follows the log of its lines of code. Databases, outside services, settings and tests are a fixed height. Where a block sits on its floor is about fitting the labels, not about importance. Parts that call each other are pulled roughly into the same column.

## Shapes

The shape is the kind of thing. It does not change when you recolour the model.

A screen is a wide flat block. A way in is a hexagonal column. Ordinary logic is a square block. A background job is a diamond. A part whose job is to call a model is a faceted sphere. A schema is a stack of plates. A database is a cylinder. An outside service is an octahedron, floating. Settings are a pyramid. Tooling is a pyramid with the top cut off. Tests are a dodecahedron, also floating.

Floating means it is not ordinary code in this repo.

The rules for which folder lands on which floor, including the annoying cases (a Next.js server component that queries the database directly, a Django `views.py`, a single file), are in [`layers.md`](../skill/r3po/references/layers.md). The full legend is [`visual-language.md`](../skill/r3po/references/visual-language.md).

## Lines, and the colour bar

A thin line runs from a part to what it depends on, arrow at the target. Lines stay faint until you select something. Then the ones that matter go solid, and a dot travels in the direction of the call.

Select a part and it gets an ink ring, lifts a little, and everything it is not connected to goes pale. One small tower appears on top of it for each key file.

The bar under the model recolours the whole stack to answer one question. Parts that are not part of the answer go grey, like unpainted blocks.

| | |
|---|---|
| Layer | The floor colours above |
| Personal data | Magenta is personal. Red is sensitive. Amber is other data. A line that carries personal data turns magenta |
| Tenancy | Green is scoped to a tenant. Red holds data and is not scoped, in a repo that is supposed to be multi-tenant. Blue is not scoped because the repo is not multi-tenant |
| AI | Cyan calls a model, or is one |
| Flags | The worst flag on that part, red, amber or blue |

## The list on the left

**Understand.** Overview, the parts, tours, the documentation R3po wrote, "Start here", and the questions for the owners.

"Start here" is a first hour, in order: get it running, follow one request, read these files first, know who to ask, know what is not settled. Who to ask is read from the commit history and the code owners file: the people who changed each part most, and when they last did.

"Questions" holds what the code could not say and a person can: why a check is absent, whether a limit is meant. An open one has a grey ring. An answered one shows the answer, who gave it and when. The map never answers one itself.

A tour numbers the parts in a flow, moves the camera to keep them in view, and draws a thicker line along the steps so far. A good tour is one thing a person does, not a diagram of the whole architecture.

The step you are on shows the lines of code where it happens, and what is carried to it: the field names, with the personal ones in magenta. On the model, a bead runs from the step before to this one, and a small tag names what it carries. That is the request, followed by hand through the code. Read a tour before you read a folder.

**Trace.** Buttons and forms, APIs, agents, data, secrets and settings.

Open a button and you get the route it hits, when the scanner could match one, and for a form the fields it sends. Open a route and you get the buttons that hit it, and who is allowed to call it: anyone, signed-in users, a specific role, a key or a signature, or not checked. You also get the handler itself, from the line it starts at, the shape it takes, what it reaches next, and the checks seen in those lines: sign-in, role, tenant, input, rate limit, signature. A check that is not listed was not seen in the handler. It can still be in middleware, so treat the list as where to look, not as a verdict. Open a part and you can see where its functions are used. These are searches. They are not a compiler's call graph, and they miss anything built from a string at runtime.

"Agents" is there when the repo has an agent, a tool or a file kept for agents. Each agent shows the model it runs on, the lines that tell it what to do, the tools it can call, the agents it hands off to, and whether a limit on its steps was seen in that file. Then three answers, each with the line that shows it: does it read text it does not control, can it see private data, can it send things out or change things. Three yes answers on one agent get a red sentence. That is the combination where text from outside can steer a model into sending private data out. A tool is listed like a route, with its handler. Only a model calls it, so it has no "who can call it". Below the agents are the MCP servers set up for the repo and the files that instruct coding agents.

The data section lists tables and fields. A field marked personal, and a line marked as carrying personal data, are how you follow an email address across the picture.

It also lists shapes: what a request or a form must look like on its way in. A table is data at rest, a shape is data on the move. "Follow a field" takes one field name and lists every place the map knows it by that name: the form it is typed in, the shape that checks it, the tour steps that carry it, the table that keeps it, and whether it leaves the system or reaches a model. It matches names, so a field that is renamed on the way drops out of the list. When a name is typed or carried and the map never shows it kept, sent out or given to a model, the list ends with a sentence that says so: the field may be dropped, or it may go on under another name.

A place in the code that is underlined opens that line on GitHub, GitLab or Bitbucket, at the commit the map was read from. If that commit was never pushed, the link will not open.

Secrets are names, files and lines. The values are not in the passport. If you find a value copied into a summary, that is a bug in the map, not a feature.

**Review.** The thirteen checks, a note on scaling, flags, and "Ask a question".

The checks use the same words on every map. Fine, worth a look, problem, not known, does not apply. Each one expands to the answer, a bit of context, and the file it came from. Read the flags before you read the checks. A flag is one specific thing. A check is the question.

Under a check, a flag, a tour step, a scaling point or a route you may see one more line. A green dot: a second reader was shown that statement and the lines it cites, and found it there. An amber triangle: it could not tell. A red square: it did not find it, and says why. When the line starts "The writer, checking its own work", there was no second reader. No line at all means nobody compared that statement with its lines.

Scaling is what the code does today, and what would have to change. It is not a measurement.

"Ask a question" does not answer anything itself. You pick the whole repo or one part, write the question, and copy a prompt. Paste that into whichever coding agent you use. Open a part and choose "Ask about this" to start with that part already selected.
