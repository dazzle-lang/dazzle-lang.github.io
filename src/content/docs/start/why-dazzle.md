---
title: Why Dazzle
description: How Dazzle combines checked reference validity, automatic memory placement, fast builds, and direct use of C libraries, and why its backends are C and Cranelift rather than C++.
---

Dazzle is a systems language for code where you care when memory is allocated and released. It checks when references can become invalid and places allocations in scope regions when it can prove they will stay valid there. The region’s storage is reclaimed at scope exit, so ordinary code can use it without passing an allocator or waiting for a garbage collector. [See how two calls put strings in different regions](/tour/memory-placement/).

The same model works across calls. A helper can push a string into a caller’s list and build its text directly in that list’s region. When a function hands ownership to somewhere longer-lived, its signature tells the compiler what it must account for at the allocation site. Moves preserve the existing allocation. [Follow a receipt after checkout](/tour/memory-placement/#when-the-receipt-leaves-checkout).

<span id="why-compile-to-c"></span>

## Why C and Cranelift, not C++?

Dazzle started with a different goal: a high-level language that compiled to C++, so that it could work with C++ directly and use its enormous ecosystem of libraries, classes and templates. The promise was that you could bring Dazzle into any C++ project, a game engine, a microcontroller firmware, a game or a desktop application, and use large C++ libraries directly, with no wrappers and no bindings.

That held until Dazzle was used on a real project: a large program you iterate on all day, running it, making a change, running it again. Generating C++ and then waiting for clang to compile it made every one of those steps slow, and that is not how Dazzle should feel.

There was a deeper problem too. Using C++ libraries directly means Dazzle code living under C++’s rules, and on that boundary Dazzle loses what makes it worth using: ties and automatic memory placement. It would give up its safety, and its biggest strength with it.

So the choice was between a language that is light and safe, and a heavier one that works inside C++ projects directly. Dazzle is the first. Dazzle keeps its easy interoperability: name a header in the manifest and call the library, with nothing written in between. A C++ header included: `dz` writes the C wrappers over it, so Dazzle code calls a C++ library without living under C++'s rules.

Measured on a one-function edit of a 4,000-line game, the whole rebuild:

| Build | Rebuild | Peak memory |
|---|---|---|
| 0.3's C++ backend, through clang++ | 883 ms | 162 MB |
| The C backend, through clang | 511 ms | 124 MB |
| The C backend, through TCC | 263 ms | 103 MB |

So Dazzle has two backends:

- **C.** Its output builds with any C compiler: clang, GCC, MSVC or TCC. A fast compiler such as TCC makes development builds; an optimising one makes release builds, on any platform that has a C compiler, consoles and microcontrollers included.
- **Cranelift**, planned. It generates code inside `dz` itself, with no C written and no C compiler started, for faster builds and debug builds that run faster than unoptimised C. It can also compile straight into memory, a **JIT**, so a game can have a module rebuilt and swapped in while it keeps running: hot reload.

Both start from the same lowered form of the program, so neither changes what it means. Debuggers and profilers map the generated code back to the `.dz` source, and library recipes build a library from its sources or its own CMake project. The C backend is being finished on `master`; until it builds every program, `dz` still writes C++17. [D-0145](https://github.com/dazzle-lang/Dazzle/blob/master/docs/decisions/D-0145-c-is-the-foreign-interface-and.md) has the full reasoning and numbers. [C and C++ interop](/tour/cpp-interop/)

## Safe, without refusing aliasing

Dazzle specifies defined behavior for safe code on one thread. A reference to an order number stays valid while you update that order’s total. Adding an order can move the queue’s backing array. Its `push` method tells the compiler which references that operation can invalidate. [Reference safety](/tour/safety/)

## The principles

- **Make costs visible.** The compiler reports where allocations go and why. Destruction follows scope and ownership.
- **Make code straightforward.** RAII uses a constructor, `clone`, and `drop`. One `or` clause handles failure or absence. Generic errors point to the generic definition.
- **Compile fast.** Someone working on a large program rebuilds it hundreds of times a day, so a design that trades compile time for cleverness loses.
- **Keep native libraries available.** Dazzle uses existing C APIs directly, from their headers, with no bindings to write.

<span id="what-it-is-not"></span>

## Current boundaries

The safety guarantee applies to single-threaded Dazzle code outside `unsafe`. Foreign code runs under its own language’s rules. Dazzle has its own source syntax and targets Windows, Linux, and macOS today. [Release status and roadmap](/project/status/)

## Who it is for

- **Game and engine developers** can explore [Breakout](https://github.com/dazzle-lang/Dazzle/tree/master/examples/breakout) on raylib or the [SDL3 scene](https://github.com/dazzle-lang/Dazzle/tree/master/examples/sdl3).
- **Native tool authors** can use deterministic destruction, use existing libraries, and inspect allocation decisions in source.
- **Teams with existing native code** can call it through a C API, which most libraries already have.
- **Embedded developers** can follow [the roadmap](/project/roadmap/) for freestanding targets.

## Designed to be learned from the compiler

A diagnostic has a stable code and can carry a concrete edit. Use `dz explain` for the rule and a corrected example. Use `dz fix` to apply the compiler’s available edits. `dz check --format=json` exposes the same diagnostics and edits to scripts and coding agents. [Try a diagnostic and its fix](/tour/tooling/#fix-a-missing-transfer-clause).

## Next

[Start the tour](/tour/overview/) · [Install Dazzle](/start/install/) · [Explore the benchmarks](/project/benchmarks/)
