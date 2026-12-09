---
title: Where Dazzle stands
description: The status of the Dazzle programming language. What 0.4 brought, what comes next, supported platforms and compilers, and how Dazzle is made.
---

:::note[0.4 is out]
**Dazzle 0.4** was released on 7 December 2026, five days after 0.3. The language is young and **still changes**. Every change to it is a revision row in the [changelog](/spec/21-changelog/). [The release](https://github.com/dazzle-lang/Dazzle/releases/tag/v0.4.0) has its notes and the downloads.
:::

Safe Dazzle code has no undefined behaviour, on one thread or many, data races included. The compiler places allocations, uses C and C++ libraries built from source or fetched with git, and has a language server. The examples include a complete game and a real-time 3D scene. It is young: the standard library is still growing, and the editor still lacks some code actions. The specification is revised rather than versioned, and each compiler release (`v0.1.0`, …, `v0.4.0`) says which revision it carries.

## What you can build today

The [examples](https://github.com/dazzle-lang/Dazzle/tree/master/examples) include a complete game on raylib, a real-time 3D scene on SDL3 with a Dear ImGui panel, rigid-body physics on Box2D and on Jolt, a C++ library, and a synthesizer on miniaudio. Each is a project you can copy, and each builds its library from source.

## What 0.4 brought

**C in place of C++.** Dazzle compiles to C, built by clang, GCC, MSVC or the TCC a release ships with on Linux and Windows, which rebuilds a one-function edit of a 4,000-line game in about a quarter of a second. On Windows, installing Dazzle is enough: `dz new hello` and `dz run` need no compiler of your own. C++ headers are still imported, through C wrappers `dz` writes, and more of C++ comes through than before. [Why C and Cranelift, not C++](/start/why-dazzle/#why-compile-to-c).

**The rest of threads**: closures, results handed back by a `parallel` block, `Once` and channels. Every result that points says where with `in`, and `dz fix` writes it. Every example in the documentation `dz` ships is checked by the compiler's tests, and the editor analyses incrementally. The [release notes](https://github.com/dazzle-lang/Dazzle/releases/tag/v0.4.0) have the rest, and the changes a 0.3 program may notice first.

## Next: 0.5

**Games in a browser.** `dz build --target web` builds a game written for the desktop into a page, through Emscripten, from the same source: breakout first, then the roguelike. With it, the roguelike finished at ten thousand lines, fixes to safe code that was wrong, what 0.4 decided and did not build, and speed.

## Later

A second backend, Cranelift, beside C, for faster builds and a JIT that hot reload builds on, and microcontrollers. [The roadmap](/project/roadmap/) has each part and where it stands, the milestones are in [spec §19](/spec/19-roadmap/), and the open work, task by task, is the [backlog](https://github.com/dazzle-lang/Dazzle/blob/master/docs/tasks.md).

**How fast it is today:** fourteen whole programs, each written idiomatically in Dazzle, C++ and Rust, take 0.20 to 1.19 times as long in Dazzle, compiled to C, as in C++ built by the same compiler family: faster on eleven of them with both clang and GCC, level on the ray tracer, and slower on two, parsing a large input and then building from it, and starting short threads one after another. Against Rust they take 0.64 to 1.42 times as long, the battle measured against its fastest Rust version. The [benchmarks](/project/benchmarks/) have each version's run, and what is left.

## Compatibility

- **Platforms:** Windows, Linux and macOS. CI builds and tests on all three for every change.
- **C compilers:** clang, GCC, MSVC's `cl.exe` (`--cc cl`) and TCC, which a release carries on Linux and Windows and a debug build uses when no compiler is named. The generated code is C, with no warning on any of them.
- **C and C++ libraries:** C, and C++ through namespaces, classes, methods, overloaded functions and methods, default arguments, references, operators, constants, global variables, inheritance between imported classes, templates' instances as bases among them, `const` overloads chosen by the receiver, pointers to standard library instances as handles, exceptions as panics, and named instances of class, function and member function templates. Variadic C functions other than `printf`'s kind are not imported yet, and a Dazzle struct does not inherit from a C++ class, by design: a library's virtual functions are implemented in a little C++ that calls Dazzle functions, which the compiler writes for you to start from.
- **C++ compilers:** only for C++. A C++ library's sources, and the C wrappers `dz` writes over its header, are built by the C compiler's own C++ driver (clang++ for clang, g++ for gcc, `cl.exe` for itself), or the one `--cxx` names.

## Follow along

- [The repository](https://github.com/dazzle-lang/Dazzle): star it to follow releases.
- [The changelog](/spec/21-changelog/): every change to the language.
- [Contributing](https://github.com/dazzle-lang/Dazzle/blob/master/CONTRIBUTING.md): how to report a problem, propose a change, and build and test the compiler.

## How Dazzle is made

Dazzle is built with AI. The language's design is its author's: its syntax and semantics, and every decision the [specification](/spec/) is built on. The compiler, its tests and much of the documentation are written by Claude, Anthropic's AI model, working from that design and that specification.

## License

[MIT](https://github.com/dazzle-lang/Dazzle/blob/master/LICENSE).
