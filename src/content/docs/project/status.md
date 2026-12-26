---
title: Where Dazzle stands
description: The status of the Dazzle programming language. What 0.5 brought, what comes next, supported platforms and compilers, and how Dazzle is made.
---

Dazzle 0.5 was released on 17 December 2026. This page says what works today, what comes next, and what it runs on.

In short:

- **It works.** You can write real programs: the examples include a complete game, a roguelike of eleven thousand lines and a real-time 3D scene, on the desktop and in a browser. Safe code is meant to have no undefined behaviour, on one thread or many, and a program that shows otherwise is the first bug to be fixed.
- **It is young.** Audits still find safe programs that are accepted and wrong, the language still changes, the standard library is still growing, and the editor lacks some code actions.
- **Next is 0.6**: the profiler in the language, and what 0.5 moved to it.

:::note[0.5 is out]
Every change to the language is a row in the [changelog](/spec/21-changelog/). [The release](https://github.com/dazzle-lang/Dazzle/releases/tag/v0.5.0) has its notes and the downloads, and [What's new](/project/whats-new/) lists what has changed since.
:::

## What you can build today

The [examples](https://github.com/dazzle-lang/Dazzle/tree/master/examples) include a complete game and a roguelike on raylib, a real-time 3D scene on SDL3 with a Dear ImGui panel, Dear ImGui's demo in an SDL 2 window through its bindings, physics on Box2D and on Jolt, and a synthesizer on miniaudio. Each is a project you can copy, and each builds its library from source.

## What 0.5 brought

- **Games in a browser.** `dz build --target web` builds a game written for the desktop into a web page, through Emscripten, from the same source, and `dz run --target web` opens it in a browser. Breakout plays there, and so does the roguelike, eleven and a half thousand lines with its saves, its hall of fame and its eight games side by side on the browser's Web Workers.
- **A program of eleven thousand lines.** The roguelike is finished: it uses nearly every feature of the language, each where a game would, which is what it's for, proving that a large program has no trouble with Dazzle.
- **Libraries through bindings.** `dz bind` writes a first draft of a C library's binding from its header, with what the types can't show safe set apart for review, and a binding is a module in a repository of its own, such as [raylib's](https://github.com/dazzle-lang/raylib) and [cgltf's](https://github.com/dazzle-lang/cgltf).
- **The language**: arguments passed by name, `.MAROON` and `.{ x: 1, y: 2 }` for a value of the type wanted, a block as a value, declarations inside a function, and errors that own their messages.
- **Safe code that was wrong, fixed**, and a specification and a compiler held in step by tests.

[Its release notes](https://github.com/dazzle-lang/Dazzle/releases/tag/v0.5.0) have the rest, and what a 0.4.1 program may notice.

Before it, 0.4 made C Dazzle's output in place of C++, built by clang, GCC, MSVC, or the TCC a release ships with on Linux and Windows, so installing Dazzle is enough to build a program. [Why C](/start/why-dazzle/#why-compile-to-c)

## Next: 0.6

**The profiler, in the language**: an API a running program reads, logging and a trace for Perfetto, beside the function times and the memory by line `--profile` gives today. With it, what 0.5 moved: `#for` over a type's fields, conversions of a program's own written with `as`, and static and shared libraries built from Dazzle. [The roadmap](/project/roadmap/) shows each part and where it stands.

## Later

A second backend, Cranelift, beside C, for faster builds and a JIT for hot reload: its first stage is built, and runs programs that use no C library on Windows; and microcontrollers. The open work, task by task, is the [backlog](https://github.com/dazzle-lang/Dazzle/blob/master/docs/tasks.md).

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
