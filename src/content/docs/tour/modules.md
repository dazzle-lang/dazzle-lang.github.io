---
title: Modules and imports
description: How Dazzle organises code. A module is a folder with a dazzle.toml manifest, what it depends on is listed once there for all its files, folders mean nothing, and private is the default.
---

A module is a library or a program: a folder with a `dazzle.toml` file, its **manifest**, which names the module, says which files belong to it, and lists what it depends on. There is no import line at the top of each file.

In short:

- One manifest is one module. Folders inside it mean nothing to the compiler, and every file sees the others without importing anything.
- What a module can use is listed once, in its manifest, for all its files. In C++ and Rust, every file repeats its own `#include` or `use` lines.
- When two libraries export the same name, using it is an error on that line. Nothing is ever settled silently by order.
- Everything is private unless marked `pub`, and the module is the boundary. There is no file-private.

## A module is a folder with a manifest

Here is a small game with two libraries of its own, each in a folder with its own manifest:

```text
game/
  dazzle.toml               module "game"
  src/
    main.dz
    gameplay/player.dz      just a folder: it means nothing to the compiler
  libs/
    geometry/dazzle.toml    module "geometry"
    audio/dazzle.toml       module "audio"
```

The game's manifest says which files are its own, with a pattern, and what it depends on:

```toml
[module]
name    = "game"
sources = ["src/**/*.dz"]

[dependencies]
std   = { open = true }
geo   = { path = "libs/geometry", open = true }
sound = { path = "libs/audio" }
```

`dz` refuses a key it does not know, and names the one you probably meant, so a misspelled setting is never quietly ignored.

Every file matched by `sources` is part of the module and sees what every other file declares. `Player` is declared in `gameplay/player.dz`, and `main.dz` uses it with no import. The order of declarations doesn't matter either.

So moving a file never breaks anything: move `player.dz` to another folder and the program builds as before. Folders are there for the people reading the code, not for the compiler. This is how C# projects and CMake targets work; in Rust and Go, the folders are the module tree.

## Dependencies are listed once

Each line under `[dependencies]` gives a library a name, the key on the left, and every file in the module reaches it by that name:

```dz
sound::play("step")
```

No file can call the library `sound` while the next one calls it `audio`, and swapping one library for another is a one-line change to the manifest.

`open = true` also lets every file write the library's names bare. `geo` is opened, so its `Point` and `distance` can be written without `geo::`, and `geo::Point` still works:

```dz
let p = Point{ x: 3, y: 4 }
println!("{}", geo::distance(&Point{}, &p))
```

The standard library, `std`, is a dependency like any other: it is listed in the manifest, and it is usually opened, so `String` and `List` are written bare. A module that lists it without `open` writes `std::String`.

A name from a library that isn't opened needs its key, and the compiler says so:

```text
error[DZ0301]: cannot find value `play` in this scope
  │
6 │     play("step")
  │     ^^^^ not found
  │
  = help: write `sound::play`, or give `sound` `open = true` in dazzle.toml to write it bare (spec §3.2)
```

Why one list for the module, and not one per file? Look at the top of the files in a large C++ or Rust project and you see the same lines again and again: the engine, the math library, the containers. Every file restates what the whole project depends on, and can spell it differently. Dazzle says it once. C# has a similar idea in global usings, and Cargo puts every Rust dependency in scope under its manifest name; Dazzle makes the manifest the only place.

## A clash is an error, not a guess

Say the game also opens a physics library, and both it and `geo` export a `Point`. Then a bare `Point` is an error, on each line that writes it:

```text
error[DZ0310]: `Point` is ambiguous: more than one opened dependency exports it
  │
3 │     player.walk_to(Point{ x: 3, y: 4 })
  │                    ^^^^^ could be from `geo` or `phys`
```

You can write `geo::Point` where you mean it, or choose once for the whole module in the manifest:

```toml
[names]
Point = "geo"
```

There is no rule like "the first library listed wins". With one, reordering the manifest or upgrading a library could quietly change which `Point` a line means. That is what made C++'s `using namespace` a bad idea.

## `import`, for one file

Sometimes one file wants something the manifest doesn't give every file. An `import` line brings names in, or gives a library a shorter name, for that file only:

```dz
import phys::{ Body }       // a bare Body is phys's, in this file
import sound as sfx         // sfx::play("step"), in this file
```

Another file that writes `Body` bare still gets an error. And an `import` can only start from a name the manifest already gives: it can never reach a library the manifest doesn't list.

## Private by default

A declaration without `pub` is private: it can be used anywhere in its own module, and nowhere else. The geometry library has a helper, `steps`, that it doesn't mark `pub`, so the game can't call it:

```text
error[DZ0304]: function `steps` is private
  │
6 │     println!("{}", geo::steps(1, 5))
  │                         ^^^^^ not exported from module `geometry`
```

Inside a struct, private is narrower: a field or method without `pub` is visible only to the struct's own methods. `pub(module)` opens it to the rest of the module, and `pub` to everyone:

```dz
struct Player {
    pub name: String
    pub at: Point
    pub(module) steps: i32 = 0
}
```

Here any file of the game can read `player.steps`, but no other module can. (`protected`, for structs that inherit from this one, is the fourth level.)

There is no "private to this file". It was considered and left out: it would make every helper think about two boundaries instead of one, and the module is already the boundary. To keep code apart, keep modules small.

## Dependencies don't leak

A library's own dependencies are private to it. Say the physics library's manifest lists the geometry library as `geom`. A module that uses physics can't see geometry through it, so you never end up relying on something you didn't list yourself.

That also means a library can't hand out a type its users can't name. A `pub` function in physics that returns a geometry `Point` is an error:

```text
error[DZ0311]: `start` is public, but `Point` comes from the private dependency `geom`
   │
10 │ pub fn start() -> geom::Point {
   │                   ^^^^^^^^^^^ modules that use this one cannot name this type
```

To hand out just that type, the library's manifest exports it from the dependency:

```toml
geom = { path = "../geom", export = ["Point"] }
```

Users then write `phys::Point`, as if physics declared it, and see nothing else of geometry. An export list can name types, functions, constants and statics. It's how a library that wraps another shows its users the types it needs and keeps the rest behind its own functions.

To make the whole dependency part of the library's interface, its manifest marks it `pub = true` instead. Users then reach it through the library, as `phys::geom::Point`.

A module says which versions of Dazzle it is for with `dazzle` in its `[module]` table. `dazzle = "0.5"` is 0.5 or anything newer, patch releases included. Add a patch number, `"0.5.1"`, only when the module uses something that release added. `dazzle = ">=0.5, <0.7"` stops before 0.7, for when you know that a newer version breaks the module. If a library needs another version than the one you have, the error names it (`DZ0011`), and nothing else is reported. Leave the line out and any version will do.

The line also keeps a module working as Dazzle changes. In a module that says `dazzle = "0.6"`, names that the standard library gained in 0.7, such as `Rng`, never hide or clash with the same name in a library the module uses. What 0.7 dropped is still accepted there, or `dz fix` rewrites it, and code that now means something else gets a warning (`DZ0013`). Code found to be unsafe is refused whatever the line says. So is a sum that overflows: since 0.7 it stops a debug build in every module, so a library that wraps on purpose, in a hash for example, has to say `wrapping_add` or `wrapping_mul` ([Safety](/tour/safety/#arithmetic-is-defined)).

A program has one module of each name. Two libraries that each bring their own `util`, from different folders, are an error (`DZ0010`), and so are two versions of one library: have every module depend on the same one.

A dependency that nothing in the module uses is a warning, `DZ0313`, so the list stays honest.

## A type's methods across files

A struct's methods can be written in its body, or in `impl` blocks in any file of the same module. The rules of a large type can then be split by subject rather than piled into one file:

```dz
// gameplay/movement.dz
impl Player {
    pub fn walk_to(&mut self, to: Point) {
        steps += distance(&at, &to)
        at = to
    }
}
```

A method there is the struct's own: it sees the private fields and is called as `player.walk_to(…)`. A type from another module can't get new methods this way; it gets them through a trait, so a type is always read in the module that declares it.

## `::` and `.`

`::` names something the compiler knows: a library, a type, an enum's variant, as in `geo::Point` or `Color::Red`. `.` reaches into a value, a field or a method, as in `player.steps`. `.` also follows pointers on its own, so Dazzle has no `->`.

## A library that calls your program

A window library knows when a key is pressed and when it is time to draw. Your program knows what to do then. So the library declares **events**, and says when each happens. This is a small one, `win`:

```dz
pub struct Event {
    pub key: i32
}

pub events<T> {
    /// The window is open: make what the program keeps.
    init() !-> T
    /// A key was pressed.
    input(state: &mut T, ev: &Event) {}
    /// It is time to draw.
    frame(state: &mut T) -> Flow
}

on start<T>() !-> T {
    return init<T>()
}

on tick<T>(state: &mut T) -> Flow {
    let ev = Event{ key: 32 }
    input(state, &ev)
    return frame(state)
}
```

A program handles each by the library's name:

```dz
struct Game {
    pub jumps: i32 = 0
}

on win::init() !-> Game {
    return Game{}
}

on win::input(game: &mut Game, ev: &win::Event) {
    if ev.key == 32 {
        game.jumps += 1
    }
}

on win::frame(game: &mut Game) -> Flow {
    println!("{} jumps", game.jumps)
    return .Stop
}
```

```text
1 jumps
```

The program has no `on start` and no `on tick`: the library brings both, and they call the handlers, in the order they are written. The library never learns what `Game` is, and calls it `T`. An event with a body, such as `input` with `{}`, may be left out of a program.

A program is written in one of the two ways, never in both. `on start` or `on tick` beside a handler of `win`'s is an error, and so is a handler of a second library's. To use two such libraries at once, write your own `on start` and `on tick`, and call the functions of both. Each event has one handler, so there is never a question of which runs first.

Some C libraries have the loop themselves, and call your program: SDL 3 does, and so do phones and browsers. A Dazzle library over one hands it these handlers with an `on run<T>`, so what SDL calls is your function, and nothing in your program changes. [The spec](/spec/03-projects-modules-and-imports/) has the details.

## What this costs

- **A bare name doesn't say where it comes from.** The file that writes `Point` doesn't name `geo`. The editor shows it on hover, and go to definition takes you there.
- **A library is a folder with a manifest.** Splitting code into a separate module means a new `dazzle.toml`, not just a new file.
- **No file-private helpers.** Everything in a module can see everything else in it. The answer is smaller modules.

The details are in the spec: [§3 Projects, modules and imports](/spec/03-projects-modules-and-imports/) and [§4 Visibility](/spec/04-visibility/). Next: [C and C++ interop](/tour/cpp-interop/).
