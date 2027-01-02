---
title: Use Dazzle with a coding agent
description: Give a coding agent one request and the repository's address. The guide it follows, the documentation built into dz, and the files dz new --agent writes.
---

A coding agent, such as Claude Code, can write Dazzle even though the language is new to it. This page says how to start one off, and what `dz` gives it to work with.

In short:

- Give the agent your request and the repository's address. The repository has a guide written for agents.
- The documentation is built into `dz`, so the agent can read it without the network.
- `dz new --agent` makes a project with the files that tell an agent the language.

## Starting an agent

A request like this is enough:

```text
Use the language at https://github.com/dazzle-lang/Dazzle to write a small raylib game
where a paddle keeps a ball from falling.
```

The repository's README sends the agent to [Writing a program in Dazzle](https://github.com/dazzle-lang/Dazzle/blob/master/docs/agents/write-a-program.md). It takes the agent from nothing to a working program: install `dz`, make a project outside the compiler's own folder, read the primer, then build, test and fix.

## The documentation is inside `dz`

Once `dz` is installed, none of this needs the network:

| To | Run |
|---|---|
| read the whole language on one page | `dz doc primer` |
| read a section of the [specification](/spec/), or a design decision it cites | `dz doc §6.7`, `dz doc D-0106` |
| find where something is explained | `dz doc search hash map` |
| copy a working program | `dz examples`, `dz examples show breakout` |
| understand an error | `dz explain DZ0510` |
| see a signature, from `std`, a library or a C header | `dz api File`, `dz api search split`, `dz api rl::DrawText` |

## A project made for an agent

```bash
dz new --agent mygame
```

makes a project as `dz new` does, and adds `AGENTS.md` (the primer), a `CLAUDE.md` that includes it, and a skill that names the command for each question. `dz agent init` adds the same files to a project you already have, and never overwrites one.

The agent can also ask about the code itself, and change it safely:

| To | Run |
|---|---|
| see what a name is and where it is declared | `dz query Player::health` |
| list every use, and the function each is in | `dz query references Player::health` |
| see where the program touches files, other programs, threads, the time or C code | `dz query uses` |
| list what it uses of a library, and where | `dz query uses rl` |
| rename something everywhere, checked before anything is written | `dz rename Player::health hp` |
| read the errors, with their fixes | `dz check --format=json` |
| read the test results | `dz test --format=json`, which exits 1 when the project doesn't build and 2 when a test fails |

In Claude Code, the skill's folder is also a plugin that runs `dz lsp`, the language server. The agent then gets definitions, references and hover, and sees each edit's errors without asking. It needs `dz` on the `PATH`, and the project's folder trusted.
