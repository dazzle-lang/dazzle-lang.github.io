---
pagefind: false
title: Dazzle vs Zig
description: Dazzle compared with Zig. Both avoid hidden control flow, treat errors as values and build C from source, but Dazzle has destructors, traits, private fields, memory placed by the compiler, and references checked at compile time.
---

Zig and Dazzle agree on a lot: no hidden control flow, no exceptions, no garbage collector, and C libraries built from source. They disagree on two things: who decides where memory comes from, and how much abstraction a systems language should have.

In short:

- **Zig** makes memory explicit: a function that allocates is handed an allocator, and you free what it gives you. A dangling pointer is a bug you find at run time.
- **Dazzle** decides where memory comes from for you, frees it with destructors, and makes a dangling reference a compile error.
- **Zig** keeps the language small, with `comptime` as its one tool for generic code. **Dazzle** has traits, generics, destructors and private fields.

## What they share

- **No garbage collector and no hidden control flow.**
- **Errors are values**, marked on the signature: Zig's `!T` and `try`, Dazzle's `!->` and `or`.
- **`defer`.**
- **C libraries built from source.** Zig builds C with its own toolchain. `dz` builds it from a few lines in the manifest, with the same C compiler that builds the program.
- **C as the foreign interface.** Both call C directly. Dazzle also imports a C++ header, through C wrappers it writes.
- **Branches on types at compile time**, with the unused branch left out.

## Where they differ

| | Zig | Dazzle |
|---|---|---|
| Allocation | **Explicit**: a function that allocates takes an `Allocator` | **Chosen by the compiler**: the function's region when that is safe, otherwise the heap. No code names an allocator, and `dz placements` shows where each allocation went and why |
| Safety | Checks for illegal behaviour in Debug and ReleaseSafe builds, and none in ReleaseFast; a dangling pointer is not a compile error | **No undefined behaviour in code without `unsafe`**, in every build: using a reference after a call may have freed or moved its memory is a compile error, and every index is checked |
| Cleanup | By hand, with `defer` and `errdefer` | **Destructors**: `drop` runs when a value goes out of scope; `defer` is there for the rest |
| Copies and moves | Plain memory copies | Plain data copies; everything else moves, checked, and is copied only by `a.clone()` |
| Encapsulation | Struct fields are always public | Fields are **private by default**, enforced |
| Interfaces | Conventions, `anytype`, and vtables written by hand | **Traits**, with static or dynamic dispatch |
| Generics | `comptime` parameters, checked at each use | Generics **checked where they are written**, against their bounds |
| Metaprogramming | `comptime`: ordinary Zig run at compile time | Declarative macros, reflection, and type queries at compile time |
| Error payloads | An error set: a name, with no message | An `Error`: a code, a message and a source location, in 40 bytes |
| Operator overloading | None | Through traits (`Add`, `Mul`, …) |
| Inheritance | None | Single struct inheritance, opt-in |
| Backends | Its own, and LLVM | Cranelift for debug builds, and C, built by any C compiler (clang, GCC, MSVC, TCC) |
| Maturity | Before 1.0, and widely used | 0.6, released in December 2026 |

## The difference in one sentence

Zig removes abstractions so that nothing is hidden. Dazzle keeps the abstractions that large programs rely on, destructors, private fields, traits and inheritance, and makes each one visible where it happens.

## Choose Zig if

- you want a small language, with `comptime` as its one tool for generic code;
- you want to choose the allocator for every allocation yourself;
- you want Zig's own code generation and its cross-compilation.

## Choose Dazzle if

- you want destructors and enforced private fields, not only `defer` and conventions;
- you want a dangling reference to be a compile error, in every build;
- you want generic code checked once, where it is written.

## Read next

[Ownership](/tour/ownership/) · [Where memory comes from](/tour/memory-placement/) · [Dazzle vs Carbon and cpp2](/compare/carbon-cpp2/)
