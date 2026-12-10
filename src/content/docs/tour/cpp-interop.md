---
title: C and C++ interop
description: How Dazzle uses C and C++ libraries straight from their source, and why. dz builds the library from a short manifest recipe or its own CMake project, and libclang turns its header into a Dazzle module, with no bindings to write.
---

A C library compiled from **source** is built by `dz` from a few lines of manifest, and its header is read by libclang. Its functions, structs, unions, enums, macros and constants then become an ordinary Dazzle module. There is no binding generator to run, no wrapper to maintain, and no build system to write: a small library is compiled straight from its sources, and a large one with a CMake build of its own is built by its CMake.

Dazzle's foreign interface is C's. A C++ library is used from its own header all the same: `dz` writes a C wrapper over each of its functions and classes and compiles it once, and the program calls the wrappers. [C++ libraries](#c-libraries) shows how. [Why C and Cranelift, not C++](/start/why-dazzle/#why-compile-to-c) explains the choice.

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

Functions, structs, unions, enums, array members and bit-fields, callbacks, `#define` constants, `const` and `constexpr` variables (each of the type it is declared with, `shapes::LIMIT` an `i32`), global variables (each a `static` of its type, `shapes::counter += 1`, so a function touching one is `#[main_thread]`), and types a header only declares (as opaque handles). A type is one type whichever header declares it, so a handle from one library passes to another that only names it.

A member keeps what C and C++ say of it. A constant written to a bit-field must fit its width, as one written to an `i8` must. A `const` member is set by a literal and read-only after it. A member of a class packed to one byte has no address to take, as a bit-field has none, since it may sit at any address; it is read by value.

A C union records nothing about which member was written last, so reading a member that not every bit pattern is, a `bool`, an enum, a pointer, a function or a struct holding one, needs `unsafe`. A number member, or a number inside a struct member such as SDL's `ev.key.key`, is safe to read, and writing any member is safe.

A function pointer in a struct field, a parameter or a result may be null in C, so it is an optional, `(fn(i32))?`: a field a literal leaves out holds `none`, and calling one is written through `or` or `if let`, `(cfg.on_tick or return)(3)`. A Dazzle function is given where C wants one, `config.dataCallback = fill`. A loader's pointers, held in a global or named by a macro as OpenGL's `glClear` is, are plain functions, called as written. A typedef naming a function pointer's type, `PFNGLCLEARPROC`, names that optional. An address a loader hands back as `void*`, `SDL_GL_GetProcAddress`'s or `dlsym`'s, becomes a function through a cast in `unsafe`, `unsafe { p as (fn(i32) -> i32)? }`, `none` when it is null; `f as ^void` is a function's address.

`g[i]` on a C++ class calls its `operator[]`. One that is not `const` may grow the object, as `std::map`'s does, so a reference into `g` taken before it is not used after it; through a `&g`, the `const` one is called and several elements can be held at once.

A variadic function of `printf`'s kind, such as `SDL_Log`, takes one text where its format was, and the call passes it after a `"%s"`, so a `%` in it is printed rather than read as a specifier: pass it `format!("{} fps", fps)`. Formatting stays on the Dazzle side, where `format!` checks it as it compiles.

Not imported yet: other variadic functions and function-like macros, which `dz api` lists with the reason.

## Which calls are safe

Importing a header only teaches the compiler what exists. Whether a call into it is safe depends on what it can be handed:

- **A function that takes only values is safe to call**: numbers, enums, a C string, a callback, a handle, or a struct with no pointer inside. It cannot be handed a pointer to Dazzle memory to keep. Most of raylib is like this.
- **A function that takes a pointer** is `unsafe` to call until the recipe vouches for the library with **`keeps`**. C could keep the pointer after the call, and nothing in Dazzle would notice when what it points at drops.
- **With `keeps`, every such function is safe to call except the ones it lists**, which keep a pointer past the call and stay `unsafe`. `keeps = []` says none do; miniaudio's recipe lists `ma_device_init`, whose audio thread keeps the device it is given.

The claim is made once, in the manifest, where `grep` finds it, rather than with an `unsafe` at every call. [Safety](/tour/safety/) has the rest of what safe code promises.

What a header says is checked too, and a recipe can say what a header cannot:

- **`null` for a parameter marked `nonnull`** or `_Nonnull` is refused.
- **A result that points into a raw pointer argument**, `c::first_score(p) or return`, needs `unsafe`: `p` may be freed while the result is held.
- **`frees = ["free_person"]`** makes the handle given to `free_person` gone after the call, as a moved value is, so using it again is refused.
- **`spans = ["fill_n(out, n)"]`** turns a pointer and its length into one slice parameter, `c::fill_n(&mut xs, 1)`, so the two cannot disagree.
- **A callback may be called on any thread** the library starts, so a `#[main_thread]` function is refused as one. **`same_thread = ["glfwSetKeyCallback", "sapp_desc.frame_userdata_cb"]`** names the callbacks a library calls only on the thread that called it, by the function that takes one or the field that holds one; those may touch main-thread state.
- **`static_text = ["glGetString", "SDL_GetPlatform"]`** names the functions whose text lives as long as the program: each returns a `const &str`, which may be kept and returned with no copy. Text a library overwrites, as `SDL_GetError`'s, is left out and stays a `^cstr`, copied into a `String`.

## Bigger libraries

The repository's examples use larger libraries the same way, each built before the program, with nothing prebuilt:

- [**raylib**](https://github.com/dazzle-lang/Dazzle/tree/master/examples/raylib): the recipe names its source folder, its `.c` files, its defines and the system libraries it links on each platform.
- **A single-header library**, such as stb, RGFW or sokol, needs only `header = "RGFW.h"`: `dz` writes the one translation unit that compiles its implementation. Several that depend on each other, as sokol's do, are a list in the order they are included, `header = ["sokol_gfx.h", "util/sokol_gl.h"]`.
- [**SDL3**](https://github.com/dazzle-lang/Dazzle/tree/master/examples/sdl3) has a CMake build of its own, so its recipe names that instead. `dz` configures, builds and installs it as a static library with the program's own compilers, and rebuilds it only when something under it changes. A first build of SDL takes minutes; `dz fetch` builds every library a project uses, and nothing else, so that can be done ahead of the first `dz check` or `dz run`:

```toml
[cpp.libs.sdl3]
cmake   = "vendor/SDL"                     # a folder with a CMakeLists.txt
options = { SDL_TEST_LIBRARY = false }
import  = ["SDL3/SDL.h"]
```

- [**Box2D**](https://github.com/dazzle-lang/Dazzle/tree/master/examples/box2d) and [**miniaudio**](https://github.com/dazzle-lang/Dazzle/tree/master/examples/miniaudio) are C as well, and are used the same way.

## C++ libraries

A C++ header is imported as a C one is, and its classes, methods, constructors, overloads and default arguments are used as C++ writes them. A class's `static` functions and constants are named through it, as a Dazzle type's associated ones are, and so are the types it declares inside it: `Buffer::alive()`, `Buffer::MAX`, `Buffer::Mode::Write`. Its operators are Dazzle's operator traits ([§11.2](/spec/11-operators/#112-operator-overloading)), so `a + b`, `a == b` and `grid[i]` on C++ classes call `operator+`, `operator==` and `operator[]`. A class has its public bases' methods and fields, a template's instance among them, and a `&Square` is passed where a `&Shape` is wanted, the pointer moved as C++ moves it, so a second base of several is reached correctly. Where a method has a `const` overload and one that is not, the receiver chooses, as in C++: a `let mut` or `&mut` calls the one that writes. The [Jolt example](https://github.com/dazzle-lang/Dazzle/tree/master/examples/jolt) drops a ball on a floor with Jolt Physics, built by its own CMake, and prints where it comes to rest:

```dz
let ball = system.GetBodyInterface().CreateAndAddBody(&ball_at, JPH::EActivation::Activate)
system.GetBodyInterface().SetLinearVelocity(&ball, JPH::Vec3(0.0, -5.0, 0.0))
let at = system.GetBodyInterface().GetCenterOfMassPosition(&ball)
println!("y {:.2}", at.GetY())
```

The [SDL3 example](https://github.com/dazzle-lang/Dazzle/tree/master/examples/sdl3)'s Dear ImGui panel names ImGui's namespace in the manifest, `imgui = { cpp = "imgui", namespaces = ["ImGui"] }`, and then writes:

```dz
ImGui::Begin("Scene")
ImGui::Text(format!("{} fps, drawn by Dazzle", fps.round() as i32))
if ImGui::CollapsingHeader("Time", imgui::ImGuiTreeNodeFlags_DefaultOpen) {
    ImGui::Checkbox("Paused (Space)", &mut s.paused)
    ImGui::SliderFloat("Speed", &mut s.speed, 0, 4, "%.2fx")
}
ImGui::End()
```

Dazzle's output is C, which cannot read a C++ header, so `dz` writes an `extern "C"` function over each function, method and constructor the header declares, and compiles them with the C++ compiler that goes with the C one (`clang++` for `clang`). The C program calls those wrappers.

- **The whole header is wrapped, once.** The wrappers are kept in a per-user cache, so the first build of ImGui compiles them all, in parallel, and calling a function the program never called before, such as `ImGui::Button`, compiles nothing. Another project using the same library reuses them.
- **A class is a value.** Its C side is a struct of the same size and layout, so it sits in a field or a `List` and its public fields are read without a call. Only a class C++ calls trivially copyable is moved by copying its bytes. Any other, one with a vtable, a copy or move constructor of its own, or one that keeps its own address, is kept on the heap, and moving it moves the pointer, so the object stays where its constructor built it. A program does not see the difference, and a reference C++ returns to one, `system.GetBodyInterface()`, is used as any other.
- **A class with a destructor is move-only**, and Dazzle runs the destructor when it drops it, so a C++ resource is freed once, like any Dazzle one. A class kept on the heap is move-only too: `=` moves it, and copying is whatever the class's own methods offer.
- **Templates** are named by the instances a project wants, `"shapes::Pair<int>" = "IntPair"` under `[cpp.instantiate]`, and each is an ordinary type, which a class's `Pair<int>` field is too. A function template's instance is named the same way, `"shapes::biggest<int>" = "biggest_i32"`, and is a function; a member function template's, `"shapes::Scaler::scaled<int>" = "scaled_i32"`, is a method of its class, `scaler.scaled_i32(5)`.
- **C++'s standard library stays in C++.** A function, method or field that takes or returns a `std::string`, a `std::vector` or another standard library type is left out of the import, and a program that names it is told why. A `std::string` owns memory only its destructor frees, which neither Dazzle's placement nor its ties could follow, and turning one into a `String` would copy on every call. Three things cross, because none of them owns anything: a `std::string_view` parameter takes a `str` or a `String`, a `std::span<const T>` parameter takes a slice, neither copied, and a `std::string*` is a handle you hold and pass back, written `lib::std::string`, as is a pointer to a template's instance, `std::vector<int>*` written `lib::std::vector<i32>`. The rest is reached through a few lines of C++ of your own, listed in the recipe's `sources`, which take and give back only those. The error's help writes their declarations for you to start from ([§15.6](/spec/15-c-interoperability/#156-how-a-c-header-is-reached)):

  ```cpp
  // for `std::string greet(const std::string& who)`: a header the recipe imports,
  // and a .cpp in its `sources` that does the conversion
  namespace shim {
  std::string* greet(std::string_view who);
  const char* c_str(const std::string* s);
  void destroy(std::string* s);
  }
  ```

- **A C++ exception is a panic.** One that reaches Dazzle from a library ends the program as any bug does, naming the C++ function, what it threw and the Dazzle line that called it: ``panic: C++ exception from `thrower::Gauge::read`: over the limit``. A destructor or a default constructor that throws is a panic too, naming it, with no line, since no call to it is written. It costs nothing where nothing throws.
- **A literal of a C++ class gives what C++'s `T{}` would.** A field it leaves out holds the member's initialiser, so `WithDefaults{ used: 1 }` of `struct WithDefaults { int cap = 16; int used = 0; }` has `cap` 16; only a member with no initialiser starts at zero.
- **A C++ class that a literal cannot build is made by a constructor**, `imgui::ImVec2(16, 16)`, and its literal is refused: one with virtual functions, a constructor of its own, a private or protected data member, or a member or base that is itself made only by a constructor. A literal would leave out its vtable, skip what the constructor does or write what C++ keeps private. One with no constructor written has the default one C++ gives it, `shapes::Poly()`. A declaration with no value, `let p: shapes::Poly`, a struct field left to its default and the new elements of `List::resize` are made by the default constructor too, as `T()` makes them in C++; a class with none, an abstract one among them, has no default and must be given a value. A class with a reference member is made only by a constructor, and the member is not a field.
- **A Dazzle struct does not inherit a C++ class.** A library that calls back through virtual functions, as Jolt's `ContactListener` does, is given a class written in a little C++ of your own that forwards each to a Dazzle function and the state you hand it. When a struct names a C++ class as its base, the error writes that class for you to start from, and the [Jolt example](https://github.com/dazzle-lang/Dazzle/tree/master/examples/jolt) counts contacts this way.

What crosses a wrapper is what crosses any C call, so the [rules for which calls are safe](#which-calls-are-safe) are the same, and `keeps` vouches for a C++ library as it does for a C one.

## Why it works this way

**Why from source?** A prebuilt library has to match your compiler, its flags and your platform, and a binding layer has to be regenerated and kept in step with every release of the library. Building from source with the program's own compiler removes both problems, and it works the same on a desktop, a console SDK or an embedded toolchain.

**Why libclang?** A header can only be fully understood by a compiler: macros, `#if` branches, platform defines. So Dazzle asks one. libclang reads the header with exactly the flags, include paths and defines the program is compiled with, so what Dazzle checks against is what the C compiler will compile against.

**Why C, even for C++?** Compiling Dazzle to C++ made every build slow, and put Dazzle code under C++'s rules at every call into a C++ library, with no ties and no memory placement there. Through C wrappers, Dazzle code stays Dazzle code: a C++ library's boundary is functions and plain data, like a C library's, which a recipe describes and the compiler can check. The wrappers are compiled once, not on every build.

**The cost:** `dz` needs libclang to read headers, a library is compiled from source the first time it is built, and a C++ library's wrappers are compiled the first time it is used.

## The other direction

`#[export(c)]`, not built yet, will give a Dazzle function a C name, with no mangling, so a C or C++ program, or anything that calls C, can call into Dazzle. The generated code carries `#line` directives so gdb, the Visual Studio debugger and profilers show your `.dz` source.

## Requirements

`dz` needs libclang to read headers, and CMake only for a library whose recipe names its CMake project; see [Install](/start/install/). The compiler that builds your program also builds the libraries, and its C++ counterpart builds a C++ library's sources and wrappers.

## In the specification

[§15](/spec/15-c-interoperability/): what maps and how, and [§15.6](/spec/15-c-interoperability/#156-how-a-c-header-is-reached) how a C++ header is reached through C.
