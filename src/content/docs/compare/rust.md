---
pagefind: false
title: Dazzle vs Rust
description: Dazzle compared with Rust. Both promise that safe code never reads freed memory, but Dazzle lets references alias and has no lifetimes, which accepts programs the borrow checker refuses, and gives up structs that hold references in return.
---

Dazzle will look familiar to a Rust programmer: `fn`, `let`, `struct`, `impl Trait for Type`, `<T: Ord>` bounds and `::` paths. Both languages promise that code with no `unsafe` in it never reads freed memory and has no data races. They keep that promise in different ways.

In short:

- **Rust** makes a `&mut` the only way to reach its value while it lives, and tracks references through structs with lifetimes.
- **Dazzle** lets two references point at the same value, even while one changes it, as C++ does. It refuses only a reference used after its memory was freed or moved. References can't be stored in structs, so there are no lifetimes.
- So Dazzle accepts some safe programs that Rust refuses, and gives up some things Rust has: structs that hold references, short signatures, and some optimisation. Both lists are below.

## What they share

- **No exceptions.** Failure is a value the type system tracks.
- **Traits**, with static dispatch through bounds and dynamic dispatch through a pointer.
- **Generics checked where they are written**, against their bounds, then compiled once per type.
- **Moves are checked.** Using a value after it was moved is a compile error.
- **Tagged unions** that a `switch` (Rust's `match`) must cover completely.
- **Private by default.**
- **No data races in safe code**, checked at compile time.
- **Declarative, hygienic macros.**

## Where they differ

| | Rust | Dazzle |
|---|---|---|
| References | Lifetimes, which a struct can carry as parameters; a `&mut` is the only way to reach its value | Never stored in a plain struct, so there are no lifetimes. A `&` and a `&mut` may point at the same value. Each function's **`kills` clause** says which references a call may end |
| Memory | The global allocator; per-collection allocators are not stable yet | **Chosen by the compiler**: the function's region when that is safe, otherwise the heap. No code names an allocator |
| Threads | `Send` and `Sync`; `Arc` to share between threads | `Send` and `Share`; `parallel` loops and blocks; no `Arc`: `parallel` code may share an `Rc` |
| Raw pointers | `unsafe` to dereference; since edition 2024, an `unsafe fn`'s body warns on an unsafe operation outside a block of its own | The same: `^T` is read or written inside `unsafe`, and an `unsafe fn`'s body is checked like any other, so each unsafe operation in it needs its own block (an error, not a warning) |
| Integer overflow | Panics in debug builds, wraps in release | Wraps in every build; division by zero panics in every build |
| Errors | `Result<T, E>`, `?`, and an error type per library | `!->` on the signature and one `or` clause; one `Error` type, 40 bytes, whose message is a `String` placed where the caller keeps the error |
| Absence | `Option<T>` | `T?`, handled by the same `or` clause |
| Copies | `Copy` is bitwise; `Clone` is explicit | Plain data copies; everything else moves, and `a.clone()` copies |
| Inheritance | None | Single struct inheritance with `virtual` and `override`, opt-in |
| Any number of type parameters | None: a trait over tuples is implemented once per length, often by a macro | [Type parameter packs](/tour/types-and-generics/#any-number-of-types-packs), `<..T>`, as in C++ |
| Backends | LLVM; Cranelift for debug builds is in progress | C, built by any C compiler (clang, GCC, MSVC, TCC); Cranelift is being built |
| C libraries | Bindings, through bindgen or by hand | Built from source and used from their headers, with no bindings |
| C++ libraries | Bindings, through cxx or a C API | Used from their headers, through C wrappers `dz` writes |
| Packages | Cargo and crates.io | `dz`, with a `dazzle.toml` per module; dependencies fetched with git, no registry |
| Maturity | Stable since 2015, with a large ecosystem | 0.4, released in December 2026 |

## How each keeps references safe

A reference goes bad when the memory it points at is freed or moved. In C++ code, the usual way is a list that grows: it moves its items to a bigger block, and a reference to an item now points at freed memory.

Rust prevents this with one broad rule: while a `&mut` to a value exists, nothing else may reach that value. A list can't grow while someone holds a reference into it, because growing needs a `&mut`.

Dazzle checks the bug itself. Every function says in its signature which memory it may free or move, `push` included:

```dz
pub fn push(&mut self, v: T) kills self@items
```

A reference into the list's items can't be used after a call that kills them. A call that only changes a value, without moving anything, ends no reference. [References](/tour/references/) explains this in full.

Only code that runs on several threads at once is held to a rule like Rust's: while one thread writes something, no other thread touches it. [Threads](/tour/threads/)

## Programs the borrow checker refuses

Each Rust program below is safe, and rustc refuses it. The errors are rustc 1.98's. Each Dazzle version compiles and runs. Rust refuses because a `&mut` must be the only way to reach its value. Dazzle refuses only when a call between taking a reference and using it may move or free the memory it points into, and none of these has such a call.

### One item beside its neighbour

```rust
fn append_next() {
    let mut strings = vec![String::from("A"), String::from("B"), String::from("C")];
    for i in 0..strings.len() - 1 {
        let s = &mut strings[i];
        let next = &strings[i + 1];
        s.push(next.chars().next().unwrap());
    }
}
```

```
error[E0502]: cannot borrow `strings` as immutable because it is also borrowed as mutable
```

```dz
fn append_next() {
    let mut strings = List<String>()
    strings.push(String("A"))
    strings.push(String("B"))
    strings.push(String("C"))
    for i in 0..strings.len() - 1 {
        let s = &mut strings[i]
        let next = &strings[i + 1]
        s.push(next.chars().get())
    }
    println!("{} {} {}", strings[0], strings[1], strings[2])   // AB BC C
}
```

`s.push` may move the text of `strings[i]`, and nothing else. It doesn't move the list's items, which `next` points into.

Two `&mut` into one list work the same way. Rust refuses this with ``E0499: cannot borrow `xs` as mutable more than once at a time``, and Dazzle accepts it:

```dz
fn add_neighbour() {
    let mut xs = List<i32>()
    xs.push(1)
    xs.push(2)
    let a = &mut xs[0]
    let b = &mut xs[1]
    a += b
    b += 10
    println!("{} {}", xs[0], xs[1])   // 3 12
}
```

In Rust the way out is `split_at_mut`, or indices instead of references.

Appending the whole neighbour works too. `push_str` may move the text of `strings[i]`, and the compiler knows `strings[i + 1]` is a different item. It tells two indices apart when both are different literals, or the same local that isn't `mut`, plus or minus different literals:

```dz
fn append_next_text() {
    let mut strings = List<String>()
    strings.push(String("A"))
    strings.push(String("B"))
    strings.push(String("C"))
    for i in 0..strings.len() - 1 {
        let s = &mut strings[i]
        s.push_str(strings[i + 1].as_str())
    }
    println!("{} {} {}", strings[0], strings[1], strings[2])   // AB BC C
}
```

`strings[0].push_str(strings[0].as_str())` is refused, since the text it reads may move as it grows.

### A method that borrows all of `self`

In Rust, a method that takes `&self` borrows the whole value for as long as its result lives, and one that takes `&mut self` needs the whole value to itself. So a name read through one method can't be kept across a call to another that only records a score:

```rust
impl Level {
    fn first_name(&self) -> &str {
        &self.names[0]
    }

    fn record(&mut self, s: i32) {
        self.scores.push(s);
    }
}

fn getter_then_method(level: &mut Level) {
    let name = level.first_name();
    level.record(3);
    println!("{} {}", name, level.scores.len());
}
```

```
error[E0502]: cannot borrow `*level` as mutable because it is also borrowed as immutable
```

A Dazzle signature says which part of the value it touches. The name points `in self.names`, and `record` kills only `self.scores@items`:

```dz
struct Level {
    pub names:  List<String>
    pub scores: List<i32>

    pub Level() {
        names = List<String>()
        scores = List<i32>()
        names.push(String("ada"))
    }

    pub fn first_name(&self) -> &str in self.names[*]@text {
        return names[0].as_str()
    }

    pub fn record(&mut self, s: i32) kills self.scores@items {
        scores.push(s)
    }
}

fn getter_then_method() {
    let mut level = Level()
    let name = level.first_name()
    level.record(3)
    println!("{} {}", name, level.scores.len())   // ada 1
}
```

The same Rust rule refuses a loop over one field that calls a method changing another. `for e in &self.enemies { self.award(*e); }` is ``E0502: cannot borrow `*self` as mutable because it is also borrowed as immutable``. In Dazzle, `award` kills nothing, since adding to a score moves no memory:

```dz
struct Game {
    pub enemies: List<i32>
    pub score:   i32 = 0

    pub Game() {
        enemies = List<i32>()
        enemies.push(3)
        enemies.push(4)
    }

    pub fn award(&mut self, points: i32) {
        score += points
    }

    pub fn tally(&mut self) {
        for &e in &enemies {
            self.award(e)
        }
    }
}
```

### Two values in one map

```rust
fn two_values() {
    let mut teams: HashMap<String, Vec<i32>> = HashMap::new();
    teams.insert("red".into(), vec![]);
    teams.insert("blue".into(), vec![]);
    let red = teams.get("red").unwrap();
    if let Some(blue) = teams.get_mut("blue") {
        blue.push(1);
    }
    println!("{}", red.len());
}
```

```
error[E0502]: cannot borrow `teams` as mutable because it is also borrowed as immutable
```

Pushing onto the blue team's list may move that list's items, not the map's, and `red` points into the map:

```dz
fn two_values() {
    let mut teams = HashMap<String, List<i32>>()
    teams.insert(String("red"), List<i32>())
    teams.insert(String("blue"), List<i32>())
    let red = teams.get(&String("red")) or return
    if let &mut blue = teams.get_mut(&String("blue")) {
        blue.push(1)
    }
    println!("{}", red.len())   // 0
}
```

### Returning what a lookup found

Return the value if it is there, and insert it if not. This is the borrow checker's best-known false refusal, "problem case #3" in the RFC that introduced non-lexical lifetimes. Polonius, the borrow checker being written to replace the current one, is meant to accept it:

```rust
fn count_of<'m>(map: &'m mut HashMap<String, i32>, key: &str) -> &'m mut i32 {
    if let Some(n) = map.get_mut(key) {
        return n;
    }
    map.insert(key.to_string(), 0);
    map.get_mut(key).unwrap()
}
```

```
error[E0499]: cannot borrow `*map` as mutable more than once at a time
```

```dz
fn count_of(
    map: &mut HashMap<String, i32>,
    key: &str
) -> &mut i32 in map@items kills map@items, map[*] {
    if let &mut n = map.get_mut(&String(key)) {
        return n
    }
    map.insert(String(key), 0)
    return map.get_or_insert(String(key), 0)
}
```

The signature is longer than Rust's: it says where the result points (`in map@items`) and what the function may move (`kills map@items, map[*]`). `dz fix` writes both.

### A global counter

```rust
static mut FRAMES: u64 = 0;

fn tick() {
    FRAMES += 1;
}
```

```
error[E0133]: use of mutable static is unsafe and requires unsafe function or block
```

Rust's safe version is an atomic, or a `Cell` in a `thread_local!`. In Dazzle, a function that changes a plain static is marked `#[main_thread]`, so no other thread ever runs it, and the write is safe there. A static that other threads reach is an `Atomic` or a `Mutex`, as in Rust.

```dz
static FRAMES: u64 = 0

#[main_thread]
fn tick() {
    FRAMES += 1
}
```

### What both refuse

Both languages refuse these, even though none of them reads freed memory:

- **Two items picked by different variables.** A view into the text of `strings[i]`, kept while `strings[j]` grows, is refused: the compiler can't know that `i` and `j` differ, so it treats them as one item. ``DZ0413: used after the memory it points into was killed: `strings[*]@text` ``.
- **One list passed twice** to a function that grows both of its arguments, `grow_both(&mut xs, &mut xs)`, is `DZ0420`. The function might hold a reference into one argument while it grows the other, and whether it does is in its body, which the compiler doesn't read at the call.
- **A struct that owns a buffer and holds a reference into it.**

## What Dazzle gives up

Rust's rules are stricter, and Rust gets things for them that Dazzle doesn't have:

- **Structs that hold references.** `struct Parsed<'a> { words: Vec<&'a str> }` is ordinary Rust: a parser can keep pieces of the text it reads. Dazzle has no lifetimes, so no field of a plain struct can hold a reference (`DZ0517`). A `view struct` can, and so can a `List<&str>`, but each lives only in a local, a parameter or a return value. In a struct you keep `String`s, or indices.
- **Pointers in structs need `unsafe`.** A struct can hold a raw pointer, such as a context's `^mut World`, but the compiler can't check what it points at, so using it is written `unsafe`.
- **Short signatures.** A function that may free or move memory says so in a `kills` clause, and so does every function that calls it. A function that returns a reference says where it points with `in`, and one that hands memory to another value says so with `sends`. `dz fix` writes these clauses, but they are there to read.
- **Some optimisation.** Two references may point at the same value, so the C compiler can't assume they don't. Rust tells LLVM that a `&mut` is the only way to its value (`noalias`), and sometimes generates faster code because of it.
- **Some trust.** The standard library's containers are written over raw pointers, and their `kills` clauses are written by hand. The compiler trusts them, and debug builds check them while the program runs.
- **A proof sketch, not a proof.** Why the rules are enough is argued in [the soundness argument](https://github.com/dazzle-lang/Dazzle/blob/master/docs/soundness-ties.md), a proof sketch that lists what it assumes. It is not machine-checked.
- **`Rc` is checked coarsely.** Rust's `Rc<RefCell<T>>` checks each borrow while the program runs. Dazzle checks `Rc` at compile time, by where each one was made: every `Rc` that may come from the same `Rc<T>(…)` counts as one value. A reference into one `Rc`'s value ends when a call may write through another that came from the same place, even if at run time they are different values.
- **Maturity.** Rust is stable, and crates.io has a library for almost everything. Dazzle is at 0.5 and still changing.

## Choose Rust if

- you want a stable language and crates.io's ecosystem today;
- your data structures keep references into other data;
- you want the compiler to prove that two references never alias.

## Choose Dazzle if

- you write C++ today and want safety without lifetimes, or a `&mut` that must be the only way to its value;
- you use C libraries and want to call them from their headers, with no bindings;
- you want debug builds that rebuild in a fraction of a second, with a fast C compiler such as TCC.

## Read next

[References](/tour/references/) · [Threads](/tour/threads/) · [Dazzle vs Zig](/compare/zig/)
