---
title: Where memory comes from
description: How the Dazzle compiler chooses where each value's memory lives, in a region or on the heap, so that no code passes an allocator around, and what that costs.
---

In Dazzle you never say where a value's memory comes from. You write `List<i32>()` or `String("hello")`, and the compiler chooses a place for each one.

In short:

- No code passes or names an allocator. In Zig, a function that allocates is handed one. In C++ and Rust, a container uses the heap unless you give it something else. In Dazzle, the compiler chooses.
- Most values go in a **region**: memory that belongs to one function call and is freed all at once when the call returns. The heap is used only when a region can't be proven safe.
- There is no garbage collector. Every choice is made at compile time and checked the way references are checked on the [previous page](/tour/references/).
- The choice never changes what a program prints. `dz placements` shows each one, and why it was made.

## A region for each call

A function that builds a list and doesn't give it away puts the list in its own region:

```dz
let mut squares = List<i32>()       // in this function's region
for i in 0..n {
    squares.push(i * i)
}
```

`dz placements` prints where each allocation in a project goes. Hovering an allocation in the editor shows the same:

```text
src/main.dz:2:23: List<i32>  region: `sum_of_squares`; drop skipped
1 allocation, 1 in a region
```

Each thread keeps one large block of memory for its regions, and uses it like a stack. A region takes memory from the top by moving a pointer forward, which is much cheaper than a call to `malloc`. When the function returns, the pointer moves back past all of the region's memory in one step, however many things were in it.

"Drop skipped" means the list's destructor isn't even called. All it would do is free the list's memory, and the region frees that anyway. A destructor that does more, such as closing a file, still runs.

A loop gets a region for each pass too. A list made inside the loop's body is freed at the end of each pass, not when the function returns:

```text
src/main.dz:4:27: List<i32>  region: each pass of a loop in `on start`; drop skipped
```

## Results go where the caller wants them

A value the function returns can't be in its region, because the region is freed when the function returns. So the caller decides where the result goes, and the function builds it there. Nothing in the code says so: the compiler passes that place to the function out of sight.

```dz
fn squares(n: i32) -> List<i32> {
    let mut list = List<i32>()
    for i in 0..n {
        list.push(i * i)
    }
    return list
}
```

`on start` calls it:

```dz
let numbers = squares(4)
println!("{}", numbers[3])          // prints 9
```

and the report shows both halves:

```text
src/main.dz:2:20: List<i32>  result: where `squares`'s caller keeps it
src/main.dz:10:19: squares  region: `on start`; drop skipped
```

The list is built once, directly in `on start`'s region, and never copied. In C++ or Rust, the same function would build it on the heap.

## A variable that is replaced in a loop

A region is fast because everything in it is freed in one step, when it ends. That is no help to a variable that gets a new value again and again, and drops the old one each time. Here a new list replaces `latest` on each pass of the loop:

```dz
let mut latest = List<i32>()
for n in 1..1000 {
    latest = squares(n)
}
```

`on start`'s region can't end while the loop runs, so each old list would have to be freed by itself. So the compiler gives `latest` two regions and uses them in turn. Each new list is built in the one the old list isn't in, and then the old list's region is emptied in one step, ready for the next pass. The loop never holds more than two lists, and once both regions have grown big enough it asks the system for nothing more:

```text
src/main.dz:12:18: squares  region: one of two used in turn by `latest`
```

## The heap, when nothing else is safe

Some values come and go one at a time. This list keeps the last five messages:

```dz
let mut recent = List<String>()
for n in 1..1000 {
    recent.push(format!("message number {} of the day", n))
    if recent.len() > 5 {
        let _ = recent.remove_at(0)
    }
}
```

The message that `remove_at` takes out leaves the list, and could go anywhere from there. So the messages are on the heap, where each is freed by itself. `dz placements --heap` lists only what goes on the heap, with the reason:

```text
src/main.dz:4:21: String  heap: moved to `_`, once taken out of `recent` (line 6)
2 allocations: 1 on the heap, 0 in a shared region
```

Other values go on the heap because the compiler can't follow them: anything handed to C or C++ code, anything held in a static, and what an `Rc` holds.

## A value's home

The memory a value owns stays where it was first placed. That place, a region or the heap, is the value's **home**. Moving a value hands over ownership, not memory: `let b = a` copies a pointer, however much `a` owns.

So when the compiler creates a value, it must give it a home that lasts as long as every place the value will go. Inside one function, it can see every move. A string pushed into a list goes where the list lives:

```dz
let mut names = List<String>()
let name = String("Ada Lovelace, the first programmer")
names.push(name)
```

Both end up in `on start`'s region:

```text
src/main.dz:2:21: List<String>  region: `on start`; drop skipped
src/main.dz:3:16: String  region: `on start`; drop skipped
```

(The string is long on purpose. A string of 15 bytes or fewer, on a 64-bit target, is stored inside the `String` itself and allocates nothing.)

Across a call, the compiler doesn't look inside the function. It reads the function's first line, as it does for `kills`.

## Functions that keep what they are given

`push`'s first line says where the value it is given ends up:

```dz
pub fn push(&mut self, v: T) kills self@items sends v to self
```

`sends v to self` means: after the call, what `v` owns belongs to the list. That is how `on start` above knew to put the string where the list was.

Your own functions say it too. This one keeps a name in a list it was lent:

```dz
fn keep(names: &mut List<String>, name: String) kills names@items {
    names.push(name)
}
```

so the compiler asks for its first line to say so:

```text
error[DZ0421]: `keep` sends what `name` owns to `names`, and its `sends` clause does not say so
  │
2 │     names.push(name)
  │     ^^^^^^^^^^^^^^^^ `name`'s memory goes to `names` here
```

`dz fix` adds `sends name to names`. Without the clause, a caller could put the name in a region that ends before the list does, and the list would hold freed memory. With it, the caller gives the name a home that lasts as long as the list. A clause that claims more than the body does is an error too.

A function that makes a new value and puts it in a list it was lent builds the value in the list's home, wherever its caller put the list:

```dz
fn add_default(names: &mut List<String>) kills names@items {
    names.push(String("a name with more than fifteen bytes"))
}
```

The report says so:

```text
src/main.dz:6:16: String  home: where `names` lives
```

## Functions that return what they were given

A function can also return something it was given instead of something new. Then the result isn't built where the caller wants it, because it already exists somewhere. `in` says where:

```dz
fn longer(a: String, b: String) -> String in (a@home, b@home) {
    if a.len() >= b.len() {
        return a
    }
    return b
}
```

`@home` is a value's home, named the way `@items` named a list's items on the previous page. `in (a@home, b@home)` says the result lives wherever the caller put `a` or `b`, so the caller keeps it there rather than treating it as new. `List`'s `pop` says the same of the item it takes out: `-> T? in self@home`. As with `sends`, leaving the clause out is an error, and `dz fix` writes it.

## Code that must not touch the heap

Some code must never call `malloc`: an audio callback, a physics step, anything with a deadline. Mark it `#[no_heap]`, and the compiler checks that nothing it does, and nothing it calls, goes on the heap:

```dz
#[no_heap]
fn record(n: i32, history: &mut List<i32>) kills history@items {
    let mut squares = List<i32>()
    squares.push(n * n)                 // fine: in this function's region
    history.push(n * n)
}
```

A list the function makes is in its own region. A list it was lent grows wherever its caller put it, which may be the heap:

```text
error[DZ0437]: `record` is `#[no_heap]`, and this allocates on the heap
  │
1 │ #[no_heap]
  │ ---------- marked here
  ·
5 │     history.push(n * n)
  │     ^^^^^^^^^^^^^^^^^^^ `push` grows `history`, which its caller placed, maybe on the heap
```

A call to a function that uses the heap is refused the same way, pointing at the call and at the allocation inside it. What C and C++ code allocate inside themselves is not checked.

## What this costs

**Dazzle gives up:**

- **Choosing for yourself.** You can't put a value in an arena of your own, or write your own allocator. To change where something goes, you change the shape of the code, guided by the reason `dz placements` gives. Code that wants raw memory calls C's `malloc`.
- **Some memory.** A region gives its memory back only when it ends, and each thread keeps some memory ready for regions that run again and again. So a program can use more memory at its peak than the same program on the heap. Dazzle trades that for speed.
- **Some heap use you could avoid by hand.** When the compiler can't prove a region is safe, it uses the heap, including some cases a person can see are fine. `dz placements --heap` lists them.
- **Stability.** Where a value goes can change between releases, so code marked `#[no_heap]` may need changing after an upgrade.
- **Longer signatures.** A function that keeps or returns what it was given says so with `sends` or `in`. `dz fix` writes them for you.

**Dazzle gets:**

- Code that reads as if everything were on the heap, but mostly isn't. Most allocations are a pointer moving forward, and a function's memory is freed in one step.
- No allocator parameters, and no lifetimes.
- No way to get it wrong. Where a value goes is checked like a reference, so a value never outlives its region. Build with `[build] regions = false` and everything goes on the heap instead; the program prints the same, so the two are easy to compare.

Code that runs on several threads at once needs one more kind of region, which [Threads](/tour/threads/) explains.

The rules are in the specification, [§14.6](/spec/14-memory-and-allocators/#146-placement-by-the-compiler) and [§6.7](/spec/06-value-semantics-ownership-copy/#67-ties-and-kills-clauses). Next: [threads](/tour/threads/).
