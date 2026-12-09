---
title: Ownership and RAII
description: Dazzle's ownership model. Plain data copies and everything else moves, RAII with three special members (constructor, drop, clone), own pointers, moves that reset the source, references checked by ties, and memory placed by the compiler. How it lowers to C.
---

A Dazzle struct has at most three special members, and that is the whole list:

- a **constructor**, named after the struct;
- **`drop`**, the destructor;
- **`clone`**, the copy constructor, run where a copy is written: `a.clone()`.

There is no move constructor, no move assignment, no copy assignment and no default constructor to write: the compiler derives them. Nothing here names an allocator either: the compiler decides where each `String` and `List` keeps its memory ([below](#where-memory-comes-from)).

```dz
struct Level {
    pub name:    String
    pub enemies: List<i32>

    pub Level(name: &str) {            // the constructor
        self.name = String(name)
    }
}

impl Drop for Level {                  // runs exactly once, when its owner's scope ends
    fn drop(&mut self) {
        println!("unload '{}', {} enemies", name, enemies.len())
    }
}

impl Clone for Level {                 // opt-in: without it, a Level is move-only
    fn clone(&mut self, other: &Self) {
        name = other.name.clone()       // a String clones its text
        enemies = other.enemies.clone() // a List clones its elements
    }
}

fn main() {
    let mut a = Level("forest")
    a.enemies.push(10)
    let b = a.clone()                  // a copy: runs `clone`
    let c = a                          // a move: `a` is reset to its defaults
    println!("{} and {}", b.name, c.name)
}                                      // c, b, then a: a's drop runs on an empty Level
```

```text
forest and forest
unload 'forest', 1 enemies
unload 'forest', 1 enemies
unload '', 0 enemies
```

The `drop` here only prints, to show when it runs: a `String` and a `List` free their own memory, so a struct made of them needs no `drop` and no `impl Clone` at all: it is freed and moved with no code, and `a.clone()` clones it field by field.

**`own` is for what Dazzle does not manage itself:** a surface, a file, a window or a GPU buffer that a C library handed over. A field marked `own` is a pointer the struct is responsible for releasing, so its `drop` gives it back to the library:

```dz
struct Image {
    pub width:  i32
    pub height: i32
    m_surface:  own ^mut sdl::SDL_Surface   // Image frees this; private, like every unmarked field

    Image(width: i32, height: i32) {
        self.width = width
        self.height = height
        m_surface = sdl::SDL_CreateSurface(width, height, .SDL_PIXELFORMAT_RGBA8888)
    }
}

impl Drop for Image {
    fn drop(&mut self) {
        sdl::SDL_DestroySurface(m_surface)
    }
}
```

## The rules

**Plain data copies; everything else moves.** Numbers, enums, pointers and a struct made only of them, such as a `Vec3`, are plain data, and copy wherever they are used by value. Anything that owns something, a `String`, a `List` or a struct holding one, moves when it is bound, assigned, passed or returned, with nothing written, and is copied only where the copy is written: `a.clone()`. A struct with an `own` field or a `drop` is move-only unless it implements `Clone`, and calling `clone` on it is a compile error (`DZ0403`).

**An `own` field with no `drop` is a compile error**, so a resource cannot be acquired and forgotten:

```text
error[DZ0412]: `Surface` owns a resource but never releases it
  ┌─ src/main.dz:3:5
  │
3 │     m_pixels:  own ^mut u8          // memory a C library handed over
  │     ^^^^^^^^ this field is marked `own`
  │
  = help: add a `drop()` that releases `m_pixels`, or remove `own` if Surface does not own this pointer (spec §6.5)
```

**A moved-from value is reset to its defaults**, not left in C++'s "valid but unspecified" state. Its `drop` still runs, once, and finds nothing to release: that is the last line of the output above. Reading it again is an error:

```text
error[DZ0401]: `a` was moved and cannot be used again
   ┌─ src/main.dz:28:26
   │
27 │     let c = a                          // a move: `a` is reset to its defaults
   │             - moved here
28 │     println!("{} {} {}", a.name, b.name, c.name)
   │                          ^^^^^^ used here after the move
   │
   = help: a value that is not plain data moves when it is used by value, and a moved-from value is left at its defaults (spec §6.4); to keep this one, move a copy of it: write `.clone()` where it moved
```

**Only what a function owns is moved out of.** A move resets its source, so reading a `String` by value out of a reference, `n.name` for an `n: &Named`, is an error, whose fix writes `.clone()`. Behind a `&mut`, `take(&mut n.name)` moves it out and leaves the field at its defaults, and `replace(&mut n.name, other)` puts `other` in its place, as Rust's `mem::take` and `mem::replace` do. An element read from a list, `let x = xs[i]`, is a copy where it is plain data, as over an array; `&xs[i]` refers to it. An `if` or `switch` arm that reads one is its value the same way, so `let step = if ready { xs[i] } else { 4 }` is a number, not a reference.

**Every value is initialised.** `let enemies: List<i32>` is an empty list, never garbage memory: a value declared without one is built by its type's constructor that takes no arguments, as `List<i32>()` would be, and placed where that call would be; a field left without `= …` is built the same way, and a type with no constructors from its fields' defaults. A type whose constructors all take arguments, as `Level`'s does, must be given a value. `clone` always runs on a value already at its defaults, so returning early from it leaves something valid.

## References, pointers and handles

- `&T` and `&mut T` are references, never null. A reference lives only where references live: a local, a parameter, a result, or a *view struct* such as an iterator. It never sits in an ordinary field, so no struct carries a lifetime parameter. A container given references, `List<&str>` for the words split from a line, is a view itself and lives where they do.
- A closure is a view too. `units.sort_by(fn(a, b) { return a.at.distance(target) < b.at.distance(target) })` captures `target` by reference, `&` because the body only reads it (a body that writes a name captures it `&mut`), and copies nothing. Its type is `view fn(&Unit, &Unit) -> bool`, so it is passed down and called, never kept in an ordinary field nor returned past what it captured, and it may not kill what it captured: a closure pushing onto a list it captured is an error.
- `^T` and `^mut T` are C pointers. Reading or writing through one happens inside `unsafe`, so every unchecked access is marked.
- `own ^mut T` is a pointer this struct frees.
- The standard library has `Rc`, `Weak` and `Box` for everything in between.

What the compiler checks about references is the bug C++ code actually has: a reference used after a call grew, shrank or freed the memory it points into. A type names its memory with **ties**, and every function says in its signature which ties it may end, with a **`kills`** clause. A call ends every reference into what it kills:

```dz
// in std's List: each signature says what a call may end
pub fn push(&mut self, v: T) kills self@items      // may move the array
pub fn len(&self) -> usize                         // no clause: kills nothing

// in your code
let n = counts.get_or_insert(word, 0)              // a reference into the table
counts.insert(other, 1)                            // may grow the table
n += 1        // error[DZ0413]: `insert` kills `counts@items`, and `n` points into it
```

The compiler checks that a body kills no more than its clause says, and `dz fix` writes the clause a body needs: the paths that die, or the whole parameter, `kills self`, once there would be four of them. Aliasing stays legal: a `&mut` and a `&` to one value are fine, as long as nothing in between can move the memory.

So use after move, double free, and a reference used after a call moved or freed what it points into are all compile-time errors. With the rest of the rules, they add up to a promise: a program with no `unsafe` has no undefined behaviour, on one thread or many. [Safety](/tour/safety/) explains the rules and the limits of that guarantee.

## Why it works this way

**Why three members?** In C++, a type that owns a resource needs a destructor, then a copy constructor, copy assignment, move constructor and move assignment to make copies and moves correct, and getting any one of them wrong is a silent bug. Four of those five follow mechanically from the other three, so Dazzle writes them. You write only what is specific to your type: how to build it, how to release it, and, if it can be copied, how.

**Why reset a moved-from value?** C++ leaves a moved-from object "valid but unspecified", so whether its destructor or a later use is safe depends on each type's author. Resetting it to its defaults makes the answer the same for every type: its `drop` runs and does nothing, because it now holds nothing. It costs a few stores per move and removes a whole category of bug, and reading it again is still a compile error.

**Why ties rather than lifetimes?** The most common dangling reference is one kept in an object that outlives what it points at, and keeping references out of ordinary fields rules that out with no analysis. What is left is the reference that a call invalidates, and a `kills` clause says that in the one place a reader looks: the signature. No struct carries a lifetime parameter, and the C++ shape of code, a pointer into an array you also change, stays legal as long as nothing in between can move the array.

**Why does the compiler place memory?** Passing an allocator to every container makes code that cares about memory say so, but every other line pays for it, and choosing wrong, a scratch arena for something that outlives the frame, is a dangling pointer. The compiler can see what outlives what, through the same ties, so it chooses: the fastest place it can prove safe, the heap otherwise.

## What it becomes in C

C has no destructors and no move constructors, so the compiler writes each drop, copy and reset itself, at the place it runs. Abridged from `dz c`'s output for `Level`:

```c
struct level_Level {
    std_String name;
    std_List_1_i32 enemies;
};

static inline void dz_drop__level_Level(level_Level* v) {
    level_Level__drop(v);                          // your drop first,
    dz_drop__std_List_1_i32(&v->enemies);          // then the fields, last declared first
    dz_drop__std_String(&v->name);
    memset(v, 0, sizeof *v);
}

static inline void dz_reset__level_Level(level_Level* v) {
    v->name = dz_default__std_String();            // a moved-from Level is empty, not unspecified
    v->enemies = dz_default__std_List_1_i32();
}

void level__main_(void) {
    /* ... */
    level_Level b = dz_pcopy__level_Level(&a, /* where it goes */);   // a.clone()
    level_Level t_2 = a;                           // let c = a: the bytes move,
    dz_reset__level_Level(&a);                     // and a is reset
    level_Level c = t_2;
    /* ... */
    dz_drop__level_Level(&c);                      // c, b, then a
    dz_drop__level_Level(&b);
    dz_drop__level_Level(&a);
}
```

| Dazzle | C |
|---|---|
| `Level(name)` | `level_Level__new0(name, …)`, which starts from the defaults |
| `impl Drop`'s `drop` | `level_Level__drop`, called by `dz_drop__level_Level` before the fields' drops |
| `impl Clone`'s `clone`, run by `a.clone()` | `level_Level__copy`, run on a defaults-initialised copy |
| move | a copy of the bytes, then the source reset to its defaults |
| the end of a scope | a call to each local's drop, in reverse order, on every way out of the block |

A move-only type has no copy function at all, so there is nothing a mistaken copy could call.

## Where memory comes from

Ordinary code names no allocator. `List<Enemy>()` and `String(name)` get their memory where the compiler can prove it safe: the region of the scope that owns them, released in one step when the scope ends; wherever the caller keeps a result; or else the heap. The same ties check every placement, the editor shows where each allocation went, and `dz placements` lists them with the reason for each:

```dz
fn update(&mut self, camera: &Camera) {
    let visible = self.cull(camera)      // built in update's region, released when it returns
    for e in visible {
        e.draw(&mut self.batch)
    }
}
```

Every build places memory this way unless the manifest says `[build] regions = false`, which builds the same program with every value on the heap, to compare against. `dz run --track-memory` records every allocation and reports leaks with the line that allocated them, plus double frees and mismatched frees. It costs nothing when it is off.

See [how a helper builds strings in the region of a list it receives](/tour/memory-placement/) and how a `sends` clause affects placement when ownership moves.

## In the specification

[§6 Value semantics](/spec/06-value-semantics-ownership-copy/) has the full ownership rules and [§6.7](/spec/06-value-semantics-ownership-copy/#67-ties-and-kills-clauses) ties, and [§14.6](/spec/14-memory-and-allocators/#146-placement-by-the-compiler) where the compiler places memory. The [ownership example](https://github.com/dazzle-lang/Dazzle/tree/master/examples/ownership) builds a growable array with `own`.
