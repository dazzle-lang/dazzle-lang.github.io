---
pagefind: false
title: Dazzle vs Carbon and cpp2
description: Dazzle compared with the C++ successor languages Carbon and cpp2 (cppfront). Two ways to replace C++ while keeping its libraries, and why Dazzle chose to talk to C instead.
---

Carbon, cpp2 and Dazzle start from the same complaint: C++ is chosen for control, and its syntax, defaults and undefined behaviour are the price. Carbon and cpp2 keep C++'s libraries and its code within reach, and pay for that by staying close to C++. Dazzle made the other choice: its backends are C and Cranelift and its foreign interface is C's, so that it keeps its own safety and builds fast.

## Three routes

| | cpp2 (cppfront) | Carbon | Dazzle |
|---|---|---|---|
| What it is | A new syntax for C++, with C++'s semantics | A new language with its own toolchain | A new language with a C and a Cranelift backend |
| Toolchain | Translates to C++ | Its own, built on LLVM | Any C compiler (clang, GCC, MSVC, TCC), or Cranelift inside `dz` (planned) |
| Semantics | C++'s | Its own | Its own |
| Mixing with C++ | In the same file | Bidirectional, deep interop | Through C: a C++ header imported and called through generated C wrappers, and `#[export(c)]` the other way |
| Status | Experimental | Experimental | 0.3, released 2026: safe code has no undefined behaviour, runs about as fast as C++, has a language server |

## cpp2 (cppfront)

cpp2 is Herb Sutter's experimental alternative syntax for C++, translated to C++ by `cppfront`. Its aim is to make C++ simpler and safer by default **while keeping C++'s semantics**: a cpp2 type is a C++ type, and cpp2 and ordinary C++ mix in one file.

That is also its limit. Keeping C++'s semantics keeps what comes with them: exceptions, the rule of five, "valid but unspecified" moved-from objects, templates checked only at instantiation, headers and include order. Dazzle is a different language, and it changes exactly those things:

- **errors as values** instead of exceptions;
- **three special members**, with moves and assignments derived, and moved-from values reset to their defaults;
- **generics checked at the definition** and monomorphized by Dazzle, so a mistake is reported once, in your code;
- **modules declared in a manifest**, with no headers and no include order;
- **private by default**, enforced;
- **no undefined behaviour in code without `unsafe`**, on one thread or many: references checked by `kills` clauses, data races refused at compile time, every index checked, arithmetic defined.

## Carbon

Carbon is an experimental successor language started at Google, aimed at very large C++ codebases. Its centrepiece is deep, **bidirectional interoperability with C++**, down to templates and inheritance, so a codebase can migrate file by file. It brings its own toolchain built on LLVM, and plans a memory-safe subset.

Dazzle once aimed at the same thing by another route, compiling to C++ and importing C++ headers. It gave that up: Dazzle code living under C++'s rules at every call into a C++ library has no ties and no memory placement there, so the safety stops exactly where the interesting code is, and compiling through C++ made every rebuild slow. It still imports C++ headers, but calls them through C wrappers it writes. [Why C and Cranelift, not C++](/start/why-dazzle/#why-compile-to-c).

### Where Dazzle's route pays off

- **Builds that keep up with you.** With TCC building the C backend's output, a one-function edit of a 4,000-line game rebuilds in about a quarter of a second, and the planned Cranelift backend adds a JIT for hot reload.
- **Safety that does not stop at a library.** The boundary is C's: functions and plain data, described by a recipe and checked by the compiler, with no C++ semantics leaking in.
- **It runs wherever C runs.** The C backend's output builds with the compiler a platform already has, clang, GCC, MSVC, a console SDK's or an embedded vendor's.
- **C libraries come from source.** `dz` builds a library from a few lines of manifest and imports its header with the same flags the output is compiled with.
- **It is usable now.** Dazzle compiles and runs programs about as fast as their C++, with no undefined behaviour outside `unsafe`, threads checked at compile time, a language server and VS Code extension, a formatter, built-in tests and benchmarks, and a complete game written in it.
- **A smaller language to learn**, built to be learned from the compiler: stable diagnostic codes, a `help:` line on nearly every error, and `dz explain`.

### Where Carbon's route pays off

- **Direct C++ interop.** Carbon aims to call C++ templates generically and to inherit from C++ classes. Dazzle reaches C++ only through C wrappers over its functions and classes: no inheriting from a C++ class, and templates only as named instances.
- **Migrating C++ code.** Carbon is designed around moving a very large C++ codebase file by file, with a large team behind it.

## Which to choose

- **cpp2**, to modernise C++ code in place while keeping C++'s semantics.
- **Carbon**, for an incremental migration of a very large C++ codebase with deep two-way interop, once it is ready.
- **Dazzle**, for a light, safe language that fixes C++'s defaults instead of re-spelling them, builds fast, uses C libraries directly, and that you can use today.

## Read next

[Why C and Cranelift, not C++](/start/why-dazzle/#why-compile-to-c) · [Dazzle vs C++](/compare/cpp/) · [C and C++ interop](/tour/cpp-interop/)
