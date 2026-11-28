# Working in this repo

This repo is the R3po skill and its CLI. To map another repo with it, follow `skill/r3po/SKILL.md`.

When changing this repo:

- Run `npm test` before finishing. It must print `All 7 checks passed.`
- The CLI has no dependencies. Do not add any.
- Allowed values (layers, kinds, tags, policies) live in `skill/r3po/scripts/lib/catalog.mjs`. If you change them, update `references/`, regenerate `schema/passport.schema.json`, and bump the standard version.
- `assets/viewer.html` is the only place visual decisions are made. Keep `references/visual-language.md` in step with it.
- Every string from a passport is inserted into the viewer as text, never as markup.
