---
title: C and C++ interop
description: How a Dazzle program calls a C or C++ library straight from its header, with no bindings to write, which of those calls are safe, and what the approach costs.
---

Dazzle compiles to C, so it can call a C library directly: you name the library's header in `dazzle.toml`, and its functions, structs and constants become a Dazzle module. C++ libraries work too, through small C functions that `dz` writes for you.

In short:

- There are no bindings to write or keep up to date. The compiler reads the header itself, with libclang.
- `dz` builds the library from its source, with the same C compiler as your program. A library can be fetched from git, at a commit `dazzle.lock` pins.
- A call is safe when C cannot keep a pointer to your memory. A call that hands C such a pointer is `unsafe`, until the library's recipe says which functions keep one.
- A C++ header is reached through `extern "C"` wrappers that `dz` generates and compiles once.

## Naming a header

Take a small C library of your own: a header, `tiny.h`, and its source, `tiny.c`. The header declares a few ordinary things:

```c
#define TINY_MAX 100
typedef struct Point { int x; int y; } Point;
int clamp(int v, int lo, int hi);
Point midpoint(Point a, Point b);
```

To use it, the manifest gets two entries. `[cpp.libs.tiny]` is the library's **recipe**: where its files are, which ones to compile, and which header Dazzle code should see. The line under `[dependencies]` gives that header a name in your code, here `c`. (The tables are called `cpp` for C and C++ alike.)

```toml
[dependencies]
c = { cpp = "tiny" }

[cpp.libs.tiny]
root         = "vendor/tiny"
sources      = ["tiny.c"]
include_dirs = ["."]
import       = ["tiny.h"]
```

Now the header's declarations are a module like any other:

```dz
println!("{}", c::clamp(150, 0, c::TINY_MAX))     // prints 100
let m = c::midpoint(c::Point{ x: 0, y: 0 }, c::Point{ x: 4, y: 6 })
println!("{} {}", m.x, m.y)                        // prints 2 3
```

`dz run` compiles `tiny.c`, reads `tiny.h`, and the generated C calls `clamp` as a C program would, with no wrapper in between. The same works for a header you did not write. The C library's own `string.h` needs no sources at all, only `import = ["string.h"]` in a recipe. Named `cstr` under `[dependencies]`, it gives:

```dz
println!("{}", cstr::strlen("hello"))      // prints 5
```

The header is named once, in the manifest, and never in a source file. Swapping one library for another means changing one table.

## How C types map

The compiler asks libclang what each declaration means, with the same include paths and defines the C compiler will use, so what Dazzle checks is what C compiles. Most C types have a direct Dazzle counterpart:

| C | Dazzle |
|---|---|
| `int`, `unsigned`, `float`, `double` | `i32`, `u32`, `f32`, `f64` |
| `size_t` | `usize` |
| `typedef float GLfloat;` | a name for the same type: `c::GLfloat` is `f32` |
| `struct Point` | a struct, its fields read by name: `m.x` |
| `enum Color` | an enum, `c::Color::GREEN`; each value is also a plain constant, `c::GREEN` |
| `#define TINY_MAX 100` | a constant |
| `const char*` | `^cstr`, C's string pointer; a string literal is passed as one |
| `int*`, `const int*` | `^mut i32`, `^i32`: Dazzle's raw pointers |
| a struct the header only declares | a **handle**: something you hold and pass back by pointer, but never look inside |
| a function pointer | an optional function, `(unsafe fn(i32) -> i32)?`: C's may be null, and is called in `unsafe` |

Text C returns is C's, so reading it as a Dazzle string, `c::color_name(c::Color::GREEN) as &str`, is `unsafe`: C may change or free it. A recipe can name the functions whose text lasts as long as the program, with `static_text`, and those return a Dazzle string directly.

What has no Dazzle form yet, such as a macro that takes arguments, is left out rather than guessed at. Naming one gives an error that says why, and `dz api` lists it.

## Which calls are safe

Reading a header only tells the compiler what exists. Whether a call is safe depends on what it hands to C.

A function that takes only values is always safe to call: numbers, enums, a struct with no pointer in it, or a handle. None of them can give C a pointer into your program's memory. `clamp` and `midpoint` are like this, and so is most of raylib.

A string is a pointer to its text, and C may keep it after the call. Text that lasts as long as the program, such as a literal, is always safe to pass. Text from a `String`, such as what `format!` makes, needs `unsafe` where it is passed, until the recipe says with `keeps` which functions keep a pointer.

A function that takes a pointer to your memory is different. C could keep that pointer after the call returns, and nothing would tell Dazzle when the memory it points at is freed. So by default the call is refused outside `unsafe`:

```text
error[DZ0528]: calling `fill` is unsafe
  │
7 │     c::fill(xs.ptr, 4, 1)
  │     ^^^^^^^^^^^^^^^^^^^^^ outside an `unsafe` block
  │
  = help: `fill` takes a pointer, and `[cpp.libs.tiny]` does not say which of the library's functions keep one past the call. Once you know, write `keeps = […]` in that recipe naming the ones that do, `keeps = []` if none do; or wrap this call in `unsafe { … }` (spec §15.2)
```

Usually you know the answer from the library's documentation, and you write it once in the recipe with `keeps`. `keeps = []` says no function keeps a pointer, and then every call is safe. A function listed in `keeps` stays `unsafe`: miniaudio's recipe lists `ma_device_init`, because its audio thread keeps using the device it is given.

The claim sits in one place, in the manifest, where a reviewer can find it, instead of an `unsafe` at every call.

A few more entries let the recipe say what a C header can't:

- **`frees`** names functions that free what they are given. After `c::bag_free(bag)`, using `bag` is an error, the same one as using a moved value:

  ```text
  error[DZ0401]: `bag` was freed and cannot be used again
    │
  3 │     c::bag_free(bag)
    │                 --- freed here
  4 │     c::bag_put(bag, 7)
    │                ^^^ used here after it was freed
  ```

  A pointer freed out of a field, or through a `&mut`, has to be replaced before the function ends, or the type's `drop` would free it again: `c::bag_free(self.bag)`, then `self.bag = null`.

- **`send`** names the library's types that may move to another thread, `send = ["SDL_AudioStream"]`. A struct that owns one can then be given to a thread, which it otherwise can't be, since most libraries tie a handle to the thread that made it.

- **`spans`** pairs a pointer with the count of items it points at. `spans = ["fill(out, n)", "sum(xs, n)"]` turns C's `fill(int *out, int n, int value)` and `sum(const int *xs, int n)` into functions that take one Dazzle slice, so the pointer and its length can't disagree:

  ```dz
  let mut xs: [4]i32
  c::fill(&mut xs, 3)
  println!("{}", c::sum(&xs))                // prints 12
  ```

  A slice longer than the C parameter can count, 200 items where it is an `int8_t`, is a panic, never a wrong length.

The compiler also checks what the header itself says. Passing `null` where the header marks a pointer `nonnull` is an error. A library's functions run on the main thread unless its recipe says they are `thread_safe`, since many, like raylib's and SDL's, must; [Threads](/tour/threads/) explains why.

A function pointer that came from C is called in `unsafe`, whatever its recipe says. A recipe vouches for the functions a header names, and nothing says which function a pointer holds. That is every OpenGL function a loader such as glad finds, so an OpenGL program keeps those calls in a few functions of its own. To vouch for one pointer once, instead of at each call, cast it: `unsafe { f as ^void as fn(i32) -> i32 }`.

It goes the other way too: a function of yours can be given to C as a callback. C may run it at any later moment, so it can't be one that frees or moves what a static holds (`DZ0568`): a reference into that static might be in use when C calls. Have the callback put what happened in a queue of plain values, and act on it from your own loop.

A struct the header packs, with `#pragma pack` for instance, is read, written and passed like any other, but nothing can refer to one of its members (`DZ0706`), since the member may be at an address its type doesn't allow. Copy it out first: `let size = header.size`.

### Unions with a tag

Many C libraries describe an event with a union and a number, the **tag**, that says which member is there. Reading the wrong member reads another's bytes, so C trusts you to look at the tag first. A recipe can say which values of the tag mean which member, with `tags`:

```toml
[cpp.libs.pad]
tags = { "PadEvent.type" = { key = ["PAD_KEY_DOWN", "PAD_KEY_UP"], motion = "PAD_MOTION" } }
```

Then a `switch` reads the union by the tag, with no `unsafe`, and only the member that is there has a name:

```dz
switch ev {
    case key(&k) { println!("key {} {}", k.code, k.down) }
    case motion(m) { println!("moved to {} {}", m.x, m.y) }
    case other(t) { println!("something else, {}", t) }
}
```

`other` is every value the recipe doesn't name, so an event a newer version of the library adds still has somewhere to go. Nothing is copied: `k` is a reference into the event, and it ends when the event is written over, by the next poll for instance. Writing the tag, or a member, takes `unsafe`, since a `switch` trusts them.

## Wrapping a library that hands out handles

Some libraries hand out handles and take them back: SDL's windows, ImGui's contexts, a physics world's bodies. Each library has its own rules for a handle's life: which call makes it, which frees it, and what you may do with it in between. A recipe can't list all of that, so a library like this gets a **binding**: a Dazzle module, written once, that wraps each handle in a struct that owns it. Programs use the binding, not the library.

```dz
pub struct Window {
    handle: own ^mut sdl::SDL_Window = null
}

impl Window {
    pub fn new(title: String, width: i32, height: i32) -> Window {
        return Window{ handle: unsafe { sdl::SDL_CreateWindow(title, width, height, 0) } }
    }

    pub fn show(&mut self) {
        sdl::SDL_ShowWindow(handle)
    }
}

impl Drop for Window {
    fn drop(&mut self) {
        sdl::SDL_DestroyWindow(handle)
    }
}
```

The `own` field says the struct frees the pointer, and its `drop` does. Taking ownership of a pointer C made is the one `unsafe` in the binding: that is where its author vouches for what the library does. The rest is safe. A `Window` has one owner, is destroyed once, and can't be used after. Your code passes `&mut window` to its own functions, and the binding's methods call SDL.

Passing the raw pointer through your own functions instead doesn't work, because a raw pointer says nothing of what it points at:

```text
error[DZ0436]: the ownership check cannot follow this: a raw pointer is passed to a function that kills through it
  │
7 │     start(h)
  │     ^^^^^^^^ not followed
  │
  = help: a raw pointer says nothing of what it points at, so the check cannot tell what this call ends; keep a C library's handle in a struct that owns it (an `own ^T` field, freed in its `drop`), call C from its methods, and pass the struct by `&mut` instead (spec §15.2); or put the call in `unsafe { … }` if you vouch for it
```

### Generating a binding

You don't have to write a binding from nothing. `dz bind` writes a first draft from the header your project already imports:

```sh
dz bind rl
```

That reads `rl = { cpp = "raylib" }` and writes a module to `bindings/rl`. Its `dazzle.toml` carries raylib's recipe, and its source has a function for every one of the header's, with the header's comment. For raylib that is 598 functions. Where the types show a call is safe, the function is a plain call: numbers, enums, structs of numbers, and text raylib doesn't keep.

```dz
/// Draw text (using default font)
///
/// The library's `DrawText`: `void DrawText(const char *text, int posX, int posY, int fontSize, Color color)`.
#[main_thread]
pub fn draw_text(text: &cstr, pos_x: i32, pos_y: i32, font_size: i32, color: Color) {
    native::DrawText(text, pos_x, pos_y, font_size, color_to_c(color))
}
```

A struct that is only a vector, two to four `float`s or `int`s named `x, y`, `x, y, z` or `x, y, z, w`, becomes `std`'s: raylib's `Vector2` is a `Vec2` and `Vector3` a `Vec3`, so every binding a program uses has the same vectors. `Color`, `Rectangle` and raylib's other structs of numbers become the binding's own types. Both are converted at each call, field by field, so the binding can give its own types methods and operators. Its constants, such as `RAYWHITE`, are the binding's too.

The other 311 functions take or return a pointer, or a struct holding one, or a callback. The types alone can't show those are safe, so each is set apart under `#[review]`, with what is still to be decided:

```dz
/// Load image from file into CPU memory (RAM)
///
/// The library's `LoadImage`: `Image LoadImage(const char *fileName)`.
#[review("returns an `Image`, which holds a pointer: who frees it, and with what?")]
pub fn load_image(file_name: &cstr) -> Image {
    // return native::LoadImage(file_name)
    panic!("`load_image` awaits review")
}
```

A draft can't pass for a finished binding. A program that calls one of these doesn't compile:

```text
error[DZ0327]: `load_image` has not been reviewed yet
  ┌─ src/main.dz:3:19
  │
3 │     let img = rl::load_image("hero.png")
  │                   ^^^^^^^^^^ returns an `Image`, which holds a pointer: who frees it, and with what?
  │
  = help: `rl` marks it `#[review]`: what makes it safe to call is not decided yet. Review it there and remove the marker, or call something else (spec §15.2)
```

And `dz check bindings/rl` gives the binding's author the list of what's left to review, one warning for each function:

```text
warning[DZ0328]: `load_image` awaits review
     ┌─ src/rl.dz:3501:8
     │
3501 │ pub fn load_image(file_name: &cstr) -> Image {
     │        ^^^^^^^^^^ a program cannot call this yet
     │
     = help: decide what its `#[review]` asks, make the function safe, and remove the marker (spec §15.2)
```

Reviewing `load_image` means making `Image` a struct that owns its pixels and frees them in `drop` with `UnloadImage`, the way `Window` does above. The draft groups the set-apart functions by the type they touch, so all of `Image`'s are in one place. Names only make suggestions, such as that `UnloadImage` looks like `Image`'s `drop`. They never decide what's safe. Each function's doc comment ends with the C declaration it calls. That's what a reviewer checks against, and it's how `dz bind` keeps up with a new version of the library. Run again on a binding that's already there, it keeps everything a person wrote, finding each function by the declaration it names, even one renamed or moved into a method. It writes what the header added to `src/added.dz`, and marks a function whose declaration changed, or that the header dropped, `#[review("…")]` with what it was and is now, so no program calls it until someone has looked. What a binding leaves out on purpose it says in a comment, ``// Not bound: `rlglInit`, `rlglClose`: why.``, the same form the draft uses for a function that takes a `va_list`, and a later run leaves those out too.

A binding is a module like any other, published in a repository of its own. raylib's, [`dazzle-lang/raylib`](https://github.com/dazzle-lang/raylib), is that draft reviewed whole, and the examples call raylib through it, as any program can:

```toml
[dependencies]
rl = { git = "https://github.com/dazzle-lang/raylib", version = "0.6.0" }
```

`Image`, `Font`, `Sound`, `Music`, `Wave`, `Shader`, `Mesh`, `Model`, `Material` and `AudioStream` are types of its own, each freeing what it holds when it goes out of scope, and their functions are its methods. So is the window, `rl::Window::open(800, 450, "title")`, which closes when it goes out of scope, and everything is drawn in a frame it begins, `let d = window.begin_drawing()`, which raylib shows when `d` goes out of scope:

```dz
let mut image = rl::Image::gen_color(200, 120, .DARKBLUE)
image.draw_circle(140, 60, 30, .GREEN)
image.flip_horizontal()
let texture = rl::Texture::from_image(&image) or return
let font = rl::Font::load("DejaVuSans.ttf") or return
d.draw_text_ex(&font, "Hello", .{ x: 260.0, y: 40.0 }, 32.0, 1.0, .GOLD)
```

raylib compiles three more headers into itself, and the binding covers them too. raylib's vectors, matrix and quaternion are `std`'s `Vec2`, `Vec3`, `Vec4`, `Mat4` and `Quat`, so `v.normalized()`, `Mat4::look_at(…)` and `q.slerp(r, t)` are `std`'s math, and what raymath does that `std` doesn't is a trait the binding implements for `std`'s types, `v.line_angle(end)`, `Mat4::frustum(…)`; rcamera is `Camera3D`'s, `camera.yaw(angle, true)`; and rlgl, raylib's layer over OpenGL, is `rl::gl::begin(.TRIANGLES)`, `rl::gl::push_matrix()` and the rest. Every field of raylib's structs a C program reads or writes is reached too, a mesh's vertices, a model's bones, a font's texture, each through a method that checks what it is given.

raylib's enums are the binding's own, and its parameters' types. Their variants drop the prefix raylib gives them, so a key is `.LEFT`, not `KEY_LEFT`, and the window flags are a `#[flags]` enum: `rl::is_key_down(.LEFT)`, `rl::Window::open(800, 450, "title", .{ .VSYNC_HINT, .WINDOW_RESIZABLE })`. A number raylib hands back is checked with `from_value`, `rl::KeyboardKey::from_value(rl::get_key_pressed())`, which is `none` for a key the enum doesn't name. The binding exports nothing of the header, so a program reaches raylib through it alone.

Reviewing them found what the header couldn't show: a font is freed through the window's GL context, and a sound through the audio device, so one still in scope after the window or the audio device has closed is left for the process to free rather than freed through what is gone. Reading every function against raylib's source found what it trusts its caller with: it draws through a null batch before a window is open, indexes gamepads and model meshes checked against the top alone, and sizes images in an `int` that can overflow. The binding checks each first and panics, saying why. Some needed more than a check. A sound alias shares its sound's samples, so it is a view of the sound, which it cannot outlive. raylib's text functions write into static buffers, and `TextInsert` copies from the wrong place, so the binding writes them in Dazzle. Two were bugs in raylib 6.0 itself: `IsModelValid` reads past a skinned mesh's buffer ids, and `UnloadModel` leaks a model's pose. The binding checks the one in Dazzle and frees the other itself.

A binding can be written over another. raygui's header includes `raylib.h`, so `dz bind gui --strip-prefix Gui`, in a project that depends on raylib's binding, leaves raylib's declarations to that binding and spells raygui's functions with its types: [`dazzle-lang/raygui`](https://github.com/dazzle-lang/raygui) is `gui::button(rect, "Press")` with an `rl::Rectangle`, and `gui::check_box(rect, "Loud", &mut loud)`, whose state is a `&mut`. Its enums are its own too: a control returns a `gui::Result`, so `gui::button(rect, "Save") == .PRESSED`, an icon is a `gui::Icon`, `.FILE_SAVE`, and each control's style has its own setter, `gui::set_slider_style(.WIDTH, 24)`. Its recipe builds raygui against the raylib the raylib binding builds, `uses = ["raylib"]`, a recipe of a dependency's:

```toml
[dependencies]
rl  = { git = "https://github.com/dazzle-lang/raylib", version = "0.6.0" }
gui = { git = "https://github.com/dazzle-lang/raygui", version = "0.6.0" }
```

A binding needn't draw anything. [`dazzle-lang/cgltf`](https://github.com/dazzle-lang/cgltf) is cgltf, the glTF 2.0 reader in one header, which reads a scene made in Blender object by object: `gltf::Asset::load("level.glb")`, then `level.find_node("Door")`, a node's `world_transform()` as `std`'s `Mat4`, its mesh's `positions()` and `bounds()`, and the object's custom properties, `node.extras().number("health")`. Its nodes, meshes and materials are views of the asset, which they can't outlive. raylib compiles its own copy of cgltf into itself, so the binding's recipe renames cgltf's functions with defines that reach its source and its header alike, and a program uses both:

```toml
[dependencies]
rl   = { git = "https://github.com/dazzle-lang/raylib", version = "0.6.0" }
gltf = { git = "https://github.com/dazzle-lang/cgltf", version = "0.4.0" }
```

[`dazzle-lang/sdl2`](https://github.com/dazzle-lang/sdl2) is SDL 2: windows, a 2D renderer, OpenGL contexts, input, game controllers and sound. `sdl::Window`, `Renderer`, `Texture`, `GLContext` and the rest each own what SDL made and free it when they go out of scope, and each create that can fail is fallible, so a null handle never reaches a program: `sdl::Window::create(…) or panic!("{}", sdl::get_error())`. An event is a value of one of SDL's event types, which a `switch` takes apart, `case KeyboardEvent(k)`, and a point is `std`'s `Vec2`.

[`dazzle-lang/sdl3`](https://github.com/dazzle-lang/sdl3) is SDL 3, spelled the same way, with what SDL 3 added: pens, cameras, sound as streams, `sdl::AudioStream::open(sdl::DEFAULT_PLAYBACK, sound.spec)`, and other programs started and read. Its functions that can fail return an error with SDL's own message, so `sdl::Window::create(…) or return` hands it to the caller. SDL 3's own callbacks are events a program can be made of: `on sdl::app_init`, `on sdl::app_event` and, once a frame, `on sdl::app_iterate`. A program uses one of the two:

```toml
[dependencies]
sdl = { git = "https://github.com/dazzle-lang/sdl3", version = "0.3.0" }
```

A C++ library is bound the same way. [`dazzle-lang/imgui`](https://github.com/dazzle-lang/imgui) is Dear ImGui's core, read from its C++ header: an `imgui::Context` that destroys itself, and widgets that take what they change as a `&mut`, `imgui::checkbox("demo window", &mut show_demo)`. It knows nothing of any window or renderer. ImGui's own backends are bindings over it, each its own repository, so a program fetches only the ones it uses: [`imgui-sdl2`](https://github.com/dazzle-lang/imgui-sdl2) feeds a context an SDL 2 window's size and input, and [`imgui-opengl3`](https://github.com/dazzle-lang/imgui-opengl3) draws what each frame renders:

```toml
[dependencies]
sdl           = { git = "https://github.com/dazzle-lang/sdl2", version = "0.4.0" }
imgui         = { git = "https://github.com/dazzle-lang/imgui", version = "0.3.0" }
imgui_sdl2    = { git = "https://github.com/dazzle-lang/imgui-sdl2", version = "0.3.0" }
imgui_opengl3 = { git = "https://github.com/dazzle-lang/imgui-opengl3", version = "0.3.0" }
```

```dz
let mut ctx = imgui::Context::create()
let mut platform = imgui_sdl2::Platform::for_opengl(&mut ctx, &window, &gl) or { e ->
    panic!("{}", e.message)
}
let mut renderer = imgui_opengl3::Renderer::create(&mut ctx, "#version 150") or { e ->
    panic!("{}", e.message)
}
while running {
    // …the frame's events, through platform.poll_event()
    renderer.new_frame()
    platform.new_frame()
    ctx.new_frame()
    if imgui::begin("Dazzle") {
        imgui::slider_float("stripes", &mut stripes, 1, 24, "%.0f")
    }
    imgui::end()
    let data = ctx.render()
    renderer.render(&data)
    window.gl_swap()
}
```

The [imgui example](https://github.com/dazzle-lang/Dazzle/tree/master/examples/imgui) is that whole: ImGui's demo window and a panel of its own in an SDL 2 window.

## Fetching a library from git

A library doesn't have to be copied into your repository. Its recipe can name a git URL and a release, and `dz` fetches it into the project's `build/deps/`, read-only. This is raylib's recipe in the [raylib binding](https://github.com/dazzle-lang/raylib/blob/master/dazzle.toml), the part every system builds; each system's section adds GLFW and its own libraries:

```toml
[cpp.libs.raylib]
git          = "https://github.com/raysan5/raylib"
version      = "6.0"
root         = "src"
sources      = ["rcore.c", "rshapes.c", "rtextures.c", "rtext.c", "rmodels.c", "raudio.c"]
include_dirs = ["."]
import       = ["raylib.h"]
keeps        = ["InitWindow", "SetWindowTitle", "SetAutomationEventList", "LoadMusicStreamFromMemory"]
```

The `keeps` line is raylib's documentation written down: those four functions hold on to a pointer they are given, such as the window title, and the rest do not. Every other call is then safe, and the four stay safe with text that lasts as long as the program, so `InitWindow(800, 450, "Dazzle")` needs nothing.

The first build writes the exact commit it fetched into `dazzle.lock`, or into `demo.lock` for a manifest called `demo.toml`. Check that file in, and every machine builds the same raylib:

```toml
git = [
    { url = "https://github.com/raysan5/raylib", version = "6.0", commit = "dbc56a87da87d973a9c5baa4e7438a9d20121d28" },
]
```

Calls to raylib then need no `unsafe`, text made at run time included:

```dz
rl::DrawCircleV(rl::GetMousePosition(), 8, rl::MAROON)
rl::DrawText(format!("Score {}", score), 10, 10, 20, rl::DARKGRAY)
```

A larger library with its own CMake build, such as SDL, names that build instead of its source files, and `dz` runs CMake for it. `dz fetch` builds every library a project uses ahead of time, since the first build of a large one can take minutes.

## C++ libraries

C can't read a C++ header: it has classes, namespaces and overloads. So for a C++ header, `dz` writes a small `extern "C"` function over each of its functions, methods, constructors and destructors, compiles them with the C++ compiler that matches your C compiler (`clang++` for `clang`), and the generated C calls those. You never see the wrappers.

Take a C++ class `tally::Counter`, with a constructor, an `add` method, a `value` method and a destructor. Its dependency line lists the namespace, `tl = { cpp = "tally", namespaces = ["tally"] }`, so code can write `tally::` as C++ does:

```dz
let mut c = tally::Counter(10)
c.add(5)
println!("{}", c.value())                  // prints 15
```

The first build compiles the library and then its wrappers:

```text
   compiling tally (1 file)
   wrapping tally (5 files)
15
destructor ran
```

The whole header is wrapped, not only what you call, and the wrappers are kept in the project's `build/wrap/`. Calling a method you never called before compiles nothing new.

A C++ class is a Dazzle value: it can be a field or a `List` item, and its public fields are read without a call. A few rules follow from going through C:

- **A class with a destructor can be moved but not copied.** Dazzle runs the destructor once, when the value is dropped, so the resource is freed once, as a Dazzle type's would be. `let d = c` moves `c`, and using `c` afterwards is an error.
- **C++ standard library types don't cross.** A function that takes or returns a `std::string` or a `std::vector` is left out of the import, because those own memory that only their destructors manage. The error says so, and writes the declarations of a small C++ shim of your own to start from:

  ```text
  = note: `describe` is in the header, but was left out of the import: it returns a `std::string`, which Dazzle does not import (D-0147)
  ```

  `std::string_view` and `std::span` do cross, since they own nothing.
- **A C++ exception that reaches Dazzle is a panic**, naming the C++ function and the exception's message.
- **A Dazzle struct can't inherit a C++ class.** A library that calls you back through virtual functions gets a few lines of C++ that forward each one to a Dazzle function.
- **Templates are used by naming the instances you need**, such as `"shapes::Pair<int>" = "IntPair"` in `[cpp.instantiate]`. Each becomes an ordinary type.

Calls into C++ follow the same safety rules as C calls. A method or constructor is handed the object's address, so calling one needs a recipe with `keeps`, or `unsafe`. The `tally` recipe says `keeps = []`.

## Calling Dazzle from C

A module can also be a library that a C or C++ program links. Say so in its manifest, with `"static-lib"` or `"shared-lib"`:

```toml
[build]
output = "static-lib"
```

Then mark the functions C may call with `#[export]`:

```dz
/// Points for one hit, more in a long combo.
#[export]
fn score_hit(points: i32, combo: i32) -> i32 {
    return points * (1 + combo / 10)
}
```

For a module named `score`, `dz build` writes the library and a header, `score.h`, into `build/`. An exported function keeps its own name, and C calls it like any other:

```c
#include <stdio.h>
#include "score.h"

int main(void) {
    score_init();
    printf("%d\n", score_hit(50, 20));    // prints 150
    score_shutdown();
    return 0;
}
```

`score_init` makes the library's statics and runs its `on start`, if it has one. C calls it once, before anything else, and `score_shutdown` once at the end. A debug build panics if an exported function is called before the init. `[build] init` and `shutdown` give the two other names.

An exported function takes and returns only what C can spell: numbers, `bool`, `char`, enums, `&cstr`, pointers and references, plain functions, and structs of the library's own, which the header writes out. A `&str`, a slice, a `List`, a generic function or one that can fail is an error that says so. C checks none of Dazzle's rules, so a pointer it passes has to be valid.

## Why it works this way

**Why read the header with libclang?** Only a C compiler really understands a header: its macros, its `#if` branches, its platform defines. So Dazzle asks one, with the same flags your program is built with. There is no separate binding file that can fall out of step with the library.

**Why build from source?** A prebuilt library has to match your compiler, its flags and your platform. Building it with your program's own compiler works the same on a desktop, a console SDK or an embedded toolchain.

**Why C wrappers for C++?** Dazzle used to compile to C++, which made every build slow. Through C, a C++ library's boundary is plain functions and data, which a recipe can describe and the compiler can check, and the wrappers are compiled once rather than on every build.

## What this costs

- **`dz` needs libclang** to read headers, and CMake for a library whose recipe names a CMake build.
- **The first build is slow.** A library is compiled from source the first time, and a C++ library's wrappers the first time it is used. Both are kept in the project's `build/` after that.
- **Some of C++ stays in C++.** Standard library types need a shim you write. A class with a destructor is never copied, even when C++ would call its copy constructor. A class that C++ cannot move by copying its bytes is kept on the heap.
- **Not everything imports.** Macros that take arguments, and variadic functions other than `printf`'s kind, are left out.
- **A library's interface is C.** Text, slices and lists don't cross as they are, and one program can link only one Dazzle static library, since each brings its own runtime. Shared ones have no such limit.

[§15](/spec/15-c-interoperability/) of the specification has the full rules. Next: [Macros](/tour/macros/).
