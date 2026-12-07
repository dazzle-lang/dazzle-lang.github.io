---
pagefind: false
title: Dazzle vs C++
description: Dazzle compared with C++ for C++ programmers. What changes (three special members, no exceptions, definition-checked generics, manifests instead of headers, C as the foreign interface) and what stays.
---

Dazzle is meant for the places C++ is used: games and engines, tools, real-time and embedded code. It keeps what C++ is chosen for, control, zero-cost abstraction and deterministic destruction, and changes how you write it. Its backends are C and Cranelift, not C++, and it calls libraries through C: compiling to C++ made builds slow, and Dazzle code under C++'s rules at a C++ library would lose its safety there. [Why C and Cranelift, not C++](/start/why-dazzle/#why-compile-to-c).

## What stays

- **The machine model.** Values, pointers, stack and heap, structs laid out as C lays them out. No garbage collector and no runtime beyond a small shim.
- **RAII.** Destructors run deterministically at the end of scope, in reverse order.
- **Your C libraries.** Dazzle calls C directly from its headers, and builds the library from source. A C++ library is used from its header too, through C wrappers `dz` writes. See [C and C++ interop](/tour/cpp-interop/).
- **Your debugger.** gdb, Visual Studio and profilers show your `.dz` source through `#line` directives.

## What changes

| C++ | Dazzle |
|---|---|
| The rule of five: destructor, copy and move constructors, copy and move assignment | **Three members**: a constructor, `drop` and `clone`. Moves and assignments are generated; plain data copies, everything else moves, and a copy is written `a.clone()`. |
| A moved-from object is "valid but unspecified" | A moved-from value is **reset to its defaults**, and using it again is a compile error |
| Uninitialised variables are allowed | **Every value is initialised**: fields have defaults |
| A `push_back` silently dangles every pointer and iterator into the vector | **Checked**: a function's `kills` clause says what a call may move, and a reference used after it is a compile error |
| `new` and `delete`, or an allocator passed by hand | **Placed by the compiler**: a scope's region when it can prove that safe, otherwise the heap; ordinary code names no allocator |
| Exceptions, or error codes nobody checks | **Errors as values**: `!->` on the signature, one `or` clause to handle it, and an unhandled failure is a compile error |
| Templates checked at instantiation, with long error traces | **Generics checked at the definition**, against their bounds, then monomorphized by Dazzle |
| Variadic templates, `Ts...` and `f(g(args)...)` | **[Type parameter packs](/tour/types-and-generics/#any-number-of-types-packs)**, `<..T>` and `f(..g(args))`, checked at the definition like any generic |
| Headers, include order, the preprocessor | **Modules**: a `dazzle.toml` per module, no headers, declaration order irrelevant |
| `public` by convention, `struct` members public by default | **Private by default**, enforced by the compiler |
| Implicit numeric conversions | **None**: `as` casts you can see |
| Signed overflow, division by zero and oversized shifts are undefined | **Defined**: overflow wraps, division by zero panics, a shift count is taken modulo the width |
| Undefined behaviour anywhere a rule is broken | **None in code without `unsafe`**, data races included |
| Function overloading and ADL | **One name, one symbol** |
| Implicit constructors and conversion operators, anywhere | A type opts in with `impl ImplicitAs<T>`, and it converts **only when passed as an argument**, at most once |
| `->` and `.` | `.` reaches through pointers on its own |
| Raw pointer use anywhere | Reading or writing through a raw pointer happens in **`unsafe`** |
| CMake, or another build system | `dz build`, and C libraries built from a manifest recipe, or by their own CMake |
| A rebuild that waits on the C++ compiler | **A C backend** any C compiler builds: with TCC, a one-function edit of a 4,000-line game rebuilds in about a quarter of a second; a **Cranelift backend** with a JIT is planned |

## The same idea, side by side

A resource-owning type in C++ needs a destructor, and then the rule of five to make copies and moves correct:

```cpp
struct Image {
    uint32_t width = 0, height = 0;
    uint8_t* pixels = nullptr;

    Image(uint32_t w, uint32_t h);
    ~Image();
    Image(const Image&);
    Image& operator=(const Image&);
    Image(Image&&) noexcept;
    Image& operator=(Image&&) noexcept;
};
```

In Dazzle the struct says it owns the pointer, and writes only what is specific to it:

```dz
struct Image {
    pub width:  u32
    pub height: u32
    m_pixels:   own ^mut u8

    Image(width: u32, height: u32) { ... }
}

impl Drop for Image { fn drop(&mut self) { ... } }
impl Clone for Image { fn clone(&mut self, other: &Self) { ... } }   // or leave it move-only
```

Forget the `drop` and it is a compile error (`DZ0412`). The [ownership tour](/tour/ownership/) has the whole example.

## Next to a C++ codebase

Dazzle meets C++ code through C: a C++ library's header is imported, and its classes and functions are called through C wrappers `dz` writes, and a Dazzle function marked `#[export(c)]` (not built yet) will have a plain C name. That is a narrower boundary than calling C++ directly, and a deliberate one: what crosses it is functions and plain data, which a recipe describes and the compiler checks. Building a module straight to a static or shared library is declared in the manifest but not built yet.

## When to stay with C++

- You need a mature, stable language today: Dazzle is [young](/project/status/) and still changing.
- You need C++ templates used generically, or Dazzle types inheriting from C++ classes: Dazzle takes named template instances and calls C++ classes through C.
- You rely on exceptions crossing your code.

## Read next

[Why Dazzle](/start/why-dazzle/) · [Errors as values](/tour/errors/) · [Dazzle vs Carbon and cpp2](/compare/carbon-cpp2/)
