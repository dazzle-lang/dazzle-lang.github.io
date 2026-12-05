---
title: Where Dazzle stands
description: The status of the Dazzle programming language. What 0.3 brought, what comes next, supported platforms and compilers, and how Dazzle is made.
---

:::note[0.3 is out]
**Dazzle 0.3** was released on 2 December 2026, two weeks after 0.2. The language is young and **still changes**. Every change to it is a revision row in the [changelog](/spec/21-changelog/). [The release](https://github.com/dazzle-lang/Dazzle/releases/tag/v0.3.0) has its notes and the downloads.
:::

Dazzle specifies defined behaviour for safe code on one thread. The compiler places allocations, uses C and C++ libraries built from source or fetched with git, and has a language server. The examples include a complete game and a real-time 3D scene. It is young: the standard library is still growing, and the editor still lacks some code actions and incremental analysis. The specification is revised rather than versioned, and each compiler release (`v0.1.0`, `v0.2.0`, `v0.3.0`, …) says which revision it carries.

## What you can build today

The [examples](https://github.com/dazzle-lang/Dazzle/tree/master/examples) include a complete game on raylib, a real-time 3D scene on SDL3 with a Dear ImGui panel, rigid-body physics on Box2D and on Jolt, a C++ library, and a synthesizer on miniaudio. Each is a project you can copy, and each builds its library from source.

## What 0.3 brought

[Threads](/tour/threads/), checked at compile time: a `parallel for` on every core, systems side by side in a `parallel` block, atomics, a mutex and threads of their own, with [type parameter packs](/tour/types-and-generics/#any-number-of-types-packs), C++'s `Ts...` checked where they are written. Dazzle is easy to [use with a coding agent](/start/agents/): the documentation inside `dz`, signatures, references and renames from the command line. MSVC's `cl.exe` builds Dazzle as clang++ and g++ do. `#[no_heap]` marks code that never allocates on the heap, checked through everything it calls.

A game of about 5,000 lines, `examples/roguelike`, tried the safety rules at the size of a real program, and what it found changed them: a `kills` clause is the most a function may kill, a container may hold views, and a lookup hands back `(&T)?`. The [release notes](https://github.com/dazzle-lang/Dazzle/releases/tag/v0.3.0) have the rest, and the changes a 0.2 program may notice first.

## Later

0.4 replaces the C++ backend with a C backend, whose output builds with any C compiler: clang, GCC, MSVC or TCC, which builds an edit to a 4,000-line game in a quarter of a second. A second backend, Cranelift, follows after 0.4, for faster builds and a JIT that hot reload builds on. Its foreign interface becomes C's: C headers are imported as now, and a C++ library is reached through its C API, since Dazzle code under C++'s rules at a C++ library would have no ties and no memory placement there. [Why C and Cranelift, not C++](/start/why-dazzle/#why-compile-to-c). 0.4 also brings the rest of threads (closures, `Once`, channels and a `parallel` block's results), doc tests, incremental analysis in the editor, and the game grown to ten thousand lines. Later: hot reload, microcontrollers and the web. [The roadmap](/project/roadmap/) has each part and where it stands, the milestones are in [spec §19](/spec/19-roadmap/), and the open work, task by task, is the [backlog](https://github.com/dazzle-lang/Dazzle/blob/master/docs/tasks.md).

**How fast it is today:** nine whole programs, each written idiomatically in Dazzle, C++ and Rust, take 0.68 to 0.99 times as long in Dazzle, compiled to C, as in C++ built by the same compiler family: faster on eight of them with both clang and GCC, and level on the ray tracer. Against Rust they take 0.68 to 1.20 times as long, the battle measured against its fastest Rust version. The [benchmarks](/project/benchmarks/) have each version's run, and what is left.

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
