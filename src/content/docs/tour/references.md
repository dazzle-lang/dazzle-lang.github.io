---
title: References
description: How references work in Dazzle, the one bug they must never have, and how Dazzle's answer differs from C++'s and Rust's.
---

A reference lets a function look at a value, or change it, without taking it. References are where Dazzle differs most from other languages.

In short:

- Two references may point at the same value, even when one of them changes it. C++ allows this; Rust does not.
- What a reference must never do is outlive the memory it points at. Dazzle makes that a compile error.
- A reference can't be stored in a struct. That is why Dazzle needs no lifetimes.

The rest of this page goes through each of these.

## Reading and changing

`&` lets a function read a value. `&mut` lets it change it:

```dz
fn total(numbers: &List<i32>) -> i32      // reads the list
fn double_all(numbers: &mut List<i32>)    // changes it
```

The caller writes them too, so you can see at the call which functions may change `numbers`:

```dz
total(&numbers)
double_all(&mut numbers)
```

## Two references to one value are fine

Rust has a rule: while a `&mut` to a value exists, nothing else may look at that value. Dazzle does not have that rule:

```dz
let reader = &player
let writer = &mut player

writer.hp = 5
println!("{}", reader.hp)       // prints 5
```

C++ allows this too, and game code relies on it all the time. An enemy reads the player while the physics code moves them. A menu reads the settings it is changing.

It is safe because changing a number breaks nothing. `hp` is still in the same place in memory, and `reader` still points at it. It just sees the new value.

The same goes for a reference given a new name. With `i: &mut usize`, `let start = i` is another reference, not a copy of the number, so `start` moves when `i` does. To keep the old value, write its type, `let start: usize = i`. A parser that saves where a token starts is where this bites, so the compiler warns when such a name is read after a write through the reference it came from (`DZ0927`).

Assigning to a `&mut` writes the value it points at. A reference kept in an array, a list or a tuple is different: assigning to it points it at something else, and the value it pointed at is left alone.

```dz
let orc = 10
let elf = 20
let mut targets = [&orc, &orc]
targets[0] = &elf
println!("{} {} {}", orc, targets[0], targets[1])      // prints 10 20 10
```

So what does break a reference?

## The bug a reference can have

A reference goes bad when the memory it points at is freed or moved. The usual way that happens is a list.

A `List` keeps its items in one block of memory. When the block is full and you push another item, the list gets a bigger block, copies the items across, and frees the old one. A reference to an item still points into the old block:

```dz
let first = &numbers[0]
numbers.push(2)                 // may move the items to a new block
println!("{}", first)           // error
```

In C++, the same code with a `std::vector` compiles. When it runs, it reads freed memory: it may print the right number, print garbage, or crash. Dazzle refuses to compile it, and says which call is the problem:

```text
error[DZ0413]: used after the memory it points into was killed: `numbers@items`
  │
6 │     numbers.push(2)
  │     --------------- this call kills `numbers@items`
7 │     println!("{}", first)
  │                    ^^^^^ points into `numbers@items`
```

To fix it, use `first` before the push, or take the reference again after it.

Changing an item without growing the list is fine, because the block stays where it is:

```dz
let first = &numbers[0]
numbers[0] = 7
println!("{}", first)           // prints 7
```

## How the compiler knows: `kills`

The compiler does not look inside `push` to see what it does. It reads `push`'s first line:

```dz
pub fn push(&mut self, v: T) kills self@items
```

`self@items` is the list's block of items. `kills self@items` means: after this call, a reference into the items may point at freed memory, so it can't be used anymore. (`List` gives that memory the name `@items`, and a name like this is called a **tie**.)

A function with no `kills` clause promises not to free or move anything you give it. `len` and `get` have none.

Writing over a whole value frees what the old one owned, so it is a kill too. A function that does `w.items = List<Trail>()`, where `items` is a `&mut` field, says `kills w.items`, as it would for `w.items.clear()`. `kills w` alone says less: that `w` itself may be written over, and nothing about the list `items` refers to.

Your own functions follow the same rule. This one grows the list it is given:

```dz
fn add_zero(numbers: &mut List<i32>) {
    numbers.push(0)
}
```

so the compiler asks for its first line to say so:

```text
error[DZ0415]: `add_zero` kills `numbers@items`, and its `kills` clause does not say so
```

You don't have to write it yourself. `dz fix` adds it:

```dz
fn add_zero(numbers: &mut List<i32>) kills numbers@items {
```

Now holding a reference into `numbers` across a call to `add_zero` is the same error as holding one across `push`.

Why put this in the signature instead of letting the compiler look inside every function?

- **You can read it.** A function's first line tells you whether a call can break your references.
- **Each function is checked on its own.** A call is checked against the callee's signature, never its body. If you change a function's body, your callers can't break unless its signature changes too.

## References can't be stored

One more rule, and it is the one that keeps everything above simple. A reference can be a local variable, a parameter, or a return value, but never a field of a plain struct:

```dz
struct Camera {
    target: &Player             // error: a struct field cannot hold `&Player`
}
```

If references could be stored, one could end up anywhere: in another struct, in a list, alive long after the function that made it has returned. To follow it there, the compiler would need what Rust has: lifetime parameters on every struct that holds a reference (`struct Camera<'a>`). Dazzle has no lifetimes. It doesn't need them, because every reference stays where the compiler can see it.

Store an index instead. It stays valid while the list grows, because it doesn't point at memory:

```dz
struct Camera {
    pub target: usize           // which player, by position in the list
}

println!("{}", players[camera.target].hp)
```

The one exception is a **view struct**, which holds references and so lives only where a reference can: in a local variable, a parameter or a return value. An iterator is one. A container of references, such as a `List<&Player>` of the players in view, is held to the same rule.

A view struct can also have a `drop`, which gives something back when it ends: the lock on a texture's pixels, say. What you got from it ends with it, although the memory is still there:

```dz
let lock = texture.lock()
let pixels = lock.pixels
let _ = lock                    // unlocks the texture
pixels[0] = 255                 // error: used after `lock`, which it was got from, ended
```

A `drop` can write through the references its struct holds, but it can't free or move what they refer to, by clearing a list it was lent for instance (`DZ0415`). Nothing where the value ends would say that the list's other references are now dead. Do it in a method, whose `kills` says so.

## What this costs, compared with Rust

Both languages promise that a program with no `unsafe` code never reads freed memory. They get there differently, and each gives something up.

**Dazzle gives up:**

- **Structs that hold references.** In Rust, a struct can keep references into its input, such as a parser that keeps pieces of the text it reads. In Dazzle you keep indices, or copies.
- **Short signatures.** A function that may free memory says so, and so does every function that calls it, all the way up. `dz fix` writes these clauses for you, but they are there to read.
- **Some speed.** Two references may point at the same value, so the C compiler can't assume they don't. Rust can, and sometimes generates faster code because of it.
- **Some proof.** The standard library's own clauses, like `push`'s, are written by hand over unsafe code. The compiler trusts them, and debug builds check them while the program runs.

**Dazzle gets:**

- References that work like C++'s, where reading and changing the same value at once is fine.
- No lifetime parameters anywhere.
- A compile error, naming the call, for the C++ bug where a reference outlives the memory it pointed into.

Code that runs on several threads at once is different. There, Dazzle uses a rule like Rust's: while one thread writes something, no other thread may touch it. [Threads](/tour/threads/) explains it.

The rules are in the specification, [§5.2](/spec/05-types/#52-pointers-and-references) and [§6.7](/spec/06-value-semantics-ownership-copy/#67-ties-and-kills-clauses). Next: [where memory comes from](/tour/memory-placement/).
