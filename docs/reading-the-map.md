# Reading a map

Three regions.

The left rail has the name of the repo, a strip of the thirteen checks, a search box, and the list of things you can read. Hide it if you want the model bigger.

The centre is the model. Drag to turn it. Shift-drag, right-drag, or hold Space and drag, to slide. Scroll or pinch to zoom. Double-click a part to frame it. Double-click empty space to fit everything. Arrow keys or W A S D move. Q and E turn. F, or 0, fits the whole model. Esc clears the selection. The Spread slider pulls the floors apart when the labels sit on top of each other.

The right side is one sheet. It shows whatever you picked, and it remembers how you got there. Widen it or close it.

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

**Understand.** Overview, the parts, tours, the documentation R3po wrote, and "Start here" (how to run it, which files to open first).

A tour numbers the parts in a flow, moves the camera to keep them in view, and draws a thicker line along the steps so far. A good tour is one thing a person does, not a diagram of the whole architecture.

**Trace.** Buttons and forms, APIs, data, secrets and settings.

Open a button and you get the route it hits, when the scanner could match one. Open a route and you get the buttons that hit it, and who is allowed to call it: anyone, signed-in users, a specific role, a key or a signature, or not checked. Open a part and you can see where its functions are used. These are searches. They are not a compiler's call graph, and they miss anything built from a string at runtime.

The data section lists tables and fields. A field marked personal, and a line marked as carrying personal data, are how you follow an email address across the picture.

Secrets are names, files and lines. The values are not in the passport. If you find a value copied into a summary, that is a bug in the map, not a feature.

**Review.** The thirteen checks, a note on scaling, flags, and "Ask a question".

The checks use the same words on every map. Fine, worth a look, problem, not known, does not apply. Each one expands to the answer, a bit of context, and the file it came from. Read the flags before you read the checks. A flag is one specific thing. A check is the question.

Scaling is what the code does today, and what would have to change. It is not a measurement.

"Ask a question" copies your question together with this passport, so you can paste it into an agent. It does not go and read the live code. If the page is open somewhere that can answer on the spot, the answer still comes from the passport, and it says so.
