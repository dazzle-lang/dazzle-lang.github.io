---
title: Types, generics and traits
description: Dazzle's type system. Generics checked at the definition and monomorphized by Dazzle, traits with static or dynamic dispatch, tagged unions with exhaustive switch, inheritance and reflection.
---

## Generics checked where they are written

A generic function's body is checked **once, against its bounds**, not at every instantiation. Then Dazzle monomorphizes it itself, rather than handing a template to the C++ compiler.

```dz
fn largest<T: Ord>(a: T, b: T) -> T in (a@home, b@home) {
    if a > b {
        return a
    }
    return b
}

fn main() {
    println!("{} {}", largest(3, 7), largest(2.5, 1.5))
}
```

`return a` moves `a` into the result, as it would any value that is not plain data, since a `T` may own memory. `in (a@home, b@home)` says where that memory then lives: wherever the caller placed `a` or `b` ([how signatures describe the transfer](/tour/memory-placement/#how-signatures-describe-the-transfer)).

`a > b` is legal only because `Ord` provides it. Ask `T` for something its bounds do not promise, and the error is reported at that line, once, naming the missing bound:

```text
error[DZ0531]: `T` has no method `frobnicate`
  ┌─ src/main.dz:2:7
  │
2 │     a.frobnicate()
  │       ^^^^^^^^^^ not provided by `Ord`
  │
  = help: `T` is bounded by `Ord`, and that is the whole of what it can do here — add `frobnicate` to one of those traits, or add a bound to `T` (spec §8.1)
```

That is the reason for the design: no 400-line instantiation trace, and **the editor can complete inside a generic body**, because it knows exactly what `T` can do.

A condition made only of compile-time type queries is folded away during monomorphization, so the dead branch is never emitted:

```dz
if T::is_trivially_copyable {
    memcpy(m_data, other.m_data, other.m_len * sizeof(T))
} else {
    for i in 0..other.m_len { construct(m_data[i], other.m_data[i]) }
}
```

Both branches are still checked for every `T`, so a generic's errors stay at its definition.

### Why Dazzle makes generics concrete itself

Dazzle checks a generic once, where it is written, and then makes one concrete copy per set of type arguments itself, before any code is generated. Neither backend sees a generic:

1. **Errors stay in your code.** A mistake is reported in the generic function, once, never as a failure inside an instantiation the backend made.
2. **Any backend will do.** C has no generics at all, and Cranelift works on concrete types, so both take plain structs and functions. A backend added later needs nothing of its own for generics.
3. **Compile time.** Generic code is instantiated once per set of type arguments, in Dazzle's own fast pass, not re-checked by a C++ compiler at every use, which was among the slowest parts of building through C++.
4. **Dead branches stay dead.** A folded compile-time branch is not emitted at all.

**The cost** is a monomorphization pass in the compiler, and more generated code than a single generic body would be.

## Any number of types: packs

A generic may take any number of types, as a C++ parameter pack does. `<..A>` declares the pack, `args: ..A` takes the rest of a call's arguments, each of its own type, and in the body `args` is their tuple. `..args` spreads it back into a call, and `..e`, where `e` names the tuple but is not a place, is `e` once for each element:

```dz
trait Measure {
    fn size(&self) -> usize
}

impl Measure for String {
    fn size(&self) -> usize {
        return self.byte_len()
    }
}

impl Measure for i32 {
    fn size(&self) -> usize {
        return 4
    }
}

fn total(xs: ..usize) -> usize {
    let mut t: usize = 0
    for x in xs {
        t += x
    }
    return t
}

// Any number of arguments, each of its own type: in the body, `args` is their tuple.
fn call<..A>(f: fn(..A), args: ..A) {
    f(..args)
}

// A pattern, once per element: each one's size, folded into `total`.
fn total_size<..A: Measure>(args: ..A) -> usize {
    return total(..args.size())
}

fn count<..A>(_args: ..A) -> usize {
    return countof(A)
}

fn report(name: String, score: i32) {
    println!("{} {}", name, score)
}

fn main() {
    call(report, String("ada"), 3)
    println!("{}", total_size(String("hello"), 7))
    println!("{}", count(1, 2.5, true))
}
```

```text
ada 3
9
3
```

| C++ | Dazzle |
|---|---|
| `template <class... Ts>` | `<..T>`, `<..T: Measure>` |
| `Ts... args` | `args: ..T` |
| `std::tuple<Ts...>` | `(..T)` |
| `f(args...)`, `std::apply(f, t)` | `f(..args)`, `f(..t)` |
| `f(g(args)...)` | `f(..g(args))` |
| `std::tuple<Opt<Ts>...>` | `(..T?)` |
| `sizeof...(Ts)` | `countof(T)` |

The difference from C++ is the one above: a pack's body is checked once, so `args.size()` is legal only because every type in `A` is a `Measure`, and a mistake is reported at its line, not inside an instantiation. A struct, a union, a trait and an implementation take packs too, written flat where they are used, `Query<Position, Velocity>`. `std`'s [`spawn`](/tour/threads/#threads-of-their-own-atomics-and-a-mutex) is one: `spawn(physics, inbox, outbox)` starts a thread with any number of arguments.

A pack can also keep a value for each of its types that does not name them: `(..usize per A)` is one `usize` per type of `A`, as a query keeps a row per storage. A pattern may name several tuples of one pack, and walks them together. And `or` may stand in a pattern, with a value, `..pools.row_of(e) or 0`, or a way out, `or return false`, which stops at the first element that has none; the elements run in order, so the pools after it are not asked:

```dz
trait Pool {
    fn row_of(&self, e: i32) -> usize?
    fn at(&self, row: usize) -> i32
}

struct Evens {
}

impl Pool for Evens {
    fn row_of(&self, e: i32) -> usize? {
        if e % 2 != 0 {
            return none
        }
        return (e / 2) as usize
    }

    fn at(&self, row: usize) -> i32 {
        return row as i32 * 10
    }
}

struct Threes {
}

impl Pool for Threes {
    fn row_of(&self, e: i32) -> usize? {
        if e % 3 != 0 {
            return none
        }
        return (e / 3) as usize
    }

    fn at(&self, row: usize) -> i32 {
        return row as i32 * 100
    }
}

fn sum(xs: ..i32) -> i32 {
    let mut t = 0
    for x in xs {
        t += x
    }
    return t
}

struct Lookup<..A: Pool> {
    pub pools: (..A)
    // One `usize` for each type of `A`.
    pub rows:  (..usize per A)

    // Every pool's row for `e`, or false at the first pool without it.
    pub fn find(&mut self, e: i32) -> bool {
        rows = (..pools.row_of(e) or return false,)
        return true
    }

    // Each pool read at its own row: two tuples of one pack, walked together.
    pub fn value(&self) -> i32 {
        return sum(..pools.at(rows))
    }
}

fn main() {
    let mut q = Lookup<Evens, Threes>{ pools: (Evens{}, Threes{}) }
    for e in [4, 6] {
        if q.find(e) {
            println!("{}: {}", e, q.value())
        } else {
            println!("{}: missing", e)
        }
    }
}
```

```text
4: missing
6: 230
```

A pack parameter may be written the same way, `xs: ..T?`: one `T?` for each type of `T`, which the call's arguments decide.

## Traits: static or dynamic dispatch

A trait is an interface. A bound (`<T: Shape>`) dispatches statically; `&Shape` or `^Shape` is a fat pointer, the object plus its implementation's table, so the object itself carries no extra bytes.

```dz
trait Shape {
    fn area(&self) -> f32

    fn twice(&self) -> f32 {         // a default method
        return self.area() * 2
    }
}

struct Square {
    pub side: f32 = 1
}

impl Shape for Square {
    fn area(&self) -> f32 {
        return side * side
    }
}

impl Shape for f32 {                 // built-in types implement traits too
    fn area(&self) -> f32 {
        return self
    }
}

fn total<T: Shape>(a: &T, b: &T) -> f32 {    // static dispatch: one instance per T
    return a.area() + b.area()
}

fn measure(s: &Shape) -> f32 {               // dynamic dispatch: any implementer
    return s.twice()
}

fn main() {
    let sq = Square{ side: 3 }
    let n: f32 = 4
    println!("{} {} {}", total(&sq, &sq), measure(&sq), measure(&n))
}
```

An `impl` lives with the trait or with the type, so a module can add a trait to a type it did not write.

## Tagged unions and exhaustive `switch`

A `union` is a tagged sum type. `switch` has no fallthrough and must cover every variant: a missing case is a compile error, and the editor can write the missing arms for you.

```dz
union Command {
    Say { text: const &str }
    Move { x: f32, y: f32 }
    Quit {}
}

fn describe(c: &Command) -> const &str {
    return switch c {
        case Say(&s) { s.text }
        case Move { "move" }
        case Quit { "quit" }
    }
}

fn main() {
    let c = Command::Move{ x: 1, y: 2 }
    println!("{} {}", describe(&c), describe(&Command::Say{ text: "hello" }))
}
```

A union owns its active payload: it drops it when it dies, and drops the old one before another variant is assigned.

An `enum` is a set of named numbers, turned into one with `as`. The way back is checked, since a number may name no variant, and comes with every enum, as do its variants and their names:

```dz
enum Kind {
    Rat
    Orc = 5
    Troll
}

fn main() {
    let k = Kind::from_value(6) or Kind::Rat      // Kind?: none when no variant has it
    let o = Kind::from_name("Orc") or Kind::Rat
    for &v in Kind::variants() {
        println!("{} = {}", v.name(), v as i32)
    }
    println!("{} {}", k.name(), o as i32)
}
```

## Single inheritance, when you want a hierarchy

`struct Panel : Widget` puts the base first in memory, so `&Panel` converts to `&Widget` for free. Dispatch is static unless you ask: `virtual fn` opts a method in and `override fn` replaces it, both checked in both directions. An override's `kills`, `sends` and `in` clauses may promise less than its base's, never more, since a call through a `&Widget` relies on the base's. A by-value `Panel` where a `Widget` is wanted is an error, because it would slice off what `Panel` adds.

```dz
pub struct Widget {
    pub left: i32 = 1
    pub top: i32 = 2
}

pub struct Panel : Widget {
    pub title: const &str = "panel"

    pub fn area(&self) -> i32 {
        return left * top            // the base's fields, unqualified
    }
}
```

A `virtual fn` with no body makes its struct **abstract**: no value of it can exist, by value, in a field or as a parameter. A reference to one can, and so can a `Box`, an `Rc` or a `Weak` of one, holding any type that overrides it. A list of shapes is a `List<Box<Shape>>`, and dropping a box drops and frees the whole derived value:

```dz
pub struct Shape {
    // No body: `Shape` is abstract.
    pub virtual fn area(&self) -> i32
}

pub struct Square : Shape {
    pub side: i32 = 0

    pub override fn area(&self) -> i32 {
        return side * side
    }
}

pub struct Circle : Shape {
    pub r: i32 = 0

    pub override fn area(&self) -> i32 {
        return 3 * r * r
    }
}

fn main() {
    let mut shapes = List<Box<Shape>>()
    shapes.push(Box<Square>(Square{ side: 3 }))
    shapes.push(Box<Circle>(Circle{ r: 2 }))
    for &s in shapes {
        if let &shape = s {
            println!("{}", shape.area())
        }
    }
}
```

## Reflection with no per-object cost

`typeof<T>()` gives a `Type`, and everything about it is asked by calling a function: its name, kind, fields, enum values, union variants and field tags. They are read from one static table the compiler writes, so structs carry zero extra bytes.

```dz
struct Stats {
    pub strength: i32 = 0
    pub agility:  f32 = 0 `json:"agi"`
}

fn describe(t: Type) {
    if t.generic_type() == typeof<List>() {
        println!("a list of {}", t.generic_argument(0).name())
        return
    }
    println!("{}", t.name())
    for &f in t.fields() {
        let key = f.tag_value("json") or f.name()
        println!("  {}: {}", key, f.field_type().name())
    }
}

fn main() {
    describe(typeof<Stats>())
    describe(typeof<List<Stats>>())
}
```

```text
Stats
  strength: i32
  agi: f32
a list of Stats
```

`typeof<List>()`, a generic named without arguments, is the generic itself, so one comparison asks whether a type is a list of anything. The repository's [`reflect` test](https://github.com/dazzle-lang/Dazzle/tree/master/tests/run/reflect) is a JSON serializer written against reflection, honouring tags like the one above.

## Fewer ways to do the same thing

- **No implicit numeric conversions.** `i32` to `f32` is an `as` cast you can see.
- **No function overloading, for now.** One name is one symbol, which keeps errors and the editor simple. Default arguments and constructors cover most of what overloading is used for; overloading is deferred, not ruled out. Imported C++ overload sets are still called, resolved by argument type.
- **Every value is initialised.** Fields have defaults; there is no uninitialised memory.

## In the specification

[§5 Types](/spec/05-types/), [§7 Declarations](/spec/07-declarations/) (structs, enums, unions, traits), [§8 Generics](/spec/08-generics/), [§10 Statements and control flow](/spec/10-statements-and-control-flow/), and [§13 Reflection](/spec/13-reflection/).
