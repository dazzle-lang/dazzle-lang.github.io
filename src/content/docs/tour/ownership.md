---
title: Ownership and RAII
description: Who owns a value in Dazzle, and what happens when it is copied, moved and cleaned up. Plain data copies, everything else moves, copies are written `.clone()`, and a struct has at most three special members.
---

Every value in Dazzle has one owner: the variable, struct or list that holds it. When the owner goes away, the value is cleaned up right there, with no garbage collector.

In short:

- Numbers, and structs made only of numbers, are copied as in C. Anything that owns memory, such as a `String` or a `List`, is **moved** instead, and a copy is made only where you write `.clone()`. C++ copies by default; Rust, like Dazzle, moves.
- A value is cleaned up, or **dropped**, when the scope that owns it ends. This is what C++ calls RAII.
- A struct has at most three special members: a constructor, `drop` and `clone`. In C++, a type that owns a resource usually needs five.
- A variable you moved from is reset to empty, never left in an unknown state, and using it again is a compile error.

## Plain data copies

Numbers, `bool`, enums, and structs made only of them are called **plain data**. Using one by value copies it, so changing the copy leaves the original alone:

```dz
let a = Point{ x: 1, y: 2 }
let mut b = a
b.x = 10
println!("{} {}", a.x, b.x)       // prints 1 10
```

A copy of plain data is a few bytes, so Dazzle does not make you ask for it.

Reading an element out of a list copies it the same way, so a tuple holds the values as they were, and a swap is what it looks like:

```dz
let mut xs = List<i32>()
xs.push(1)
xs.push(2)
let t = (xs[0], xs[1])
xs[0] = t.1
xs[1] = t.0
println!("{} {}", xs[0], xs[1])     // prints 2 1
```

## Everything else moves

A `String` keeps its text in memory it owns, and a `List` its items. Copying one means copying all of that, so Dazzle doesn't do it unless you ask. Instead, `let b = a` **moves** the string: `b` takes over its memory, nothing is copied, and `a` can't be used any more:

```dz
let a = String("hello")
let b = a
println!("{}", a)                 // error
```

```text
error[DZ0401]: `a` was moved and cannot be used again
  │
3 │     let b = a
  │             - moved here
4 │     println!("{}", b)
5 │     println!("{}", a)
  │                    ^ used here after the move
```

The same happens when you pass a value to a function, return it, or put it in a list or a struct. Nothing is written to ask for a move; using the value is enough.

In C++, `auto b = a;` with a `std::string` or a `std::vector` copies everything, and nothing in the code says so. Dazzle turns that around: a move is free and silent, and the expensive copy is the one you have to type.

## Copies are written `.clone()`

When you do want a second string, ask for it:

```dz
let a = String("hello")
let b = a.clone()
println!("{} {}", a, b)           // prints hello hello
```

The same goes for a function that takes a list by value. Hand it a copy if you want to keep yours:

```dz
fn count(names: List<String>) -> usize

println!("{}", count(names.clone()))   // prints 2
println!("{}", names.len())            // prints 2: names is still here
```

Most functions that only look at a list don't take it at all: they take a reference to it. That is the [next page](/tour/references/).

## Cleanup at the end of the scope

When a scope ends, every value it owns is dropped, newest first. Dropping a `String` or a `List` frees its memory. You can give your own struct a `drop`, which runs at that moment. Here a struct `Noisy`, which holds a `name` string, prints in its `drop`, so you can see when it runs:

```dz
impl Drop for Noisy {
    fn drop(&mut self) {
        println!("drop '{}'", name)
    }
}
```

```dz
let a = Noisy{ name: String("a") }
let b = Noisy{ name: String("b") }
{
    let c = Noisy{ name: String("c") }
}                                 // prints drop 'c'
                                  // at the end of the function: drop 'b', then drop 'a'
```

`drop` is never called by name. It runs exactly once for each value, when its owner's scope ends, when the variable is given another value, or when the struct or list holding it is dropped. An assignment stores the new value first and then drops the old one, so a `drop` that looks at the variable finds the new value. A file is closed and memory is freed at a line you can point to, not whenever a garbage collector gets round to it. This is the C++ idea of RAII: a value that holds a resource releases it when it goes out of scope.

## The three special members

A struct has at most three special members, and that is the whole list.

The **constructor** is named after the struct and has no return type. Fields it doesn't set keep their defaults:

```dz
struct Player {
    pub name: String
    pub hp:   i32 = 100

    pub Player(name: &str) {
        self.name = String(name)
    }
}
```

**`drop`** is the cleanup you saw above.

**`clone`** says how to copy the struct. Most structs don't need one: a struct with no `drop` clones field by field, so `a.clone()` on a `Player` works with nothing written. A struct with a `drop` is different. Copying it field by field could release the same thing twice, so it is **move-only**, and cloning it is an error:

```text
error[DZ0403]: `Noisy` cannot be cloned
   │
13 │     let b = a.clone()
   │               ^^^^^ not `Clone`
```

To make it cloneable, write the copy yourself. `clone` runs on a new value that starts at its defaults, and fills it in from `other`:

```dz
impl Clone for Noisy {
    fn clone(&mut self, other: &Self) {
        name = other.name.clone()
        name.push_str(" (copy)")
    }
}

let b = a.clone()
println!("{} and {}", a.name, b.name)   // prints a and a (copy)
```

A field whose type has no default has nothing to start from, so `clone` gives it a value first, before any `return`, as a constructor does (`DZ0590` if not).

There is no move constructor, no assignment operator and no default constructor to write: the compiler makes them from these three. In C++, a type that owns a resource needs a destructor, a copy constructor, a copy assignment, a move constructor and a move assignment (the "rule of five"), and a mistake in any of them is a bug the compiler doesn't see. The moves and the assignments follow from the rest, so Dazzle writes them for you.

## A moved-from value is reset, and never dropped

When a value moves out of a variable, the variable is reset to its defaults: an empty string, an empty list, zero. It is not dropped: its value went with the move and is dropped once, wherever it ends up. Using the variable again is an error:

```dz
let a = Noisy{ name: String("a") }
let b = a                         // a is now empty
```

```text
drop 'a'
```

Only `b` is dropped. A value returned from a function is not dropped there either: it is the caller's now. When a value is moved on some paths and not others, as in `if done { finish(a) }`, it is dropped only on the paths where it was not moved. The compiler keeps a flag beside the variable for that, and where the move is not conditional the C compiler folds the flag away.

A field can move out of a struct with no `drop` of its own: the struct is then dropped without it. A struct with its own `drop` needs the whole value in that `drop`, so a field moves out of it with `take(&mut s.log)`, which leaves its defaults behind, or `replace(&mut s.log, value)`.

Why do it this way? C++ leaves a moved-from object "valid but unspecified": each type decides what is left, so whether it is safe to use or destroy depends on who wrote it, and its destructor runs on it anyway. Dazzle does what Rust does: a moved-from value is never dropped, so a `drop` runs once for each value, even one that has nothing to test, like a guard that ends a profiler zone. The reset is what keeps a raw pointer that still reaches the old place from reading the value that moved on. A move runs none of your code.

## Every value starts initialised

There is no uninitialised memory in Dazzle. A variable declared without a value gets its type's default:

```dz
let n: i32
let names: List<String>
let p: ^i32
println!("{} {} {}", n, names.len(), p == null)   // prints 0 0 true
```

A struct's fields take their declared defaults, like `hp: i32 = 100`, or zero. A type whose constructors all take arguments, like `Player`, has no default, so `let p: Player` is an error and you must give it a value. The parts of a tuple and the elements of an array get their own defaults the same way, so in `let p: (String, i32)` the `String` is empty and ready to use. These defaults are also what a moved-from value is reset to.

## You can only move what you own

A move empties its source, so you can only move out of something your function owns. Taking a `String` out of a list by value would leave an empty hole in someone's list, so it is an error:

```dz
let first = names[0]              // error
```

```text
error[DZ0403]: `first` would be a copy of a `String`, which is not plain data
  │
4 │     let first = names[0]
  │                 ^^^^^^^^ a copy of the element
```

Write `names[0].clone()` for a copy, or `take` to move it out and leave an empty string in its place:

```dz
let first = take(&mut names[0])
println!("'{}' '{}'", first, names[0])   // prints 'Ada' ''
```

## Owning a C resource: `own`

A `String` or a `List` frees its own memory. A pointer from a C library is different: the compiler can't know who is meant to free it. Marking a field `own` says that this struct does, in its `drop`:

```dz
struct Buffer {
    m_bytes: own ^mut void

    pub Buffer(size: usize) {
        m_bytes = c::malloc(size)
    }
}

impl Drop for Buffer {
    fn drop(&mut self) {
        unsafe { c::free(m_bytes) }
    }
}
```

An `own` field takes only a pointer nothing else owns, since two owners would free it twice. `m_bytes = c::malloc(size)` needs no `unsafe` because the recipe for `c` lists `malloc` in `owns = ["malloc"]`: what it returns is the caller's to free. The header can't say that, since a function returning a pointer its library still owns looks the same. Storing anything else in an `own` field, such as another `Buffer`'s pointer or such a function's result, needs `unsafe`. A pointer that isn't yours to free is kept as a plain `^T`, which frees nothing.

A struct with an `own` field is move-only, and forgetting the `drop` is a compile error:

```text
error[DZ0412]: `Buffer` owns a resource but never releases it
  │
2 │     m_bytes: own ^mut void
  │     ^^^^^^^ this field is marked `own`
```

A moved-from `Buffer` is not dropped, so after `let b = a` the memory is freed once, by `b`. (`unsafe` marks code the compiler can't check, here a call into C. [Safety](/tour/safety/) covers it.)

## Where memory comes from

No Dazzle code names an allocator. `String("hello")` and `List<i32>()` get their memory wherever the compiler can prove it safe: a region that belongs to the scope that owns them, freed all at once when the scope ends; the caller's memory, for a value a function returns; and the heap only when neither works. [Memory placement](/tour/memory-placement/) explains how.

## What this costs

- **You write `.clone()`.** Where C++ copies a string or a vector silently, Dazzle makes you ask. That is more typing, and it is the point: every expensive copy is visible.
- **Plain data is worked out from the fields.** Add a `String` to a struct of numbers and it changes from copied to moved everywhere it is used; the compiler then points at each use that needs `.clone()`. Rust makes a type copyable only when it says so (`#[derive(Copy)]`), so that change is written down in one place.
- **A move writes a few extra bytes** to reset its source, and every value is filled with defaults when it is made, even if your next line overwrites them. The cost is small, and it means a value is never garbage.

The full rules are in [§6 Value semantics](/spec/06-value-semantics-ownership-copy/), and where memory goes in [§14.6](/spec/14-memory-and-allocators/#146-placement-by-the-compiler). Next: [References](/tour/references/).
