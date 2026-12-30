---
title: Errors
description: How a Dazzle function says it can fail, and how each call handles the failure with `or`. No exceptions and no result type; the same `or` takes a value out of an optional.
---

A function that can fail says so in its signature, and each call to it deals with the failure right where the call is made, with `or`. Dazzle has no exceptions and no result type.

In short:

- `!->` in a signature marks a function that can fail. It belongs to the signature, not to the return type, so there is no "result" value you can keep and look at later. In C++ an exception is invisible at the call; in Rust a `Result` is a value you can store and pass around.
- Every call to such a function ends in `or`, which says what to do if it fails: use another value, pass the failure up, or handle it in a block. Leaving it out is a compile error.
- The same `or` takes the value out of an optional (`T?`), a value that may be missing.
- Every failure has the same type, `Error`: a code, a message and the line that made it. It is a value like any other, which you can keep in a list.

## A function that can fail

Write `!->` where the return type goes. On success, return a value as usual. On failure, return `error(…)`, which takes a message formatted like `println!`:

```dz
fn half(n: i32) !-> i32 {
    if n % 2 != 0 {
        return error("{} is odd", n)
    }
    return n / 2
}
```

## Handling the failure with `or`

Every call to `half` ends in `or`, which says what happens if it fails. The simplest thing is a value to use instead:

```dz
let a = half(8) or 0
let b = half(7) or 0
println!("{} {}", a, b)           // prints 4 0
```

`or return` passes the failure on to the caller. Only a function that can fail itself may do this, since the failure needs somewhere to go:

```dz
fn quarter(n: i32) !-> i32 {
    let h = half(n) or return
    return half(h) or return
}
```

A block after `or` handles the failure there. Name the error before `->` to look at it, and end the block with the value to use:

```dz
let c = quarter(6) or { e ->
    println!("failed: {}", e.message)     // prints failed: 3 is odd
    -1
}
```

And `or ignore` drops the failure on purpose. It gives no value, so it only works on a call whose result you don't keep:

```dz
half(3) or ignore
```

All of these follow one rule: what comes after `or` must either give a value of the right type, or leave, by `return`, `break`, `continue` or `panic!`.

A function of your own can leave too. `#[no_return]` says that it never comes back to its caller, and the compiler holds its body to that:

```dz
#[no_return]
fn die(why: &str) {
    eprintln!("{}", why)
    Process::exit(1)
}

on start() {
    let level = find_level("cave") or die("there is no level called cave")
    level.play()
}
```

## A failure must be handled at the call

There is no type that holds a failure, so there is nowhere to keep one for later. A call with no `or` is an error:

```text
error[DZ0510]: fallible call not consumed
  │
9 │     half(7)
  │     ^^^^^^^ this may fail, and the failure is discarded
```

This is the main difference from other languages. With exceptions, any call might leave the function, and nothing at the call says which ones can; many game and embedded projects turn C++ exceptions off for that reason, and for their cost. With Rust's `Result`, a failure is an ordinary value that can be stored and handled somewhere far from the call. In Dazzle, a failure is handled at the line that caused it, and you can see at each call that it can fail.

An optional value is different: a missing value is ordinary data, so `T?` is a type you can store, as shown below.

## The `Error` type

An `Error` holds a code, a message, and the file and line where it was made. The code is a number; your own enum, converted with `as u32`, gives the codes names. Pass it as the first argument to `error`:

```dz
enum Failure : u32 {
    Odd = 1
    Negative
}

return error(Failure::Odd, "{} is odd", n)
```

```dz
half(7) or { e ->
    println!("code {}: {}", e.code, e.message)               // prints code 1: 7 is odd
    println!("at {}:{}", e.location.file, e.location.line)   // prints at src/main.dz:11
}
```

The location tells you most of what a stack trace would, and costs nothing at run time. The message is a `String` the error owns, so an error can be kept, put in a `List<Error>` to report at the end, or sent to another thread, and its message stays its own. The compiler puts the message where the caller keeps the error, as it places any value: an error handled on each pass of a loop goes in that pass's memory, and one passed up with `or return` goes where the caller's caller keeps it. A message of up to fifteen bytes fits inside the `String` and allocates nothing. Every function that can fail uses this one type, so passing a failure up never needs a conversion from one error type to another.

## A fallback that can fail

If the fallback can fail too, it gets its own `or`, inside braces:

```dz
let b = half(5) or { half(7) or -1 }
```

Writing the two in a row, `half(5) or half(7) or -1`, is an error (`DZ0510`): the first call's `Error` would be lost without a word. The braces show which `or` belongs to which call.

## An `on start` that can fail

`on start` may be written `!-> void`, and then every call in it can end in `or return`. If it fails, the program prints the error and where it was made to standard error, and exits with 1:

```dz
on start() !-> void {
    let level = File::read_text(&Path("level.txt")) or return
    println!("{} bytes", level.byte_len)
}
```

## Leaving without the error

In a function that can't fail, `or { return }` leaves and loses the error with no sign of it, so the compiler warns. Say that you meant it, with `ignore`, or use the error:

```dz
let h = half(n) or { return }             // warning[DZ0912]: this `return` drops the error without saying so
let h = half(n) or { ignore; return }     // fine
```

## Missing values: `T?`

`T?` is a value that may be missing, written `none` when it is. Unlike a failure, it is an ordinary type: it can be stored in a variable, a field or a list. Returning a plain `T` from a function that returns `T?` is the case where the value is there:

```dz
fn find(numbers: &List<i32>, target: i32) -> usize? {
    for i in 0..numbers.len() {
        if numbers[i] == target {
            return i
        }
    }
    return none
}
```

The value comes out with the same `or`, which here has no `Error` to name:

```dz
let a = find(&numbers, 7) or 99
let b = find(&numbers, 5) or 99
println!("{} {}", a, b)           // prints 1 99
```

Several can be tried in a row, and the first that holds a value gives it. Where the last is a `T?` too, so is the whole:

```dz
let c = find(&numbers, 7) or find(&numbers, 5) or 99    // the first found, or 99
let d = find(&numbers, 7) or find(&numbers, 5)          // still a `usize?`
```

To ask without taking it out, compare it: `at == none` is whether it is missing, and `at == 1` whether it holds 1. When both cases go on, `if let` takes the value out for one block, with `else` for the other:

```dz
if let i = find(&numbers, 4) {
    println!("found at {}", i)    // prints found at 0
} else {
    println!("not found")
}
```

`if let` doesn't take a call that can fail: its `else` would lose the error.

A C pointer, which may be null, is unwrapped with `or` in the same way; [C and C++](/tour/cpp-interop/) covers pointers.

## A function that can fail, as a value

A function type can say `!->` too, and a call through it ends in `or` like any other:

```dz
fn apply(step: fn(n: i32) !-> i32, n: i32) -> i32 {
    return step(n) or -1
}

println!("{} {} {}", apply(half, 6), apply(half, 7), apply(double, 7))   // prints 3 -1 14
```

A function that can't fail, like `double`, may be passed where one that can is expected. The other way round is an error, since the caller would not know to handle the failure.

## Panics are not errors

Some things should never happen in a correct program: an index out of range, a failed assertion, a broken invariant, running out of stack. These are bugs, not errors, and they **panic**: the program stops with a message and the line, and in a debug build with each function that was running, innermost first, at the line it had reached. You can panic yourself with `panic!`:

```dz
if amount < 0 {
    panic!("negative damage: {}", amount)
}
```

```text
panic: negative damage: -1
  at src/main.dz:3:9
stack, innermost first:
  game::take_damage at src/main.dz:3
  game::main at src/main.dz:9
```

Errors are for what your program doesn't control: files, parsing, user input. Running out of memory is a panic too, so ordinary code doesn't need `or return` on every allocation. A panic never unwinds the stack, and a C++ exception that reaches Dazzle from a library becomes a panic at the call.

## What this costs

- **One error type.** A function can't declare its own kinds of error, so the compiler can't check that a caller has handled each kind. You compare `e.code` instead. A syntax for typed errors is reserved, should a real need appear.
- **`or` at every call.** An exception passes through a function with nothing written; in Dazzle, each call that can fail says what happens, even if it is only `or return`.
- **A message is written when the error is made.** A function that fails on most calls of a hot loop writes its message each time, into memory the error owns. A program that never fails pays nothing.

The full rules are in [§9 Errors and absence](/spec/09-errors-and-absence/). Next: [Types and generics](/tour/types-and-generics/).
