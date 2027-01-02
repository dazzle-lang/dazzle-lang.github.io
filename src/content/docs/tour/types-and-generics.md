---
title: Types, generics and traits
description: Dazzle's types, from numbers and structs to unions, traits, generics, packs, reflection and closures, and the decisions behind each.
---

Dazzle's types will look familiar if you know C++ or Rust: numbers, structs with methods, interfaces and generics. What differs is a handful of rules around them.

In short:

- Numbers never convert on their own, and every variable starts out with a value.
- A struct's fields are private unless marked `pub`, and the compiler enforces it.
- A generic function says what its type parameter can do, and is checked once, where it is written. A mistake is reported in your code, not at some use of it.
- Reflection and dynamic dispatch add nothing to your values: a struct is the same size with them as without.

## Numbers don't convert on their own

Dazzle has the usual number types: `i8` to `i64`, `u8` to `u64`, `f32` and `f64`, and `isize` and `usize` for sizes. To turn one into another, you write `as`:

```dz
let count: i32 = 7
let big: i64 = count as i64
let half: f32 = count as f32 / 2      // 3.5
```

There is no implicit conversion, not even a widening one that can't lose anything:

```text
error[DZ0501]: expected `i64`, found `i32`
  │
3 │     let big: i64 = count
  │                    ^^^^^ this is `i32`
```

The one exception is a literal: the `2` above takes the type it is used as.

Silent conversions are one of the most common sources of bugs in C++ game code: an `int` that quietly becomes a `float`, or a negative number that becomes a huge unsigned one. Forbidding them costs an `as` you can see.

A sum that doesn't fit its type stops the program while you develop: adding 1 to an `i8` holding 127 is a panic that names both numbers and the line. In a `--release` build it wraps around, to -128. In C++ that is undefined for signed numbers. Methods like `saturating_add`, `checked_add` and `wrapping_add` say what you want instead, in both builds ([Safety](/tour/safety/#arithmetic-is-defined) has more).

Float arithmetic gives the same bits everywhere, whatever the processor and the C compiler, in debug and release builds alike. So a game that saves a seed and the player's input can play the same match again on another machine. That covers `+`, `-`, `*`, `/`, `%` and `sqrt`. `sin`, `exp` and their like come from the system's C library, and their last digits may differ.

## Structs and default values

A struct's fields can have default values. A struct literal may leave fields out, and they take their defaults:

```dz
struct Point {
    pub x: i32 = 0
    pub y: i32 = 0
}

let p = Point{ x: 3 }       // p.y is 0
```

A literal names all of its values or none of them: `Point{ 3, 4 }` goes by the fields' order, and `Point{ x, y: 4 }` is an error (`DZ0558`), so write `x: x`. The values run in the order you write them, then the defaults of the fields you left out.

Where the compiler already knows which struct is wanted, a parameter's type, a `return` or a typed `let`, the literal can leave the name out and start with a dot. Its fields may be named or in order, and a constant of that struct is `.NAME`:

```dz
fn draw_at(p: Point) { … }

draw_at(.{ x: 10, y: 20 })
draw_at(.{10, 20})
let start: Point = .ORIGIN       // Point::ORIGIN
```

With nothing to say which struct, `let p = .{1, 2}`, it is an error that asks for the name.

A field with no `= …` takes its type's default: 0 for a number, an empty `List` or `String`. A local declared without a value gets the defaults too, so `let origin: Point` is the point (0, 0). There is no uninitialised memory anywhere in Dazzle, so the C++ bug of reading a variable nobody set can't happen.

A function and a reference have no default, since neither is ever null. A field `on_click: fn()` must be given a value, or a default of its own, `= nothing`. Write `(fn())?` for a function that may be missing. An `enum` starts as its variant that is 0, so one with no such variant has no default either.

The fields are laid out in memory in the order you write them, as C lays out the same struct. The compiler never reorders them, so a Dazzle struct can be passed to C code that declares the same fields.

A struct can't hold another of itself, which would have no size. `Box<Node>` holds one kept elsewhere, or none, and `List<Node>` any number of them.

## Arguments by name

A call can name its arguments the way a struct literal names its fields. Those passed by position come first, then those passed by name, in any order, and a parameter with a default can be left out wherever it is:

```dz
fn rect(x: i32, y: i32, w: i32 = 10, h: i32 = 20, color: Color = WHITE) { … }

rect(1, 2)                       // w, h and color take their defaults
rect(1, 2, h: 5)                 // w still takes its default
rect(y: 2, x: 1, color: RED)
```

It's most useful against C functions that take many numbers in a row, where swapping two still compiles: `draw_rectangle(x, y, width: 50, height: 20, color: RED)`. Naming is the caller's choice, and a call written by position stays as it is.

The arguments run in the order you write them, and the compiler checks moves in that order too, so `join(b: s.clone(), a: s)` copies `s` before it moves it. A name the function doesn't have, or a parameter given twice, is an error. Through a trait, a method's parameters have the trait's names; called on the type itself, they have the names its `impl` gives them. A function value or a closure has no names, so pass its arguments by position.

The names of a public function's parameters are part of what it promises: renaming one breaks a caller that names it.

## Private by default

A field without `pub` is private. Only the struct's own methods can read or change it, and that is checked by the compiler:

```dz
struct Player {
    hp: i32 = 100

    pub fn is_alive(&self) -> bool {
        return hp > 0
    }
}
```

`player.is_alive()` works anywhere, but `player.hp` outside `Player`'s methods is an error:

```text
error[DZ0506]: field `Player::hp` is not visible here
   │
 2 │     hp: i32 = 100
   │     -- declared here
   ·
12 │     println!("{}", player.hp)
   │                           ^^ private field
```

In C++ a `struct`'s members are public unless you say otherwise. Dazzle starts from private, so what a type exposes is a choice you make, not an accident. It is also stricter than Rust, where a private field can still be used by any code in the same module. [Modules](/tour/modules/) has the other levels, such as `pub(module)`.

## Methods: `&self` and `&mut self`

A method is a function written inside the struct. Its first parameter says what it does with the value: `&self` only reads it, and `&mut self` may change it. Inside a method, the fields are named directly, without `self.`. This `Player` has a `pub hp: i32 = 100`, so other code can print it:

```dz
pub fn is_alive(&self) -> bool {
    return hp > 0
}

pub fn take_hit(&mut self, damage: i32) {
    hp -= damage
}
```

A method that changes the value needs a variable that can change, so it is called on a `let mut`:

```dz
let mut player = Player{}
player.take_hit(30)
println!("{} {}", player.hp, player.is_alive())     // prints 70 true
```

The first parameter is the only place a method says whether it changes its value, and the compiler holds it to that: a `&self` method that assigns to `hp` is an error.

## Unions and `switch`

A `union` is a value that is one of several variants, each with its own fields, and it always knows which one it holds. It is not C's union, where every field shares the same memory and nothing records which is in use:

```dz
union Shape {
    Circle { radius: f32 }
    Rect { w: f32, h: f32 }
    Dot {}
}
```

`switch` picks the code for the variant the value holds, and gives a name to its fields:

```dz
return switch s {
    case Circle(c) { 3.14 * c.radius * c.radius }
    case Rect(r) { r.w * r.h }
    case Dot { 0 }
}
```

Several variants can share a case, and `_` skips what they hold: `case Circle(_), Dot { … }`. A name there would have two types, so it is an error. There is no fallthrough between cases, and a `switch` must cover every variant. Leave one out and the program does not compile:

```text
error[DZ0513]: `switch` on `Shape` is not exhaustive
   │
 8 │       return switch s {
   │ ╭────────────^
 9 │ │         case Circle(c) { 3.14 * c.radius * c.radius }
10 │ │         case Rect(r) { r.w * r.h }
11 │ │     }
   │ ╰─────^ `Dot` not covered
```

So when you add a variant to a union, the compiler lists every `switch` that has to handle it. A `default` case covers the rest when that is what you mean. A `switch` can also be on a number, a `char` or a `&str`, and there it may leave values out; one whose value you use, like `let x = switch n { … }`, needs a `default` so that there always is one.

Write `Shape::Dot` for a variant with no fields. `Shape::Rect` alone means `Shape::Rect{}`, with each field at its default. A union owns what its variant holds, so a variant with a `String` frees it when the union is dropped.

When all you need is a set of names for numbers, that is an `enum`:

```dz
enum Color { Red  Green = 5  Blue }

let c = Color::Blue
println!("{} {}", c.name(), c as i32)       // prints Blue 6
```

Where a `Color` is wanted, `.Blue` is enough: `paint(.Blue)`, `if c == .Red`. An enum's value is always one of its variants, which is what makes a `switch` over it exhaustive, so `as` turns an enum into a number and never a number into an enum: `Color::from_value(n)`, with `n` of any integer type, gives a `Color?`. Two names may share a value, as in many C enums, and then a `case` on one covers the other.

An enum's methods are written in an `impl` block beside it, in any file of its module:

```dz
enum Dir { North, East, South, West }

impl Dir {
    pub fn first() -> Dir { return .North }

    pub fn is_north(&self) -> bool { return self == .North }
}

let d = Dir::first()
println!("{}", d.is_north())                // prints true
```

A struct's methods may be written in such blocks too, which is how a large type is split across files.

C's flags are numbers that hold several names at once. `#[flags]` on an enum makes it one of those, each variant a bit, and `.{ … }` lists the ones a value holds:

```dz
#[flags]
enum Window : u32 {
    Resizable = 0x4
    Vsync = 0x40
}

let mut w: Window = .{ .Resizable, .Vsync }
w.remove(.Resizable)
if w.has(.Vsync) { … }
```

A set of flags has no `switch`, since a value may be several flags that no case names, and a variant that is not a single bit is an error. Any number converts to one with `as`, which is how a value C returns becomes one.

## Traits

A trait is an interface: a list of methods a type promises to have. A type takes it on with an `impl` block, and a trait may give a method a default body:

```dz
trait HasArea {
    fn area(&self) -> f32
    fn twice(&self) -> f32 { return self.area() * 2 }
}

impl HasArea for Square {
    fn area(&self) -> f32 { return side * side }
}
```

Built-in types can implement traits too: `impl HasArea for f32` is allowed. An `impl` may be written in the module that declares the trait or in the one that declares the type, so a module can add its own trait to a type it did not write, and two libraries can never both implement the same trait for the same type.

One of the standard library's traits, `As<T>`, gives a type a conversion of its own, written with the same `as` numbers use:

```dz
struct Meters {
    pub v: f32
}

struct Feet {
    pub v: f32
}

impl As<Meters> for Feet {
    fn convert(&self) -> Meters {
        return Meters{ v: v * 0.3048 }
    }
}

on start() {
    let height = Feet{ v: 10 } as Meters
    println!("{}", height.v)                 // prints 3.048
}
```

A type that also has `impl ImplicitAs<T>` converts on its own where it is passed as an argument, and nowhere else. That is how a `String` can be passed where a `&str` is wanted.

There are two ways to use a trait. As a **bound** on a generic (next section), the call is resolved when the program is compiled. As a reference, `&HasArea`, it is resolved while the program runs, so one function takes any type that implements it:

```dz
fn show(s: &HasArea) {
    println!("{}", s.area())
}
```

`&HasArea` is two pointers: one to the value, and one to the table of `HasArea`'s methods for its type. The value itself carries nothing extra, so a `Square`, whose only field is `side: f32`, is 4 bytes whether or not anything uses it through a trait. In C++, a class with virtual functions keeps a pointer to its table inside every object.

For code that wants a C++-style class hierarchy, Dazzle also has single inheritance, with `virtual` methods you opt into. The spec covers it.

## Generics

A generic function or struct has a type parameter, written in `< >`. A **bound** after it says what the type must be able to do. Here `T: Ord` says a `T` can be compared, which is what allows `x > limit`:

```dz
fn count_above<T: Ord>(xs: &[]T, limit: &T) -> i32 {
    let mut n = 0
    for &x in xs {
        if x > limit { n += 1 }
    }
    return n
}
```

`&[]T` is a slice: a view of some `T`s stored one after another, such as an array's. So `count_above(&scores, &5)` works on an array of `i32`, and `count_above(&speeds, &1.0)` on an array of `f64`. A generic struct is written the same way: `struct Pair<T>`, used as `Pair<f32>{ first: 1.5, second: 2 }`. A bound on its parameter is checked wherever the type is named: with `struct Job<T: Send>`, a `Job<Rc<i32>>` is an error in a field or a `let` as much as in a call. A type argument is a type of values, so `void` is never one.

Two arrays of the same length compare with `==` when their elements do, and `[]` is an empty slice wherever a slice is wanted, so a function that found nothing can `return []`.

The body is checked once, against the bound, and not again for each type it is used with. Leave out the bound, writing `<T>`, and the mistake is reported on the line inside the generic function, where you can fix it:

```text
error[DZ0531]: `>` cannot be applied to `T`
  │
4 │         if x > limit { n += 1 }
  │            ^^^^^^^^^ `T` does not implement `Ord`
```

This is the main difference from C++ templates. A C++ template is checked again each time it is used with a new type, so a mistake in it shows up where it is used, as a long error from deep inside the template. In Dazzle the error is always in the generic code, and the editor can complete names inside a generic body because it knows exactly what `T` can do. Rust's generics work the same way.

After checking, Dazzle itself makes one ordinary copy of the function for each type it is used with. The C that comes out has no generics in it at all, so any C compiler can build it, and a mistake is never reported in generated code.

## Any number of types: packs

A generic can take any number of types, as a C++ parameter pack does. `<..A>` declares the pack, and `args: ..A` takes the rest of the call's arguments, each of its own type. `countof(A)` is how many there are:

```dz
fn count<..A>(_args: ..A) -> usize {
    return countof(A)
}

println!("{}", count(1, 2.5, true))      // prints 3
```

In the body, `args` is a tuple. `..args` spreads it back out into a call. Here `report` is a function that takes a `String` and an `i32`:

```dz
fn call<..A>(f: fn(..A), args: ..A) {
    f(..args)
}

call(report, String("ada"), 3)       // calls report(String("ada"), 3)
```

And `..args.size()` repeats a pattern once for each argument. Here `Measure` is a trait with one method, `size`, and the results are passed to `total`, a function that adds up any number of `usize`s:

```dz
fn total_size<..A: Measure>(args: ..A) -> usize {
    return total(..args.size())
}

println!("{}", total_size(String("hello"), 7))      // prints 9
```

`String`'s `size` is its length in bytes, 5 here, and `i32`'s is 4.

Where a function takes any number of one type, `names: ..&str`, an array goes in the same way, `show(..names)`. It is lent, not moved, so you can use `names` again afterwards.

A pack is checked once, like any generic: `args.size()` is allowed only because the bound says every type in `A` is a `Measure`. Structs, unions and traits can take packs too. The standard library's `spawn`, which starts a thread with any number of arguments, is written with one.

## `#for`: a trait that writes itself

Saving a struct, comparing it or showing it in an editor is one line for each field, written again for every struct and forgotten when a field is added. `#for` goes over a type's fields while the program is built, so a trait's default method can do it for all of them:

```dz
trait Save {
    fn save(&self, out: &mut String) kills out {
        #for f: Save in Self::fields {
            out.push_str(f.name())
            out.push_str("=")
            self[f].save(out)
            out.push_str(";")
        }
    }
}

impl Save for i32 {
    fn save(&self, out: &mut String) kills out {
        out.push_str(format!("{}", self))
    }
}

struct Player {
    pub hp:    i32
    pub level: i32
}

// Nothing to write: the default does it.
impl Save for Player {}

on start() {
    let mut text = String()
    Player{ hp: 80, level: 3 }.save(&mut text)
    println!("{}", text)                     // prints hp=80;level=3;
}
```

`#for` writes its block once for each field: `self[f]` is the field, `f.name()` its name and `f::Type` its type. Nothing is looked up while the program runs, so it costs what the same lines written by hand cost.

The `Save` after `f` is what every field's type must implement. The block is checked against it once, where you wrote it, so a mistake in it is one error, on its own line. A struct with a field that cannot be saved does not compile, and the error names the field. No field is ever skipped.

Rust does this with derive macros, programs of their own that run inside the compiler, and Zig by running the function's code at compile time.

## Reflection with no per-object cost

Reflection lets a program ask about a type while it runs: its name, its size, its fields. `typeof<T>()` gives a `Type`, and you ask it questions by calling its methods:

```dz
let t = typeof<Point>()
println!("{} is {} bytes", t.name(), t.size())     // prints Point is 8 bytes
for &f in t.fields() {
    println!("{}: {}", f.name(), f.field_type().name())
}
```

A field can carry a **tag**, a piece of text the compiler ignores and keeps for code that reads it, such as a JSON library:

```dz
struct Player {
    pub hp: i32 = 100 `json:"health"`
}
```

For that field, `f.tag_value("json")` gives `health`.

The answers come from one table the compiler writes, in read-only memory beside your data. Your structs carry nothing for it: a `Point` is still two numbers. Only the types you call `typeof` on, and the types they reach, go in the table, so a program that uses no reflection pays nothing.

C++ and Rust have no run-time reflection built in. C# and Java do, but every object there carries a pointer to its type.

## Closures

A closure is a function without a name, written where it is used. It can use the local variables around it. Here `players` is a `List<Player>`, and `count_if` is a small function of our own that counts the players the closure accepts:

```dz
players.sort_by(fn(a, b) { return a.hp < b.hp })

let limit = 50
let low = count_if(&players, fn(p) { return p.hp < limit })
```

The parameters' types come from where the closure is passed. What it uses from around it is taken by reference: `&` for what it reads, `&mut` for what it writes. Nothing is copied.

A closure is a **view**, as a reference is: it can be passed to a function and called, but it can't be stored in a plain struct, and one that uses anything around it, a field of `self` too, can't leave the function it is written in. So it can never outlive what it uses. Its type is `view fn(…)`, as in `sort_by`'s parameter, `view fn(&T, &T) -> bool`.

Closures are how a loop picks and changes what it goes over. `filter` keeps the items its closure says yes to, and `map` gives what its closure makes of each:

```dz
let floor = 20
for hp in players.filter(fn(p) { return p.hp > floor }).map(fn(p) { return p.hp / 2 }) {
    println!("{}", hp)
}
```

With players of 80, 15 and 40 points this prints 40 and 20. No list is made on the way: each player goes through both closures as the loop reaches it. The steps chain in any order and number, and `indexed()`, which counts, is one of them.

## Declarations inside a function

A struct, enum, union, function or constant may be declared inside a function body, when only that function needs it. It is seen anywhere in its block, above its line too, and nowhere outside it:

```dazzle
fn longest(words: &List<String>) -> String {
    struct Best {
        pub word: String
        pub len:  usize
    }

    let mut best = Best{ word: String::from(""), len: 0 }
    for &w in words {
        if w.len() > best.len {
            best = Best{ word: w.clone(), len: w.len() }
        }
    }
    return best.word
}
```

It may use the function's type parameters, so a generic function can keep a small struct of its own `T`. A function declared this way is a plain function, not a closure: for now it can't use the local variables around it, so pass what it needs as parameters. Traits, `impl`s of a type from outside the block, statics and macros stay at module level.

## What this costs

- **More `as`.** Code that mixes number types spells out every conversion.
- **No overloading.** One name is one function, so `area(Circle)` and `area(Rect)` need different names, or a trait. Constructors are the exception, and so are imported C++ functions.
- **Bigger code.** Each type a generic is used with gets its own copy, as with C++ templates. In exchange, a call is direct and nothing is looked up while the program runs.
- **Wider trait references.** A `&HasArea` is two pointers where a `&Square` is one. That is the price of keeping the table of methods out of the object.
- **No stored callbacks.** A closure can't be kept in a struct for later. Closures that own what they capture are not in the language yet; for now, store a plain function, `fn(…)`, which can't use locals.

The details are in the spec: [§5 Types](/spec/05-types/), [§7 Declarations](/spec/07-declarations/), [§8 Generics](/spec/08-generics/) and [§13 Reflection](/spec/13-reflection/). Next: [Modules](/tour/modules/).
