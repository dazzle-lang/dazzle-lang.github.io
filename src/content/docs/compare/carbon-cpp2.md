---
pagefind: false
title: Dazzle vs Carbon and cpp2
description: Dazzle compared with Carbon and cpp2 (cppfront), two projects that aim to replace or modernise C++ while keeping its libraries, and why Dazzle talks to C++ through C instead.
---

Carbon, cpp2 and Dazzle start from the same complaint: people choose C++ for control, and pay for it with its syntax, its defaults and its undefined behaviour. Carbon and cpp2 stay close to C++ so that C++ code and libraries keep working with them. Dazzle is further away: it compiles to C, and reaches C++ through C.

In short:

- **cpp2** is a new syntax for C++, with C++'s meaning. It mixes with ordinary C++ in one file.
- **Carbon** is a new language built for two-way use with C++, so that a large C++ codebase can move to it one file at a time.
- **Dazzle** is a new language with its own rules. It uses C++ libraries through C wrappers, so its safety checks hold up to the call, and it builds fast.
- cpp2 and Carbon are experimental. Dazzle is at 0.6 and still changing, but you can write programs in it today.

## Three routes

| | cpp2 (cppfront) | Carbon | Dazzle |
|---|---|---|---|
| What it is | A new syntax for C++, with C++'s meaning | A new language with its own toolchain | A new language that compiles to C |
| Toolchain | Translates to C++ | Its own, built on LLVM | Cranelift for debug builds, and any C compiler (clang, GCC, MSVC, TCC) |
| Rules | C++'s | Its own | Its own |
| Mixing with C++ | In the same file | Both ways, deeply, templates and inheritance included | Through C: a C++ header is imported and called through C wrappers `dz` writes, and a Dazzle library is called through the C header `dz` writes for it |
| Status | Experimental | Experimental | 0.6, released in December 2026 |

## cpp2

cpp2 is Herb Sutter's experimental alternative syntax for C++, translated to C++ by `cppfront`. It aims to make C++ simpler and safer by default **while keeping C++'s meaning**: a cpp2 type is a C++ type, and cpp2 and ordinary C++ mix in one file.

That is also its limit. Keeping C++'s meaning keeps what comes with it: exceptions, the rule of five, moved-from objects left "valid but unspecified", templates checked only when they are used, and headers. Dazzle changes exactly those:

- **errors as values**, instead of exceptions;
- **three special members**, with moves and assignments generated, and moved-from values reset to their defaults;
- **generics checked where they are written**, so a mistake is reported once, in your code;
- **modules declared in a manifest**, with no headers and no include order;
- **private by default**, enforced;
- **no undefined behaviour in code without `unsafe`**, on one thread or many.

## Carbon

Carbon is an experimental successor to C++, started at Google, for very large C++ codebases. Its centre is deep **two-way use with C++**, templates and inheritance included, so that a codebase can move to it file by file. It has its own toolchain, built on LLVM, and plans a memory-safe subset.

Dazzle once aimed at something similar, by compiling to C++. It gave that up in 0.4. Where Dazzle code met a C++ library, it lived under C++'s rules, without the checks that make Dazzle safe, and compiling through C++ made every rebuild slow. It still imports C++ headers, but calls them through C wrappers it writes. [Why Dazzle compiles to C](/start/why-dazzle/#why-compile-to-c)

### What Dazzle's route gives

- **Fast rebuilds.** With TCC building the C, a one-function edit of a 4,000-line game rebuilds in about a quarter of a second.
- **Safety that doesn't stop at a library.** What crosses into a library is functions and plain data, which the manifest describes and the compiler checks.
- **It runs wherever C runs.** The C builds with the compiler a platform already has: clang, GCC, MSVC, or a console's or a microcontroller vendor's.
- **C libraries from source**, from a few lines of manifest, with no bindings.
- **It is usable now**, with a language server, a formatter, tests and benchmarks built in, and a complete game written in it. In the [benchmarks](/project/benchmarks/) it runs about as fast as C++.

### What Carbon's route gives

- **Full use of C++.** Carbon aims to use C++ templates generically and inherit from C++ classes. Dazzle uses only named template instances, and can't inherit from a C++ class.
- **Moving C++ code over.** Carbon is designed to move a very large C++ codebase one file at a time, and has a large team behind it.

## Which to choose

- **cpp2**, to modernise C++ code where it is, keeping C++'s meaning.
- **Carbon**, to move a very large C++ codebase step by step, with deep two-way use of C++, once it is ready.
- **Dazzle**, for a safe language that fixes C++'s defaults, builds fast, uses C libraries directly, and that you can use today.

## Read next

[Dazzle vs C++](/compare/cpp/) · [C and C++ libraries](/tour/cpp-interop/) · [Why Dazzle](/start/why-dazzle/)
