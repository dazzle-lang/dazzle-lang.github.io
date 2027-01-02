---
pagefind: false
title: Dazzle vs C++
description: Dazzle compared with C++, for C++ programmers. What stays (control, destructors, C libraries, your debugger) and what changes (three special members, no exceptions, generics checked where they are written, no headers, no undefined behaviour outside unsafe).
---

Dazzle is meant for the places C++ is used: games and engines, tools, and real-time code. It keeps what people choose C++ for, control over memory and destructors that run at a known point, and changes how you write it.

In short:

- **What stays:** the machine model, destructors at the end of a scope, your C libraries, and your debugger.
- **What changes:** three special members instead of five, errors as values instead of exceptions, generics checked where they are written, modules instead of headers, and no undefined behaviour in code without `unsafe`.
- **The cost:** a young language with a small standard library, and a boundary with C++ code that goes through C.

## What stays

- **The machine model.** Values, pointers, the stack and the heap, and structs laid out as C lays them out. No garbage collector, and no runtime beyond a small one written in C.
- **Destructors.** A value is cleaned up when its scope ends, in reverse order, as in C++.
- **Your C libraries.** Dazzle calls C straight from its headers, and builds the library from source. A C++ library is used from its header too, through C wrappers `dz` writes. [C and C++ libraries](/tour/cpp-interop/)
- **Your debugger.** gdb, Visual Studio and profilers show your `.dz` source, not the generated C.

## What changes

| C++ | Dazzle |
|---|---|
| The rule of five: destructor, copy and move constructors, copy and move assignment | **Three members**: a constructor, `drop` and `clone`. Moves and assignments are generated. Plain data copies, everything else moves, and a copy is written `a.clone()` |
| A moved-from object is "valid but unspecified" | A moved-from value is **reset to its defaults**, and using it again is a compile error |
| Uninitialised variables are allowed | **Every value starts initialised**: fields have defaults |
| `push_back` can leave every pointer and iterator into the vector dangling | **Checked**: a function's `kills` clause says what a call may move, and using a reference after it is a compile error |
| `new` and `delete`, or an allocator passed by hand | **Chosen by the compiler**: the function's region when that is safe, otherwise the heap. No code names an allocator |
| Exceptions, or error codes nobody checks | **Errors as values**: `!->` on the signature, and one `or` clause to handle it. Ignoring a failure is a compile error |
| Templates checked when they are used, with long error traces | **Generics checked where they are written**, against their bounds |
| Variadic templates, `Ts...` and `f(g(args)...)` | **[Type parameter packs](/tour/types-and-generics/#any-number-of-types-packs)**, `<..T>` and `f(..g(args))`, checked like any generic |
| Headers, include order and the preprocessor | **Modules**: a `dazzle.toml` per module, no headers, and declaration order doesn't matter |
| Struct members public by default | **Private by default**, enforced by the compiler |
| Implicit numeric conversions | **None**: conversions are written with `as` |
| Signed overflow, division by zero and oversized shifts are undefined | **Defined**: overflow panics in a debug build and wraps in a release one, division by zero panics, and a shift's count is taken modulo the type's width |
| Undefined behaviour anywhere a rule is broken | **None in code without `unsafe`**, data races included |
| Function overloading and argument-dependent lookup | **One name, one function** |
| Implicit constructors and conversion operators | A conversion is written, `x as T`, which a type defines with `impl As<T>`. One that also has `impl ImplicitAs<T>` converts on its own **only when passed as an argument**, at most once |
| `->` and `.` | `.` reaches through pointers on its own |
| Raw pointers used anywhere | Reading or writing through a raw pointer happens in **`unsafe`** |
| CMake, or another build system | `dz build`, with C libraries built from a few lines in the manifest, or by their own CMake |

## The same type, side by side

A C++ type that owns memory needs a destructor, and then the rule of five to make copies and moves correct:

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

In Dazzle, the struct says it owns the pointer with `own`, and writes only what is specific to it:

```dz
struct Image {
    pub width:  u32
    pub height: u32
    m_pixels:   own ^mut u8

    Image(width: u32, height: u32) { ... }
}

impl Drop for Image { fn drop(&mut self) { ... } }
impl Clone for Image { fn clone(&mut self, other: &Self) { ... } }   // or leave it out: then Image only moves
```

Forget the `drop` and it is a compile error, `DZ0412`. [Ownership](/tour/ownership/) has the whole example.

## Next to a C++ codebase

Dazzle meets C++ through C. A C++ library's header is imported, and its classes and functions are called through C wrappers `dz` writes. That is a narrower boundary than calling C++ directly, and a deliberate one: Dazzle code never runs under C++'s rules, so its checks hold up to the call. [Why Dazzle compiles to C](/start/why-dazzle/#why-compile-to-c)

The other direction goes through C too. A module can build into a static or shared library, with a C header for its functions marked `#[export]`, which a C or C++ program includes and links like any C library. [Calling Dazzle from C](/tour/cpp-interop/#calling-dazzle-from-c)

## When to stay with C++

- You need a mature, stable language today. Dazzle is [young](/project/status/) and still changing.
- You need C++ templates used generically, or Dazzle types inheriting from C++ classes. Dazzle uses named template instances, and calls C++ classes through C.
- You need a library whose interface is C++ itself, with classes and templates. A Dazzle library's is C.
- You rely on exceptions crossing your code.

## Read next

[Bugs C++ lets through](/compare/cpp-bugs/) · [Why Dazzle](/start/why-dazzle/) · [Dazzle vs Carbon and cpp2](/compare/carbon-cpp2/)
