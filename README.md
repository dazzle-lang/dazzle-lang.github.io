# dazzle-lang.github.io

The website of the [Dazzle programming language](https://github.com/dazzle-lang/Dazzle), at
**https://dazzle-lang.github.io**. Built with [Starlight](https://starlight.astro.build).

## Two versions of the docs

The site is built from two branches and served as one (`.github/workflows/deploy.yml`):
`release` at the root, the latest release's docs frozen at that release, and `master`
under `/next/`, the language as it is being built. `dazzle.ref` names the Dazzle each
branch documents, a release's tag or `master`. See `CLAUDE.md` for how a change reaches each.

## Where the pages come from

- **Hand-written:** `src/content/docs/` — the landing page, Start here, the Tour, the
  comparisons, the status page and the benchmarks.
- **Generated from the Dazzle repository** by `scripts/sync.mjs`: the specification
  (`docs/spec/`, all but §19, the milestones), the roadmap (`docs/roadmap.md`, the next
  release's plan, on the development docs only), plus the VS Code grammar that highlights
  `dz` code blocks. These are ignored by git; edit them in the Dazzle repository, and each
  page's "Edit page" link goes there.
- **The roadmap's statuses**, planned, working or done, come from the task files its rows
  name, though no page names a task (the user's call, 2026-12-09), and a part's open
  rows are also written to `generated/open/<part>.md`, which a hand-written page imports
  as its "not built yet" table, as `tour/threads.mdx` does. Never write such a table by
  hand. The milestones are shown nowhere (the user's call, 2026-12-09).

- **The playground:** `src/pages/playground.astro` and `src/playground/`. The compiler in
  it is the real `dz`, built for WASI by the sync and run in a web worker over an in-memory
  project; it generates C as you type (`dz c --no-line-directives`). **Run** sends the
  generated files to [Compiler Explorer](https://godbolt.org)'s API to build and execute,
  since a browser has no C compiler: the file holding `main` as the source, the others
  beside it (`src/playground/godbolt.js`). A branch whose compiler is 0.3, which has no
  `dz c`, gets C++ from `dz cpp` instead, amalgamated into one translation unit
  (`amalgamate.js`). Its examples are `src/playground/examples/*.dz`, plus the snippets
  `src/playground/main.js` names from `src/snippets/`.

- **The snippets:** `src/snippets/<name>/`, programs the home page, the C++ bugs page and
  the playground show, each with a `capture.json` of what `dz` (and g++ and clang++, for a
  `main.cpp`) printed for it, recorded by `npm run capture`; `npm run check` re-runs the diagnostics among them.

The sync turns every `§N.M`, `D-NNNN` and `[DECIDED — §18.N]` into a link, and
`scripts/check-links.mjs` fails the build if any internal link or heading anchor is broken.

## Working on it

It needs Node.js, Rust with the `wasm32-wasip1` target (`rustup target add
wasm32-wasip1`), and a Dazzle checkout, by default beside this one (`../Dazzle`):

```bash
npm install
npm run dev                          # sync, then a dev server at localhost:4321
npm run build && npm run check       # what CI runs
DAZZLE_REPO=/path/to/Dazzle npm run dev
DAZZLE_WASM=/path/to/dz.wasm npm run dev   # use a dz.wasm already built, skipping cargo
```

## Deploying

`.github/workflows/deploy.yml` builds and publishes to GitHub Pages on every push to
`master`, once a day (to pick up spec changes in the Dazzle repository), and when run by
hand from the Actions tab.
