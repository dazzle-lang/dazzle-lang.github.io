---
title: Where Dazzle stands
description: The status of the Dazzle programming language. What 0.6 brought, what comes next, supported platforms and compilers, and how Dazzle is made.
---

Dazzle 0.6 was released on 27 December 2026. This page says what works today, what comes next, and what it runs on.

In short:

- **It works.** You can write real programs: the examples include a complete game, a roguelike of eleven thousand lines and a real-time 3D scene, on the desktop and in a browser. Safe code is meant to have no undefined behaviour, on one thread or many, and a program that shows otherwise is the first bug to be fixed.
- **It is young.** Audits still find safe programs that are accepted and wrong, the language still changes, the standard library is still growing, and the editor lacks some code actions.
- **Next is 0.7**: libraries written for an older Dazzle that go on building, and deeper audits of the checks that make safe code safe.

:::note[0.6 is out]
Every change to the language is a row in the [changelog](/spec/21-changelog/). [The release](https://github.com/dazzle-lang/Dazzle/releases/tag/v0.6.0) has its notes and the downloads, and [What's new](/project/whats-new/) lists what has changed since.
:::

## What you can build today

The [examples](https://github.com/dazzle-lang/Dazzle/tree/master/examples) include a complete game and a roguelike on raylib, a real-time 3D scene on SDL3 with a Dear ImGui panel, Dear ImGui's demo in an SDL 2 window through its bindings, physics on Box2D and on Jolt, and a synthesizer on miniaudio. Each is a project you can copy, and each builds its library from source.

## What 0.6 brought

- **Safe code that was wrong, fixed.** Audits of the compiler, its library and its tools looked for programs with no `unsafe` that `dz` accepted and that went wrong when they ran, and each one found is refused now or does what it says.
- **A second reference checker.** What a reference may point into is followed twice, by two checks written apart, and a program is accepted only where neither finds a mistake. Where the first could not follow a value, the second says whether anything is wrong, so more good programs build.
- **The profiler, in the language.** `#profile("physics") { … }` times a block, `Profile::now()` reads a program that runs, `--profile` tells memory by line, lock waits and leaks, and a trace opens in Perfetto.
- **The language**: `#for` over a type's fields, conversions of your own written with `as`, a log, and static and shared libraries that C can link.
- **Builds.** On Windows a game over SDL and Dear ImGui rebuilds in about 2.5 seconds where it took 6.7, and what a project fetches is kept in the project.

[Its release notes](https://github.com/dazzle-lang/Dazzle/releases/tag/v0.6.0) have the rest, and what a 0.5 program may notice.

Before it, 0.4 made C Dazzle's output in place of C++, built by clang, GCC, MSVC, or the TCC a release ships with on Linux and Windows, so installing Dazzle is enough to build a program. [Why C](/start/why-dazzle/#why-compile-to-c)

## Next: 0.7

**New code in a running program**, built already: `dz dev` swaps what you changed into a game or a server as it runs, its state kept even when you add a field to a struct in it, and a program is its `on start` and `on tick` in place of `fn main`. A library may have events of its own, such as a window's frame and input, which a program handles in place of those two, by the library's name, and a type says with `impl Reload` what it does once new code is in.

**Builds with no C compiler**, built already: `dz` makes the machine code of a debug build itself, by Cranelift, on Windows, Linux and macOS. What it makes runs faster than TCC's, and a debugger shows its lines and variables. A release build goes through C, as before.

**Libraries made for an older Dazzle**: a module says which Dazzle it is for, and a release that changes the language uses that line to help the libraries written before it. With it, deeper audits of what safe code may do. [The roadmap](/project/roadmap/) shows each part and where it stands.

## Later

Microcontrollers: builds with no heap and no operating system. The open work, task by task, is the [backlog](https://github.com/dazzle-lang/Dazzle/blob/master/docs/tasks.md).

## How fast it is

Fourteen whole programs, each written in Dazzle, C++ and Rust, take 0.20 to 1.19 times as long in Dazzle as in C++ built by the same compiler. Dazzle is faster on eleven of them with both clang and GCC, level on the ray tracer, and slower on two: parsing a large input and then building from it, and starting short threads one after another. Against Rust they take 0.64 to 1.42 times as long. The [benchmarks](/project/benchmarks/) have every run.

## What it runs on

- **Systems:** Windows, Linux and macOS, and the web through Emscripten. CI builds and tests every change on all three, and runs every test program built for the web under Node.
- **C compilers:** clang, GCC, MSVC's `cl.exe` (`--cc cl`) and TCC, which a release carries on Linux and Windows. The generated C compiles with no warning on any of them.
- **C libraries:** used from their headers directly, or through a binding `dz bind` drafts. Variadic C functions other than `printf`'s kind are not imported yet.
- **C++ libraries:** used from their headers, through C wrappers `dz` writes: namespaces, classes, methods, overloads, default arguments, references, operators, constants, globals, inheritance between imported classes, and named instances of templates. A C++ exception becomes a panic. A Dazzle struct can't inherit from a C++ class, by design: to implement a library's virtual functions, you write a little C++ that calls Dazzle functions, and `dz` writes a first version of it for you.
- **C++ compilers:** needed only for C++ libraries. A library's sources, and the wrappers over its header, are built by the C compiler's own C++ driver (clang++ for clang, g++ for gcc, `cl.exe` for itself), or the one `--cxx` names.

## Follow along

- [The repository](https://github.com/dazzle-lang/Dazzle): star it to follow releases.
- [The changelog](/spec/21-changelog/): every change to the language.
- [Contributing](https://github.com/dazzle-lang/Dazzle/blob/master/CONTRIBUTING.md): how to report a problem, propose a change, and build and test the compiler.

## How Dazzle is made

Dazzle is built with AI. The language's design is its author's: its syntax and meaning, and every decision the [specification](/spec/) is built on. The compiler, its tests and much of the documentation are written by Claude, Anthropic's AI model, working from that design and that specification.

## License

[MIT](https://github.com/dazzle-lang/Dazzle/blob/master/LICENSE).
