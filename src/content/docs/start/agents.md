---
title: Use Dazzle with a coding agent
description: Give a coding agent one request and the repository's address. The guide it follows, the documentation built into dz, and the files dz new --agent writes.
---

A coding agent can write Dazzle from a request like this:

```text
Use the language at https://github.com/dazzle-lang/Dazzle to write a small raylib game
where a paddle keeps a ball from falling.
```

The repository's README sends it to [Writing a program in Dazzle](https://github.com/dazzle-lang/Dazzle/blob/master/docs/agents/write-a-program.md), which takes it from nothing to a working program: get `dz`, make a project outside the compiler's checkout, read the primer, then build, test and fix.

:::note
The commands on this page are in the compiler on `master` and come to releases with **0.3**. Release 0.2.0 does not have them, so until then the guide has the agent [build `dz` from source](/start/install/#build-from-source).
:::

## The documentation is inside `dz`

Once `dz` is installed, none of this needs the network:

| To | Run |
|---|---|
| read the language on one page | `dz doc primer` |
| read a section of the [specification](/spec/), or a design decision it cites | `dz doc §6.7`, `dz doc D-0106` |
| find where something is said | `dz doc search hash map` |
| copy a working program | `dz examples`, `dz examples show breakout` |
| understand an error | `dz explain DZ0510` |
| see a signature, from `std`, a dependency or an imported C library | `dz api File`, `dz api search split`, `dz api rl::DrawText` |

## Working in a project

```bash
dz new --agent mygame
```

adds `AGENTS.md` (the primer), a `CLAUDE.md` that includes it, and a skill naming the command for each question. `dz agent init` adds the same files to a project that exists, and never overwrites one. A plain `dz new` writes none of them.

The agent can also ask about the code itself, and change it safely:

| To | Run |
|---|---|
| see what a name is and where it is declared | `dz query Player::health` |
| list every use, and the function each is in | `dz query references Player::health` |
| rename something everywhere it is meant, checked before anything is written | `dz rename Player::health hp` |
| read diagnostics, with their fixes | `dz check --format=json` |
| read test results | `dz test --format=json`, which exits 1 when the project does not build and 2 when a test fails |

In Claude Code, the skill's folder is also a plugin that connects `dz lsp`, so the agent gets definitions, references and hover, and each edit's errors without asking. It needs `dz` on the `PATH` and the project's folder trusted.
