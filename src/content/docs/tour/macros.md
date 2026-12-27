---
title: Macros
description: How Dazzle's macros work. A macro is a pattern and the code it expands to, its own local names never clash with yours, and no code runs at compile time, so the editor still understands every invocation.
---

A macro writes code for you. It has a pattern, which says what a use of the macro looks like, and an expansion, which is the code that takes its place.

In short:

- A macro is a pattern and an expansion, and nothing more. No code of yours runs while the program compiles. Rust has macros like these (`macro_rules!`) and also procedural macros, which are Rust programs the compiler runs; Dazzle has only the first kind.
- A macro that stands for an expression or a statement is called like a function, with a `!`: `max!(a, b)`. A macro that writes declarations, such as a struct, is written with a `#` in front: `#record Point(x, y)`.
- Unlike a C `#define`, a macro is **hygienic**: a local variable it declares can't clash with one of yours.
- The compiler knows the shape of every macro call before it expands it, so the editor completes and hovers inside one, and an error points at the code you wrote.

## A first macro

A macro is declared with `macro`, its name, and the kind of code it stands for. Here it is `expr`, an expression. The `pattern` says what goes between the parentheses, and `expand` is the code that replaces the call:

```dz
macro max -> expr {
    pattern { ( $a: expr , $b: expr ) }
    expand {
        let a = $a
        let b = $b
        if a > b { a } else { b }
    }
}
```

You call it with a `!` after its name:

```dz
println!("{}", max!(3, 7))          // prints 7
```

`$a: expr` is a **capture**. It reads like a parameter: a name, then what it matches, here any expression. Every other token in the pattern, like `(` and `,`, has to be there exactly as written. In `expand`, `$a` puts back what was captured, and an expression goes back as one value: `$a * $a` with `1 + 2` is 9, as if you had written the brackets.

A capture written twice still runs twice: `if $a > $b { $a } else { $b }` would call `roll()` twice in `max!(roll(), 1)`. That is why `max!` binds each capture once with `let`. An expression macro may start with `let`s, and its last expression is its value, as in any `{ … }` block used as a value: `let total = { let base = price * count; base + base / 10 }`. The `a` and `b` belong to the macro, so `max!(a, 7)` still reads your own `a` (see hygiene, below).

A capture can match an expression (`expr`), a name (`ident`), a `type`, a `literal` such as a number or a string, one statement (`stmt`), a `{ … }` `block`, the statements inside a block (`code`), or one declaration (`decl`). Each one is read by the compiler's ordinary parser. So a type you pass to a macro gets the same error messages and the same completion as a type written anywhere else. Between the captures, the editor completes the words of the macro's pattern that may come next where you are typing.

## Repeating parts

A capture written `[,]expr` matches any number of expressions with commas between them. In `expand`, `#for` writes its body once for each one:

```dz
macro sum -> expr {
    pattern { ( $xs: [,]expr ) }
    expand { 0 #for x in $xs { + $x } }
}

println!("{}", sum!(1, 2, 3, 4))    // prints 10
```

The other shapes are written the way types are. `$x: expr?` is an optional capture, and `#if $x { … }` writes code only when it matched. A bigger pattern can name its pieces with `syntax` rules, like small grammars, and use them as kinds. The `#` in `#for` and `#if` always means the same thing in Dazzle: the compiler does something here, while it builds the program.

## Statement macros and hygiene

A `stmt` macro stands for one or more statements. This one swaps two variables through a temporary:

```dz
macro swap -> stmt {
    pattern { ( $a: ident , $b: ident ) }
    expand {
        let tmp = $a
        $a = $b
        $b = tmp
    }
}
```

Now call it on a variable that is itself named `tmp`:

```dz
let mut tmp = 1
let mut other = 2
swap!(tmp, other)
println!("{} {}", tmp, other)       // prints 2 1
```

With a C `#define`, the macro's `tmp` and yours would become the same variable, and the swap would go wrong. In Dazzle, a local variable that a macro declares belongs to the macro. You can see this with `dz expand`, which prints a file with every macro call replaced by its expansion. The macro's `tmp` has been given a name of its own:

```dz
let tmp·2 = tmp
tmp = other
other = tmp·2
```

The full rule:

- Local variables a macro declares are its own.
- Code you pass in keeps your scope, so it can still use your variables.
- Anything else a macro declares, such as a struct or a function, is an ordinary declaration that you use by name.
- Any other name in the expansion is looked up where the macro was declared. So a library's macro can use the library's own types without your code knowing about them.

## Declaration macros

A `decl` macro writes declarations: structs, functions, methods. You invoke it with `#` and its name, and the invocation runs to the end of the line, or across several lines inside braces. This one writes a struct with an `f32` field for each name it is given:

```dz
macro record -> decl {
    pattern { $name: ident ( $fields: [,]ident ) }
    expand {
        struct $name {
            #for f in $fields { pub $f: f32 = 0 }
        }
    }
}
```

`#record Point(x, y, z)` then becomes this, as `dz expand` prints it:

```dz
struct Point {
    pub x: f32 = 0
    pub y: f32 = 0
    pub z: f32 = 0
}
```

Bigger macros work the same way. The repository's [`machine` test](https://github.com/dazzle-lang/Dazzle/tree/master/tests/run/machine) has a state machine written as a macro: from a list of states it writes a struct for each one, a union of them and a `step` method. It isn't a feature of the language: it is about sixty lines in the program's own code.

A macro is private to its module unless it is declared `pub macro`. Another project then calls it through the dependency's name, like anything else it exports.

## When a macro call is wrong

A call that doesn't fit the pattern is an error at the first token that doesn't fit:

```text
error[DZ0602]: expected `,`, found `7`
  │
1 │ macro max -> expr {
  │       --- `max!` is declared here
  ·
8 │     println!("{}", max!(hp 7))
  │                            ^ expected `,` here
```

This works because matching never goes back to try another way: an optional or repeated part is taken exactly when the next token can start it. The compiler, and the editor, always know which part of the pattern they are in.

Once a call matches, every error points to where its code was written. A mistake in code you passed in, such as `max!(hp, mana)` where there is no `mana`, is reported at `mana`, as if there were no macro. A mistake in code the macro itself wrote is reported at the call, with a note saying "in expansion of `max!`". A macro can also refuse a call on purpose, with `#error` and a message of its own.

## `println!` is a macro too

`print!`, `println!`, `eprintln!`, `format!` and `panic!` are the compiler's own macros. That is why they have a `!`: the format string is read when the program is compiled, not when it runs. A placeholder with no value is a compile error, not garbage on the screen as with C's `printf`:

```text
error[DZ0526]: this format string has 2 placeholders but 1 argument was given
  │
3 │     println!("{} of {}", hp)
  │              ^^^^^^^^^^ 2 `{}` here
```

So are `log_debug!`, `log_info!`, `log_warn!` and `log_error!`, which write to the program's log ([Tooling](/tour/tooling/#logging)).

A function of your own that takes a format string is written as a macro too. It hands the string on to `println!`, which checks it against the arguments the caller wrote.

`#profile("physics") { … }`, which times a block ([Tooling](/tour/tooling/#profiling)), is the compiler's own as well. None of these names can be given to a macro of yours.

## Choosing code when the program is built

Two more `#` forms work at compile time, though they are not macros.

`#if` keeps some code in the build and leaves the rest out, depending on **build flags**. The compiler sets flags such as `DEBUG`, `RELEASE`, `OS_WINDOWS`, `OS_LINUX`, `OS_MACOS` and `OS_WEB`, and a project can declare its own in its `dazzle.toml`:

```dz
#if OS_WINDOWS {
    fn hello() { println!("hello, Windows") }
} #else {
    fn hello() { println!("hello, somewhere else") }
}
```

A misspelled flag is an error, not a flag that is quietly off. The branch that is left out is still parsed, but not type-checked, so it can use things that exist only on another system.

`#load` puts a file's text into the program when it is built, and `#load_bytes` its bytes. The path is relative to the source file:

```dz
const MONSTERS: &str = #load("../data/monsters.txt")

for name in MONSTERS.lines() {
    println!("{}", name)            // prints goblin, then orc, then troll
}
```

The file costs nothing when the program runs, and a game built for a browser, which has no files of its own, has it too.

## Why declarative

A procedural macro in Rust, or `comptime` code in Zig, is a program that the compiler runs. It can produce anything, so the editor can't know what a call means until it has run it. A declarative macro states its grammar up front. The editor can read a call as you type it, complete inside it, and put errors in the right place, without running anything.

Macros are also expanded early: after a file is parsed, before any name in it is looked up. A macro sees only tokens, never types. So each module can be expanded on its own, and the result never depends on the order in which the compiler checks things.

## What this costs

- **No code runs at compile time.** A macro rearranges the code it is given, but it can't compute anything, such as filling a lookup table in a loop. Generic code covers what changes by type ([Types and generics](/tour/types-and-generics/)), `#if` covers build settings, and `#load` brings in data.
- **A macro can't ask about a type.** It can't be given a type `T` and loop over its fields. A macro that writes code for each field has to be given the struct's declaration itself, and read the fields from that.
- **Names can't be glued together.** Every name a macro declares is either written in it or passed to it, so there is no way to build `get_hp` out of `get_` and `hp`.
- **A capture is code, not a value.** If a macro writes it twice, it runs twice, as in C's and Rust's macros. Bind it once with `let`, as `max!` does, or `let a = &$a` to only read it.

The rules are in [§12 Metaprogramming](/spec/12-metaprogramming/), with hygiene in [§12.4](/spec/12-metaprogramming/#124-hygiene) and format strings in [§12.9](/spec/12-metaprogramming/#129-format-strings). Next: [the standard library](/tour/standard-library/).
