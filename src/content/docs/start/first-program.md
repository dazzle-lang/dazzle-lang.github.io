---
title: Your first Dazzle program
description: Create a Dazzle project with a dazzle.toml manifest, write hello world, and build, run, test and format it with the dz command.
---

A Dazzle project is a folder with a `dazzle.toml` manifest. One manifest is one module. `dz new` makes one:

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

```toml
[module]
name    = "hello"
sources = ["src/**/*.dz"]

[dependencies]
std = { open = true }

[build]
output = "executable"
```

`sources` lists the module's files. Folders under `src/` are organisation only: every file sees every other file's declarations without an import, and declaration order never matters. `std = { open = true }` makes the standard library's names, like `String` and `List`, usable without a `std::` prefix. [Modules](/tour/modules/) has the rest.

## The program

`src/main.dz` has a function, a call of it, and a test beside it:

```dz
fn main() {
    println!("{}", greeting("world"))
}

fn greeting(name: &str) -> String {
    return format!("Hello, {}!", name)
}

// `dz test` runs every `#[test]`; `dz run` and `dz build` leave them out.
#[test]
fn greets_by_name() {
    if greeting("Dazzle").as_str() != "Hello, Dazzle!" {
        panic!("the greeting should name who it greets")
    }
}
```

Run it from the project folder:

```bash
cd hello
dz run
```

`dz` checks the program, writes C, compiles it with a C compiler, and runs it, which prints `Hello, world!`. `dz test` runs the test. The C it wrote is in `build/c/`.

## The `dz` command

| Command | Does |
|---|---|
| `dz new <dir>` | create a project there: a manifest and a hello world |
| `dz run [dir]` | build and run |
| `dz build [dir]` | build an executable into `build/c/bin/` |
| `dz check [dir]` | analyse only: every diagnostic, no C compiler needed (`--format=json` for JSON) |
| `dz fix [dir]` | apply the fixes the compiler is certain of (`--dry-run` to list them) |
| `dz explain <code>` | what a diagnostic means, with a wrong and a right program |
| `dz test [dir] [filter]` | run the `#[test]` functions, each in its own process |
| `dz bench [dir]` | time the `#[bench]` functions (release mode by default) |
| `dz fmt [file]` | format in place, the files given or the whole project (`--stdout` to print instead, `--check` to only report) |
| `dz expand <file>` | the file with every macro invocation expanded |
| `dz c [dir]` | write the generated C to `build/c/` without compiling it |
| `dz placements [dir]` | where each allocation goes, a region or the heap, and why (`--format=json` for JSON) |
| `dz lsp` | the language server, on stdio |
| `dz api [name]` | signatures and comments: `std`, dependencies, the project |
| `dz query <name>` | where a name is declared and its uses (`references`), from a shell |
| `dz rename <name> <new>` | rename it everywhere, checked first |
| `dz doc`, `dz examples` | the specification, a primer and working programs, built into `dz` |

`dir` defaults to the current directory. `run`, `build`, `cpp`, `test` and `bench` take a build mode: `--debug` (the default, `-O0 -g`), `--release` (`-O2` with link-time optimisation) or `--shipping` (`-O3`). `--track-memory` records every allocation and reports leaks and bad frees when the program exits. `--profile` times every function and writes a report when it exits ([Profiling](/tour/tooling/#profiling)).

## A test, beside the code

Tests are part of the language. Put a `#[test]` function next to what it covers:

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

`dz test` runs each test in its own process, so one crash does not hide the others. A normal build leaves every test out.

## Examples to start from

| | |
|---|---|
| [`ownership`](https://github.com/dazzle-lang/Dazzle/tree/master/examples/ownership) | a growable array from scratch: `own`, the three special members, copies and moves; no C++ needed |
| [`raylib`](https://github.com/dazzle-lang/Dazzle/tree/master/examples/raylib) | a raylib window, with raylib compiled from source by `dz` |
| [`rgfw`](https://github.com/dazzle-lang/Dazzle/tree/master/examples/rgfw) | a window from RGFW, a single-header C library |
| [`breakout`](https://github.com/dazzle-lang/Dazzle/tree/master/examples/breakout) | a small game: the rules are plain Dazzle, drawn with raylib |
| [`stb`](https://github.com/dazzle-lang/Dazzle/tree/master/examples/stb) | a ray tracer that saves its image as a PNG with stb_image_write; no window |
| [`sokol`](https://github.com/dazzle-lang/Dazzle/tree/master/examples/sokol) | a particle fountain on sokol_app, sokol_gfx and sokol_gl |
| [`box2d`](https://github.com/dazzle-lang/Dazzle/tree/master/examples/box2d) | rigid-body physics with Box2D, drawn with sokol: two C libraries in one project |
| [`miniaudio`](https://github.com/dazzle-lang/Dazzle/tree/master/examples/miniaudio) | a synthesizer, generated sample by sample and played with miniaudio |
| [`sdl3`](https://github.com/dazzle-lang/Dazzle/tree/master/examples/sdl3) | a real-time 3D scene in GLSL, on SDL3 built by its own CMake |

## Next

Start the tour with [reference safety](/tour/safety/), then see [where the compiler places memory](/tour/memory-placement/).
