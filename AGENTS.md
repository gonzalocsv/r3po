# Working in this repo

This repo is the R3po skill and its CLI. To map another repo with it, follow `skill/r3po/SKILL.md`.

When changing this repo:

- Run `npm test` before finishing. It must print `All 13 checks passed.`
- When you change what the skill tells an agent to do, or what the scanner reads, run the benchmark in `bench/` as well. `bench/README.md` says how.
- The CLI has no dependencies. Do not add any.
- Allowed values (layers, kinds, tags, policies, guards) live in `skill/r3po/scripts/lib/catalog.mjs`. If you change them, update `references/`, regenerate `schema/passport.schema.json`, and bump the standard version.
- When a new version only adds fields, list the version before it in `OLDER_VERSIONS` in `catalog.mjs`, so passports written with it still open. Say so at the top of `references/passport-spec.md`.
- What the scanner reads from a handler (`guards`, `takes`, `triggers`) is a lead. Word it that way wherever it is shown: "seen" and "not seen here", never "missing".
- `assets/viewer.html` is the only place visual decisions are made. Keep `references/visual-language.md` in step with it.
- Every string from a passport is inserted into the viewer as text, never as markup.
