---
title: Why Dazzle
description: What Dazzle is for, what makes it different from C++, Rust and Zig, what it costs, and why it compiles to C.
---

Dazzle is a systems language for games, engines and tools: code where you care when memory is allocated and freed, and how long a rebuild takes. It gives you the control of C++, and a program with no `unsafe` code in it never reads freed memory.

In short:

- **Ownership, as in C++.** Memory is freed at a known point, when the value that owns it goes away. There is no garbage collector.
- **References without lifetimes.** References work like C++'s, and the compiler refuses the one bug they must never have: being used after their memory was freed or moved.
- **No allocator.** You never pass one around or name one. The compiler decides where each value's memory comes from.
- **C libraries from their headers**, with no bindings to write.

This page goes through each, then what they cost.

## Ownership

A value that owns memory, such as a list or a string, frees it when it goes out of scope. It moves when you give it away, and a copy is written out:

```dz
let kept = names                // moves: `names` can't be used again
let copy = kept.clone()         // a copy is always written out
```

Numbers and other plain data copy as they do in C. A type that owns something needs at most three special members, a constructor, `drop` and `clone`, where C++ has five. [Ownership](/tour/ownership/)

## References without lifetimes

Two references may point at the same value, even while one of them changes it. C++ allows this, and game code relies on it. Rust doesn't:

```dz
let reader = &player
let writer = &mut player
writer.hp = 5
println!("{}", reader.hp)       // prints 5
```

What Dazzle refuses is a reference used after the memory it points at was freed or moved, such as a reference into a list that has since grown. The compiler knows which calls may do that because each function says so in its first line. `push` says it may move the list's items:

```dz
pub fn push(&mut self, v: T) kills self@items
```

Your own functions say it too, and `dz fix` writes it for you. A reference can't be stored in a struct, only kept in a local, a parameter or a return value. That is why Dazzle needs no lifetime annotations. [References](/tour/references/)

## No allocator

You write `List<i32>()` and the compiler decides where its memory comes from. Most values go in a **region**, memory that belongs to one function call and is freed all at once when the call returns. That is much cheaper than freeing each value on its own. The heap is used only when the compiler can't prove a region safe, and `dz placements` shows every choice and why. [Where memory comes from](/tour/memory-placement/)

## The rest

- **Threads.** `parallel` runs a loop, or several calls, on every core, and the compiler checks that while one thread writes something, no other touches it. [Threads](/tour/threads/)
- **Errors as values.** A function that can fail says so in its signature, and one `or` clause handles errors and missing values alike. There are no exceptions. [Errors](/tour/errors/)
- **Generics checked where they are written**, so a mistake is reported in your code, not deep inside a template. [Types and generics](/tour/types-and-generics/)
- **A compiler that helps.** Every error has a stable code, `dz explain` explains it, and `dz fix` applies the fixes the compiler is sure of. [Tools](/tour/tooling/)

<span id="what-it-is-not"></span>

## What it costs

Each of these is a choice, made on purpose:

- **No references in structs.** A struct can't keep references into other data, as a Rust struct with a lifetime can. You keep indices or copies instead.
- **Longer signatures.** A function that may free or move memory says so, and so does every function that calls it. `dz fix` writes these clauses for you, but they are there to read.
- **Checks at run time.** Every index and every integer division is checked, release builds included.
- **Some optimisation lost.** References may point at the same value, so the C compiler can't assume they don't. Rust can, and sometimes generates faster code because of it.
- **Trust in a few places.** The standard library's containers are written with `unsafe` code, and the compiler trusts what they say about themselves. The C libraries you call keep their own rules.
- **It is young.** Dazzle is at 0.6 and still changing, its standard library is small, and it runs on Windows, Linux and macOS for now. [Where Dazzle stands](/project/status/)

[Safety](/tour/safety/) lists exactly where the promise ends.

## Who it is for

- **Game and engine developers.** Start from [Breakout](https://github.com/dazzle-lang/Dazzle/tree/master/examples/breakout) on raylib, or the [SDL3 scene](https://github.com/dazzle-lang/Dazzle/tree/master/examples/sdl3).
- **Authors of native tools**, who want cleanup at a known point and their existing C libraries.
- **Teams with C or C++ code**, which Dazzle calls through its headers.
- **Embedded developers**, later: builds with no heap and no operating system are planned, not built yet.

<span id="why-compile-to-c"></span>

## Why it compiles to C

Dazzle compiled to C++ until 0.3, so that it could use C++ libraries directly. On a large program, that made every rebuild wait on a C++ compiler. And where Dazzle code met a C++ library, it lived under C++'s rules, without the checks that make Dazzle worth using.

So from 0.4, Dazzle compiles to C. It still imports C++ headers, through C wrappers `dz` writes. A one-function edit of a 4,000-line game, rebuilt:

| Build | Rebuild | Peak memory |
|---|---|---|
| 0.3, through C++ and clang++ | 883 ms | 162 MB |
| 0.4, through C and clang | 511 ms | 124 MB |
| 0.4, through C and TCC | 263 ms | 103 MB |

The C builds with any C compiler: clang, GCC, MSVC, or TCC, which a release carries on Linux and Windows.

Since then there is a second backend, **Cranelift**, which makes the builds you work with. It generates the machine code inside `dz` itself, with no C written and no C compiler run on your program, and what it makes runs faster than TCC's. [`dz dev`](/tour/tooling/#new-code-in-a-running-program) puts it in a program as it runs. C stays for release builds, where an optimising compiler is worth the wait, and for what Cranelift can't build. [D-0145](https://github.com/dazzle-lang/Dazzle/blob/master/docs/decisions/D-0145-c-is-the-foreign-interface-and.md) has the full reasoning.

## Next

[Start the tour](/tour/overview/) · [Install Dazzle](/start/install/) · [Benchmarks](/project/benchmarks/)
