---
title: Your first Dazzle program
description: Create a Dazzle project, write hello world and a test, and build, run, test and format it with the dz command.
---

This page makes a project, runs it, tests it, and lists what the `dz` command can do. It assumes you have [installed Dazzle](/start/install/).

In short:

- A project is a folder with a `dazzle.toml` manifest. `dz new` makes one.
- `dz run` builds and runs it. `dz test` runs its tests.
- Tests are functions marked `#[test]`, written beside the code they check.

## One file, no project

To try something out, a single file is enough. Save this as `hello.dz`, anywhere:

```dz
on start() {
    println!("Hello, Ada!")
}
```

```bash
dz run hello.dz
```

It uses the standard library and nothing else, and leaves nothing beside the file. Once a program has a second file, a library or a test, give it a project.

## Making a project

```bash
dz new hello
```

```
hello/
  dazzle.toml
  src/
    main.dz
  .gitignore
```

## The manifest

`dazzle.toml` says what the project is made of:

```toml
[module]
name    = "hello"
dazzle  = "0.6"    # the oldest Dazzle it is for
sources = ["src/**/*.dz"]

[dependencies]
std = { open = true }

[build]
output = "executable"
```

`sources` lists the project's files. Every file sees every other file's declarations without an import, and the order of declarations never matters. Folders under `src/` are only there to organise files. `std = { open = true }` lets you write the standard library's names, like `String` and `List`, without a `std::` prefix. `dazzle` is the oldest version the project is for: 0.5 and everything after it. An older `dz` says it is too old, instead of failing on something it doesn't know.

`dz new` also writes a `[fmt]` table, which sets how `dz fmt` lays out code. [Modules](/tour/modules/) has the rest of the manifest.

## The program

`src/main.dz` has an `on start`, which is where a program begins, a function it calls, and a test:

```dz
on start() {
    println!("{}", greeting("world"))
}

fn greeting(name: &str) -> String {
    return format!("Hello, {}!", name)
}

// `dz test` runs every `#[test]`; `dz run` and `dz build` leave them out.
#[test]
fn greets_by_name() {
    assert(greeting("Dazzle").as_str() == "Hello, Dazzle!")
}
```

Run it from the project's folder:

```bash
cd hello
dz run
```

```text
Hello, world!
```

`dz` checks the program, writes C into `build/c/`, has a C compiler build it, and runs it. It ends with exit code 0; `Process::exit(3)` ends it with another.

## A program that keeps running

With `on start` alone, a program runs once and ends. One that goes on, such as a game or a server, gives back its **state** from `on start`, and has an `on tick`, which `dz` calls again and again with that state:

```dz
struct Counter {
    pub n: i32 = 0
}

on start() -> Counter {
    println!("started")
    return Counter{}
}

on tick(c: &mut Counter) -> Flow {
    c.n += 1
    println!("tick {}", c.n)
    Time::sleep(Duration::from_millis(500))
    if c.n == 20 {
        return .Stop
    }
    return .Continue
}
```

`on tick` answers with `.Continue`, or with `.Stop` to end the program. The state is dropped then, so what has to happen at the end goes in its `drop`. A program that can't start says so with `on start() !-> Counter`. What `on start` gives back is always the state and never an exit code, so `dz` warns about a number that no `on tick` uses.

While you work on it, run it with `dz dev` in place of `dz run`. Change what `tick` prints, save, and run `dz dev reload` in another terminal: the new code goes on from the number the old one had reached. [Tooling](/tour/tooling/#new-code-in-a-running-program) has the rest.

### Reading what is typed

A program in a terminal waits for a line with `io::read_line()`, in its `on tick`:

```dz
struct Todo {
    pub items: List<String> = List<String>()
}

on start() -> Todo {
    println!("What is there to do?")
    return Todo{}
}

on tick(todo: &mut Todo) -> Flow {
    let text = io::read_line() or return .Stop
    todo.items.push(text)
    println!("{} to do", todo.items.len())
    return .Continue
}
```

It gives the line, or nothing once the input ends: Ctrl+Z on Windows, Ctrl+D elsewhere, or the end of what was piped in. New code from `dz dev reload` goes in after the next line, since the tick is waiting for one.

### A library that runs the loop

A library for a window may bring both, `on start` and `on tick`. Your program then handles [the library's events](/tour/modules/#a-library-that-calls-your-program) in their place: one that makes the state, one for a key, one for a frame.

## Tests

A test is a function marked `#[test]`. It passes by returning and fails by panicking, for example when an `assert` is false. Put tests next to the code they check:

```dz
fn clamp01(x: f32) -> f32 {
    if x < 0 {
        return 0
    }
    if x > 1 {
        return 1
    }
    return x
}

#[test]
fn clamp_keeps_values_in_range() {
    assert(clamp01(2) == 1)
    assert(clamp01(-3) == 0, "negative values clamp to zero")
}
```

A test may take parameters. `dz test` then runs it with many values of each, and a failure shows the smallest it found:

```dz
#[test]
fn clamp_stays_in_range(x: f32) {
    let y = clamp01(x)
    assert(y >= 0 && y <= 1)
}
```

`dz test` runs each test in its own process, so one crash doesn't hide the others:

```text
running 2 tests
  ok    hello::clamp_keeps_values_in_range
  ok    hello::greets_by_name

2 passed
```

A normal build leaves the tests out.

## The `dz` command

| Command | What it does |
|---|---|
| `dz new <dir>` | make a project: a manifest, a hello world and a test |
| `dz run [dir]` | build and run (`--log debug` to see the log's debug lines) |
| `dz dev [dir]` | run it, and put new code in it as it runs, when you say `dz dev reload` in another terminal |
| `dz build [dir]` | build an executable into `build/c/bin/` |
| `dz test [dir] [filter]` | run the project's `#[test]` functions, each in its own process |
| `dz bench [dir]` | time the `#[bench]` functions, in a release build |
| `dz check [dir]` | check the code without building it (`--format=json` for JSON) |
| `dz fix [dir]` | apply the fixes the compiler is sure of (`--dry-run` to list them) |
| `dz explain <code>` | what an error means, with a wrong and a right program |
| `dz fmt [file]` | format the files given, or the whole project (`--check` to only report) |
| `dz profile diff <a> <b>` | what got slower, bigger or more frequent between two profiles |
| `dz placements [dir]` | where each value's memory comes from, and why |
| `dz c [dir]` | write the C to `build/c/` without building it |
| `dz fetch [dir]` | fetch and build the project's C and C++ libraries |
| `dz expand <file>` | the file with every macro expanded |
| `dz api [name]` | signatures and comments, from `std`, the libraries and the project |
| `dz query <name>` | where a name is declared, and where it is used (`references`) |
| `dz query uses [library]` | where the program touches files, threads, C code and so on, or what it uses of a library |
| `dz rename <name> <new>` | rename something everywhere, checked first |
| `dz doc`, `dz examples` | the specification, a one-page primer and working programs, built into `dz` |
| `dz lsp` | the language server, which editors run |

`dir` is the current folder if you leave it out. `run`, `build`, `c`, `test` and `bench` take a build mode:

- `--debug`, the default: `-O0 -g`.
- `--release`: `-O2`, with link-time optimisation.
- `--shipping`: `-O3`, with full link-time optimisation.

`--track-memory` records every allocation and reports leaks and bad frees when the program ends. `--profile` times every function ([Profiling](/tour/tooling/#profiling)).

## Examples to start from

Each of these is a project in the repository that you can copy. Those that use a library have `dz` fetch and build it.

| | |
|---|---|
| [`breakout`](https://github.com/dazzle-lang/Dazzle/tree/master/examples/breakout) | a small game, drawn with raylib |
| [`roguelike`](https://github.com/dazzle-lang/Dazzle/tree/master/examples/roguelike) | a dungeon crawler, the largest example, drawn with raylib |
| [`raylib`](https://github.com/dazzle-lang/Dazzle/tree/master/examples/raylib) | the smallest program with a window |
| [`rgfw`](https://github.com/dazzle-lang/Dazzle/tree/master/examples/rgfw) | a window from RGFW, a single-header C library |
| [`sokol`](https://github.com/dazzle-lang/Dazzle/tree/master/examples/sokol) | a particle fountain on sokol |
| [`box2d`](https://github.com/dazzle-lang/Dazzle/tree/master/examples/box2d) | physics with Box2D, drawn with sokol: two C libraries in one project |
| [`sdl3`](https://github.com/dazzle-lang/Dazzle/tree/master/examples/sdl3) | a 3D scene on SDL3, built by its own CMake, with a Dear ImGui panel |
| [`jolt`](https://github.com/dazzle-lang/Dazzle/tree/master/examples/jolt) | a ball dropped on a floor with Jolt, a C++ library; no window |
| [`stb`](https://github.com/dazzle-lang/Dazzle/tree/master/examples/stb) | a ray tracer that saves a PNG with stb_image_write; no window |
| [`miniaudio`](https://github.com/dazzle-lang/Dazzle/tree/master/examples/miniaudio) | a synthesizer, played with miniaudio |
| [`ecs`](https://github.com/dazzle-lang/Dazzle/tree/master/examples/ecs) | an entity-component system, with no library |
| [`ownership`](https://github.com/dazzle-lang/Dazzle/tree/master/examples/ownership) | a growable array written from scratch, with no library |

## Next

[Start the tour](/tour/overview/).
