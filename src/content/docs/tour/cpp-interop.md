---
title: C interop
description: How Dazzle uses C libraries straight from their source, and why. dz builds the library from a short manifest recipe or its own CMake project, and libclang turns its header into a Dazzle module, with no bindings.
---

A C library compiled from **source** is built by `dz` from a few lines of manifest, and its header is read by libclang. Its functions, structs, unions, enums, macros and constants then become an ordinary Dazzle module. There is no binding generator to run, no wrapper to maintain, and no build system to write: a small library is compiled straight from its sources, and a large one with a CMake build of its own is built by its CMake.

Dazzle's foreign interface is C's. A C++ library is reached through its C API, as it is from Odin or Zig: most libraries have one, and those that do not usually have a maintained C wrapper, such as cimgui for Dear ImGui. [Why C and Cranelift, not C++](/start/why-dazzle/#why-compile-to-c) explains the choice.

## A recipe

raylib, fetched with git and named once in the manifest:

```toml
[dependencies]
rl = { cpp = "raylib" }                  # the name code uses: rl::InitWindow(…)

[cpp.libs.raylib]
git          = "https://github.com/raysan5/raylib"   # fetched, pinned in dazzle.lock
version      = "6.0"
root         = "src"                     # or a folder of your own, without `git`
sources      = ["*.c"]
include_dirs = ["."]
import       = ["raylib.h"]
```

and then used like any Dazzle module:

```dz
fn main() {
    rl::InitWindow(800, 450, "Dazzle + raylib")
    defer rl::CloseWindow()
    rl::SetTargetFPS(60)

    while !rl::WindowShouldClose() {
        rl::BeginDrawing()
        rl::ClearBackground(rl::RAYWHITE)          // a `#define`, typed as clang types it
        rl::DrawText("Hello from Dazzle", 190, 200, 40, rl::DARKGRAY)
        rl::EndDrawing()
    }
}
```

`dz` compiles raylib's sources with the same compiler as the program, and the module key, `rl`, is the name every file uses for it.

## What maps

Functions, structs, unions, enums, array members and bit-fields, callbacks, `#define` constants, and types a header only declares (as opaque handles). A type is one type whichever header declares it, so a handle from one library passes to another that only names it.

A variadic function of `printf`'s kind, such as `SDL_Log`, takes one text where its format was, and the call passes it after a `"%s"`, so a `%` in it is printed rather than read as a specifier: pass it `format!("{} fps", fps)`. Formatting stays on the Dazzle side, where `format!` checks it as it compiles.

Not imported yet: other variadic functions, and function-like macros.

## Which calls are safe

Importing a header only teaches the compiler what exists. Whether a call into it is safe depends on what it can be handed:

- **A function that takes only values is safe to call**: numbers, enums, a C string, a callback, a handle, or a struct with no pointer inside. It cannot be handed a pointer to Dazzle memory to keep. Most of raylib is like this.
- **A function that takes a pointer** is `unsafe` to call until the recipe vouches for the library with **`keeps`**. C could keep the pointer after the call, and nothing in Dazzle would notice when what it points at drops.
- **With `keeps`, every such function is safe to call except the ones it lists**, which keep a pointer past the call and stay `unsafe`. `keeps = []` says none do; miniaudio's recipe lists `ma_device_init`, whose audio thread keeps the device it is given.

The claim is made once, in the manifest, where `grep` finds it, rather than with an `unsafe` at every call. [Safety](/tour/safety/) has the rest of what safe code promises.

## Bigger libraries

The repository's examples use larger libraries the same way, each built before the program, with nothing prebuilt:

- [**raylib**](https://github.com/dazzle-lang/Dazzle/tree/master/examples/raylib): the recipe names its source folder, its `.c` files, its defines and the system libraries it links on each platform.
- **A single-header library**, such as stb, RGFW or sokol, needs only `header = "RGFW.h"`: `dz` writes the one translation unit that compiles its implementation.
- [**SDL3**](https://github.com/dazzle-lang/Dazzle/tree/master/examples/sdl3) has a CMake build of its own, so its recipe names that instead. `dz` configures, builds and installs it as a static library with the program's own compilers, and rebuilds it only when something under it changes:

```toml
[cpp.libs.sdl3]
cmake   = "vendor/SDL"                     # a folder with a CMakeLists.txt
options = { SDL_TEST_LIBRARY = false }
import  = ["SDL3/SDL.h"]
```

- [**Box2D**](https://github.com/dazzle-lang/Dazzle/tree/master/examples/box2d) and [**miniaudio**](https://github.com/dazzle-lang/Dazzle/tree/master/examples/miniaudio) are C as well, and are used the same way.

## Why it works this way

**Why from source?** A prebuilt library has to match your compiler, its flags and your platform, and a binding layer has to be regenerated and kept in step with every release of the library. Building from source with the program's own compiler removes both problems, and it works the same on a desktop, a console SDK or an embedded toolchain.

**Why libclang?** A header can only be fully understood by a compiler: macros, `#if` branches, platform defines. So Dazzle asks one. libclang reads the header with exactly the flags, include paths and defines the program is compiled with, so what Dazzle checks against is what the C compiler will compile against.

**Why C and not C++?** Calling C++ directly would put Dazzle code under C++'s rules at every call into the library, with no ties and no memory placement there, and compiling to C++ made every build slow. A C API is functions and plain data: a narrow boundary that a recipe describes and the compiler can check.

**The cost:** `dz` needs libclang to read headers, and a library is compiled from source the first time it is built.

## The other direction

`#[export(c)]` gives a Dazzle function a C name, with no mangling, so a C program, or anything that calls C, can call into Dazzle. The generated code carries `#line` directives so gdb, the Visual Studio debugger and profilers show your `.dz` source.

## Requirements

`dz` needs libclang to read headers, and CMake only for a library whose recipe names its CMake project; see [Install](/start/install/). The compiler that builds your program also builds the libraries.

## In the specification

[§15](/spec/15-c-interoperability/): what maps and how, and what changes as C++ header import goes.
