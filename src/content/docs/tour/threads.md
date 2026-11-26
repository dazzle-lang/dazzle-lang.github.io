---
title: Threads
description: How Dazzle runs code at the same time without data races. A parallel for loop on every core, a parallel block for systems side by side, Send and Share, #[main_thread], atomics, a mutex and threads of their own, checked at compile time.
---

Dazzle keeps its promise when code runs at the same time: **a program with no `unsafe` has no data race**, checked at compile time. Code that runs on one thread is not changed by any of it. A `&mut` beside a `&` is still allowed there, and the stricter rules apply only where code runs at the same time.

The model is a game engine's job system, as Unity's ECS and EnTT have it: **a loop whose passes run on every core**, and **systems that do not interfere run side by side**. Making a single-threaded program parallel means writing those two things where you want them. Its types stay as they are.

:::note[Part of 0.3]
Threads are being built for 0.3. Everything on this page runs in the compiler on `master` today. [What is not built yet](#what-is-not-built-yet) lists the rest.
:::

## A loop on every core: `parallel for`

Put `parallel` in front of a `for`, and its passes run on every core. Each pass is given an element no other pass is given:

```dz
struct Particle {
    pub x:     f32
    pub speed: f32
    pub trail: List<f32>
}

fn main() {
    let mut particles = List<Particle>()
    for i in 0..10000 {
        particles.push(Particle{ x: 0.0, speed: i as f32 * 0.01, trail: List<f32>() })
    }
    let dt: f32 = 0.5
    for _ in 0..3 {
        parallel for &mut p in particles {
            p.x += p.speed * dt
            p.trail.push(p.x)
        }
    }
    let last = &particles[9999]
    println!("{} after {} steps", last.x, last.trail.len())
}
```

```text
149.985 after 3 steps
```

The head is a `for`'s, bindings and all: `&mut p`, `&p`, a copy, a tuple taken apart, or a pass count from `indexed()`, which counts the element's place in the whole loop. It loops over a range, an array, a slice or a `List`, and over any container whose iterator implements `std`'s `ParallelIterate`. The passes are split into one range per core, and the loop ends when every pass has, so what follows sees every pass's writes.

Since the passes run at once, the compiler holds the body to four rules:

- **A pass writes only its own element.** Anything else the body uses from outside the loop is shared by every pass, so it may be read and never written.
- **A pass reads the container it loops over only through its element**, when the passes write their elements: another pass may be writing the rest.
- **A pass ends at the end of the body, or by `continue`.** `break`, `return` and `or return` cannot stop the other passes, so they are errors. A loop inside the body may still `break` out of itself.
- **What a pass reads from outside the loop is `Share`**, and the element is `Send` (see [below](#what-may-cross-send-and-share)).

Keeping the best score in a local breaks the first rule, since every pass would write it at once:

```dz
fn main() {
    let mut scores = [3, 1, 4, 1, 5, 9]
    let mut best = 0
    parallel for &mut s in scores {
        s *= 2
        if s > best {
            best = s
        }
    }
    println!("{}", best)
}
```

```text
error[DZ0430]: a pass of `parallel for` writes `best`, which every pass shares
  ┌─ src/main.dz:7:13
  │
7 │             best = s
  │             ^^^^ written by every pass at once
  │
  = help: the passes run at the same time, so each writes only the element it is given; change what the loop needs before or after it, or keep it in the element (spec §22.3)
```

Work out the best after the loop, or keep it in an [atomic](#threads-of-their-own-atomics-and-a-mutex).

## Systems side by side: `parallel { … }`

A `parallel` block runs a few calls at the same time and ends when every one has:

```dz
struct World {
    pub positions: List<f32>
    pub speeds:    List<f32>
    pub names:     List<String>
}

fn physics(positions: &mut List<f32>, speeds: &List<f32>, dt: f32) {
    for i, &mut p in positions.indexed() {
        p += speeds[i] * dt
    }
}

fn label(names: &mut List<String>, count: usize) kills names@items {
    for i in 0..count {
        names.push(format!("unit {}", i))
    }
}

fn main() {
    let mut w = World{ positions: List<f32>(), speeds: List<f32>(), names: List<String>() }
    for i in 0..100 {
        w.positions.push(0.0)
        w.speeds.push(i as f32)
    }
    parallel {
        physics(&mut w.positions, &w.speeds, 0.5)
        label(&mut w.names, 100)
    }
    println!("{} {}", w.positions[99], w.names[99])
}
```

```text
49.5 unit 99
```

Each line is one call that returns nothing. Every argument is evaluated first, on the block's thread; then the first call runs there and each other call on a thread of its own. **A place one call writes is touched by no other call.** Two calls may read the same place, and two fields of one value are apart, so `physics` and `label` above share `w` without conflict. A call that reads what another writes is refused, naming both:

```text
error[DZ0424]: `physics` writes `w.positions`, which `report` reads at the same time
   ┌─ src/main.dz:39:16
   │
38 │         physics(&mut w.positions, &w.speeds, 0.5)
   │                 ---------------- `physics` writes `w.positions`
39 │         report(&w.positions)
   │                ^^^^^^^^^^^^ `report` reads `w.positions`
   │
   = help: the calls in `parallel` run at the same time, so a place one of them writes is touched by no other: give each call memory of its own, or call these two one after the other (spec §22.3)
```

Two systems that need the same data run one after the other, or one reads last frame's copy.

## What may cross: `Send` and `Share`

Two traits say what may reach another thread. The compiler works both out from a type's fields, as it works out whether a type is plain data:

- **`Send`**: a value may move to another thread, or be lent to it as `&mut`.
- **`Share`**: a value may be read through `&` by several threads at once.

Numbers, `bool`, plain structs and arrays of them are both, and so are `List`, `String`, `HashMap` and the other containers when their elements are. A raw pointer that is not `own` makes a type neither, since what it points at may be anyone's. So does an `Rc`, whose count threads do not update together yet, and a view. Only `std` implements either trait by hand, for the types that synchronise. An error names the field that stops a type: "its field `m_header` holds a raw pointer".

This is why the promise holds: `&T` is read-only all the way down, so nothing a `Share` value reaches through `&` is written outside `unsafe`.

## Statics and C: `#[main_thread]`

A static is reached by name, not through an argument, so the rules between calls cannot see it. A function that touches a plain static, or calls C that its library's recipe does not mark `thread_safe`, says so with `#[main_thread]`, and so does every function that calls one. Such a function never runs in a parallel loop, a `parallel` block or a thread of its own:

```dz
static FRAMES: u64 = 0

#[main_thread]
fn tick() {
    FRAMES += 1
}

fn main() {
    let mut speeds = [1.0, 2.0, 3.0]
    parallel for &mut s in speeds {
        s *= 0.5
        tick()
    }
}
```

```text
error[DZ0598]: a pass of `parallel for` runs on another thread, and this needs the main thread
   ┌─ src/main.dz:12:9
   │
12 │         tick()
   │         ^^^^^^ calls `tick`, which runs on the main thread only
   │
   = help: the passes run on several threads at once, so none may touch a plain static or call C that needs the main thread; do it before or after the loop (spec §22.3, §22.5)
```

The attribute is checked against the body both ways, as a `kills` clause is, and `dz fix` writes it. raylib and SDL need the main thread, so a game's drawing code says `#[main_thread]` and its update code does not. A `drop` may be `#[main_thread]` too, for a type that gives back what a GPU or a window made, and a value of such a type then never leaves the main thread. A static needs nothing when its type synchronises (an atomic or a `Mutex`), and nor does one that is `#[thread_local]`.

## Threads of their own, atomics and a mutex

`spawn(entry, args…)` runs `entry(args…)` on a new thread and returns a `Thread`, whose `join()` waits for it. It takes any number of arguments, each of its own type, through a [type parameter pack](/tour/types-and-generics/#any-number-of-types-packs); they move to the thread, so each must be `Send`. A thread shares what it finds through an **`Atomic<T>`**, for a `bool` or an integer, or a **`Mutex<T>`**, whose `lock()` returns a guard that unlocks when it is dropped:

```dz
static DONE: Atomic<u32> = Atomic<u32>(0)

static TOTAL: Mutex<u64> = Mutex<u64>(0)

fn sum_range(first: u64, last: u64) {
    let mut sum: u64 = 0
    for n in first..last {
        sum += n
    }
    let mut held = TOTAL.lock()
    let total = held.get_mut()
    total += sum
    DONE.add(1)
}

fn main() {
    let mut low = spawn(sum_range, 0, 500000)
    let mut high = spawn(sum_range, 500000, 1000000)
    low.join()
    high.join()
    let held = TOTAL.lock()
    println!("{} jobs, total {}", DONE.load(), held.get())
}
```

```text
2 jobs, total 499999500000
```

- **`Atomic<T>`** has `load`, `store`, `swap`, `compare_exchange`, and `add` and `sub` for integers. Every operation is sequentially consistent.
- **`Mutex<T>`**: `get()` and `get_mut()` on the guard are tied to it, so a reference into the value cannot outlive the lock. There is no poisoned state, since a panic on any thread ends the program, and a mutex is not reentrant.
- **A `Thread` dropped without `join()` detaches**: the thread runs on, and ends with the program.

## Where memory goes

Dazzle places memory where the code that makes it can see it is safe, often in a region of the function rather than on the heap ([memory placement](/tour/memory-placement/)). A region is used by one thread at a time, so anything another thread may grow goes on the heap. That covers a container lent `&mut` to a call in a `parallel` block, a list whose elements a `parallel for` grows, what a pass makes, and a value given to `spawn`.

A function that hands a parameter to such code says so with **`lends`**, so its callers know to put what they give it on the heap:

```dz
fn update(enemies: &mut List<Enemy>, dt: f32) kills enemies[*].seen@items lends enemies {
    parallel for &mut e in enemies {
        think(e, dt)          // grows `e.seen`, on whichever thread the pass runs
    }
}
```

It is held to the body as `kills` is, and `dz fix` writes it. Only what may own memory counts: lending a list of `f32` to a loop that only writes numbers needs no `lends`. Nothing is locked or checked at run time. A program pays for threads only in what it gives them.

## What is not built yet

| | |
|---|---|
| An `Rc` or a `Weak` in parallel code. It is refused for now; its counts will be atomic in a program that runs anything at once, and plain in one that does not | [T-0266](https://github.com/dazzle-lang/Dazzle/blob/master/docs/tasks/T-0266-rc-or-weak-in-parallel-block.md) |
| Results from a `parallel` block: each call returns nothing, and writes its result through a `&mut` argument | [T-0267](https://github.com/dazzle-lang/Dazzle/blob/master/docs/tasks/T-0267-parallel-block-hands-back-its-calls.md) |
| A `parallel for` over an ECS query keyed by component type, `parallel for _, &mut p, &v in w.query<&mut Position, &Velocity>()` | [§22.8](/spec/22-threads/#228-queries-keyed-by-type) |
| Jobs a program hands the pool of workers itself, with dependencies between them: the rest of the job system | [T-0011](https://github.com/dazzle-lang/Dazzle/blob/master/docs/tasks/T-0011-threads-mutex-atomics-job-system.md) |
| A way for a `parallel for` to collect, such as two units striking one target | [§22.3](/spec/22-threads/#223-running-at-the-same-time) |
| A function given a `&mut` and a `&` to one value, which then writes through one and reads through the other at the same time. Dazzle allows both to reach one function on one thread, so this is a data race safe code can still write | [T-0268](https://github.com/dazzle-lang/Dazzle/blob/master/docs/tasks/T-0268-two-parameters-that-may-be-one.md) |
| The whole test suite run under ThreadSanitizer in CI | [T-0248](https://github.com/dazzle-lang/Dazzle/blob/master/docs/tasks/T-0248-threadsanitizer-job-in-ci.md) |

## Why it works this way

**Why not Rust's rule everywhere?** Rust keeps memory shared or changed, never both, on every thread. Dazzle allows a `&mut` beside a `&` on one thread, which game code leans on, and that is sound only on one thread. So the stricter rule applies only between code that runs at once, where it is needed, and single-threaded code keeps how it works.

**Why keywords and not library calls?** A `parallel for` reads as the loop it was, with one word added, and the compiler checks its body where it is written. That needs no closures and no macros.

**The costs:** the stricter rule refuses some programs that would be fine, such as two calls that touch the same list in places that never meet. A function that touches a static is `#[main_thread]` even when nothing else runs. And an `Rc` cannot reach parallel code until its counts are atomic.

## In the specification

[§22 Threads](/spec/22-threads/) has the rules: [what may cross](/spec/22-threads/#222-send-and-share), [running at the same time](/spec/22-threads/#223-running-at-the-same-time), [`#[main_thread]`](/spec/22-threads/#225-statics-and-c-main_thread), [placement](/spec/22-threads/#226-placement) and [`lends`](/spec/22-threads/#2212-lending-to-a-block-lends). The design is [D-0096](/decisions/d-0096-threads-safe-multithreading-built-on-ties/), and the spellings are [D-0118](/decisions/d-0118-parallel-block-keyword-runs-calls-at/) for the block, [D-0119](/decisions/d-0119-lends-p-function-says-it-gives/) for `lends` and [D-0120](/decisions/d-0120-parallel-for-parallel-loop-keyword-in/) for the loop.
