---
title: The standard library
description: A short map of Dazzle's standard library. It is written in Dazzle, its containers take no allocator, and their kills clauses are what let the compiler check references into them.
---

The standard library is one module, `std`, that comes with the compiler. It has the containers, text, math, files, time, threads and the traits the language itself uses.

In short:

- It is written in Dazzle, the same language as your program, and you can read every line of it.
- No container takes an allocator. The compiler decides where each one's memory comes from.
- Every container function that can move or free its items says so with a `kills` clause, so the reference checks from [References](/tour/references/) cover the standard library too.
- Only what a program uses is compiled into it, so the parts you never call cost nothing.

## Using it

A project lists `std` in its `dazzle.toml` like any other dependency. Most projects **open** it, which means its names can be written without `std::` in front:

```toml
[dependencies]
std = { open = true }
```

Then `List`, `String` and `HashMap` are just there. With `open` left out, you write `std::List`.

A few functions belong to no type, and those are in a module inside `std`. Reading what is typed is in `io`, so it is `io::read_line()`, or `std::io::read_line()` with `open` left out. JSON is in `json`, TOML in `toml` and CSV in `csv`. There is nothing more to list in `dazzle.toml`.

## Written in Dazzle

`std` is Dazzle source, one declaration to a file, in [`crates/dz_project/src/std/`](https://github.com/dazzle-lang/Dazzle/tree/master/crates/dz_project/src/std) in the compiler's repository. The compiler compiles it like your code. Inside, a container uses `unsafe` code to manage raw memory, as any container in any language must. What you call are ordinary Dazzle functions, with signatures you can read.

That matters most for the `kills` clauses below, because the compiler checks your code against those signatures, and they are written in this library.

## No allocator parameter

In C++, a `std::vector` takes an allocator as a template parameter. In Zig, every function that allocates is handed an allocator. In Dazzle, you never pass one:

```dz
let mut numbers = List<i32>()
numbers.push(3)
```

The compiler decides where each value's memory comes from: a region that belongs to the scope that owns it, the place where a caller keeps a result, or the heap. A container asks where it was put when it is made. This is the first line of `List`'s constructor:

```dz
pub List(capacity: usize = 0, loc: SourceLocation = #location) {
    m_allocator = unsafe { #placement }   // where the compiler put this list
```

`#placement` belongs to `std` alone. A program can't name an allocator at all. [Where memory comes from](/tour/memory-placement/) explains how the compiler chooses.

## The containers

| | |
|---|---|
| **`List<T>`** | A growable array, like C++'s `vector`. Indexing checks the bounds. |
| **`Deque<T>`** | A queue you can push and pop at both ends, and index like a `List`. |
| **`BinaryHeap<T>`** | A priority queue: `pop` takes out the largest item. |
| **`HashMap<K, V>`** | A hash table. A `HashMap<String, V>` can be looked up by a `&str` without making a `String`: `get_str`. A tuple can be a key: `HashMap<(i32, i32), Tile>` keeps a grid by its places. |
| **`HashSet<T>`** | A set, on the same table, with `union_with`, `intersect_with` and `difference_with` another. |
| **`BitSet`** | A set of small numbers, one bit each. |
| **`SlotMap<T>`** | Values behind keys that stop working once their value is removed. |

A `SlotMap` is what you use instead of a pointer when many things refer to one value that may go away, such as the monsters in a level. Its keys are small plain values you can store anywhere, and a key to a removed value finds nothing, even if its slot is reused:

```dz
let k = monsters.insert(Player{ name: String("orc") })
let orc = monsters.remove(k) or return
println!("{}", orc.name)                // prints orc
println!("{}", monsters.contains(k))    // prints false
```

## Starting with values

A `List`, a `Deque`, a `HashSet`, a `HashMap` and a `BinaryHeap` can be made with their first values. Where the type is already known, an array literal is enough. A map's entries are `key: value`:

```dz
let sizes = List([38, 40, 42])                                  // a List<i32>
let seen = HashSet(["red", "blue"])

let speeds: List<f32> = [1, 2.5]
let prices: HashMap<&str, i32> = ["sword": 10, "bow": 7]
let none_yet: List<String> = []
```

The same goes for a field, an argument, a function's result and a `static`. Each value moves in, as if you had written a `push` or an `insert` for it, so a key given twice keeps the last value. With no collection asked for, `[1, 2, 3]` is an array.

## Containers and `kills`

Every container function that can move or free the items says so in its first line. `List`'s `push`, `insert`, `remove` and `clear` have a `kills` clause, and so do `HashMap`'s `insert` and `remove`. Functions that only read, like `len`, `get` and `contains`, have none.

So the compiler catches the same bug in a map as in a list. Here `ada` points at a value inside `scores`, and `insert` may move all of them to a bigger table:

```dz
let ada = scores.get_str("ada") or return
scores.insert(String("bo"), 5)
println!("{}", ada)
```

```text
error[DZ0413]: used after the memory it points into was killed: `scores@items`
  │
5 │     scores.insert(String("bo"), 5)
  │     ------------------------------ this call kills `scores@items`
6 │     println!("{}", ada)
  │                    ^^^ points into `scores@items`
```

The compiler doesn't know what a hash table is. It only reads `insert`'s signature, which says it kills `self@items`, exactly as on the [References](/tour/references/) page. Your own types use the same clauses, and are checked the same way.

## Text

A `String` owns its text. A `&str` is a view of text that something else owns: a literal, a `String`, or part of one. Text is UTF-8. Short text, up to 15 bytes on a 64-bit target and 7 on a 32-bit one, is kept inside the `String` itself, with nothing allocated, as C++'s `std::string` does.

Both have the same reading functions: `find`, `contains`, `starts_with`, `trim`, `split`, `lines`, `replace`, `parse_i32`, `parse_f32` and more, one `parse_` for each number type. `parse_f32` and `parse_f64` read back whatever `{}` writes, `inf`, `-inf` and `NaN` too. A piece that `split` or `trim` gives you is a view of the original text, not a copy:

```dz
let mut total = 0
for word in "10 20 30".split(" ") {
    total += word.parse_i64() or 0
}
println!("{}", total)                    // prints 60
```

A character outside ASCII takes more than one byte, so every length says what it counts. `byte_len` counts bytes, and `len()` counts characters:

```dz
println!("{} {}", "héllo".byte_len, "héllo".len())    // prints 6 5
```

A `String` also keeps a zero after its text, so it can be passed to a C function that wants a `const char*` without being copied. `as_bytes()` gives the text's UTF-8 as a `&[]u8`, for what takes bytes: `file.write(line.as_bytes())`.

A character outside ASCII is written `\u{…}` in a literal: `"\u{e9}"` is `é`. `\x` takes only `\x00` to `\x7F`, as in Rust. In C, `"\xEE\x83\x97"` is three bytes, the UTF-8 of an icon, but a Dazzle literal holds characters, so it is an error, and the compiler tells you the `\u{e0d7}` to write.

## Sorting, filtering and formatting

`sort()` sorts a `List` by `<`, and `sort_by` takes a function that says which of two items comes first:

```dz
numbers.sort()
players.sort_by(by_hp)    // fn by_hp(a: &Player, b: &Player) -> bool
```

`retain` keeps the items a function says yes to and removes the others. Both take a closure too, which may use the names around it:

```dz
players.sort_by(fn(a, b) { return a.hp < b.hp })
players.retain(fn(p) { return p.id != leaving })
```

A `Deque`, a `HashMap`, a `HashSet` and a `SlotMap` have `retain` as well.

A part of a list, or an array, is sorted where it is, through a slice. A slice has `sort`, `sort_by`, `swap`, `reverse`, `contains` and `index_of`, and [`filter` and `map`](/tour/types-and-generics/#closures) too:

```dz
let mut scores = [40, 10, 30, 20]
scores[..].sort()             // 10 20 30 40
scores[2..4].reverse()        // 10 20 40 30
for &s in scores[..].filter(fn(s) { return s > 15 }) {
    print!("{} ", s)          // prints 20 40 30
}
```

`println!` and `format!` are macros, so their format strings are checked when the program is compiled ([Macros](/tour/macros/)). The set of format specs is small:

```dz
println!("{:.2} {:x} {:5}|", 3.14159, 255, 42)    // prints 3.14 ff    42|
```

A number after the colon is the least width. Numbers go at its right and everything else at its left, unless `<`, `^` or `>` puts them at the left, in the middle or at the right:

```dz
println!("[{:<8}] [{:^8}] [{:>8.2}]", "ada", "bo", 1.5)    // prints [ada     ] [   bo   ] [    1.50]
```

A container is printed by what it holds:

```dz
let wave: List<i32> = [3, 5, 8]
let prices: HashMap<&str, i32> = ["sword": 10]
println!("{} {}", wave, prices)        // prints [3, 5, 8] {sword: 10}
```

A `HashMap` and a `HashSet` keep no order, so neither does what is printed.

A type of your own can be printed with `{}` by implementing the `Format` trait. A list of them can then be printed too.

## Saving to JSON

One empty `impl` for each struct says that it can be written as JSON and read back:

```dz
struct Unit {
    pub name: String
    pub hp:   i32 = 100
}

struct Save {
    pub level: i32 = 1
    pub units: List<Unit> = []
}

impl Serialize for Unit {}
impl Serialize for Save {}

on start() {
    let mut save = Save{ level: 4 }
    save.units.push(Unit{ name: String("Ana") })

    let text = json::write(&save)
    println!("{}", text)

    let back = json::read<Save>(text.as_str()) or { e ->
        println!("{}", e.message)
        return
    }
    println!("level {}, {} unit", back.level, back.units.len())
}
```

It prints:

```text
{"level":4,"units":[{"name":"Ana","hp":100}]}
level 4, 1 unit
```

The `impl` is empty because `Serialize` already has the code, which goes over the struct's fields. Each field's type needs an `impl` too, and the compiler names the field whose type has none. `std`'s own types have theirs, but for a fixed array such as `[3]i32`: use a `List`.

- **A field that is missing from the text** keeps its default, and one your struct doesn't have is passed over. So a save made by an older or a newer version of your game still opens.
- **A mistake says where it is:** `line 3, units[0].hp: expected a whole number, found "ten"`.
- **Another name in the file** is a tag on the field, ``pub name: String `json:"player_name"` ``, and `` `json:"-"` `` leaves the field out.
- **`json::write_lines`** gives each field a line of its own, for a file that people read.

An enum, or a struct that should look different in the file, writes the two methods itself:

```dz
impl Serialize for Mood {
    fn serialize(&self, to: &mut DataWriter) {
        to.text(self.name())
    }

    fn deserialize(&mut self, from: &mut DataReader) !-> void kills self {
        self = from.variant<Mood>() or return
    }
}
```

When you don't know the shape of the text, read a `json::Value` and look inside it. A step that finds nothing gives a null, so one `or` at the end is enough:

```dz
let v = json::read<json::Value>(text) or return
let hp = v.get("units").at(0).get("hp").as_i64() or 100
```

## Settings in TOML

The same `impl` reads a struct from TOML, the format of `dazzle.toml`, and writes it back:

```dz
struct Window {
    pub width:  i32 = 800
    pub height: i32 = 600
}

struct Config {
    pub name:   String
    pub speed:  f64 = 1.0
    pub window: Window
}

impl Serialize for Window {}

impl Serialize for Config {}

on start() !-> void {
    let text = `
name = "Space"    # the title

[window]
width = 1280
`
    let config = toml::read<Config>(text) or return
    println!("{} is {} wide", config.name, config.window.width)

    let out = toml::write(&config) or return
    print!("{}", out)
}
```

It prints:

```text
Space is 1280 wide
name = "Space"
speed = 1.0

[window]
width = 1280
height = 600
```

Defaults, tags (`` `toml:"title"` ``) and messages with the line of a mistake work as in JSON. A date is read as a `String`. TOML has no null, so a field of type `T?` that is `none` is left out.

## Tables in CSV

Each row is a struct, and the first line of the text names the fields:

```dz
struct Unit {
    pub name: String
    pub hp:   i32 = 100
}

impl Serialize for Unit {}

on start() !-> void {
    let mut units = csv::read<Unit>("name,hp\nAna,90\nBo,75\n") or return
    units.push(Unit{ name: String("Cat") })

    let text = csv::write(&units) or return
    print!("{}", text)
}
```

It prints:

```text
name,hp
Ana,90
Bo,75
Cat,100
```

The columns may be in any order, and one your struct doesn't have is passed over. `csv::read<Unit>(text, ';')` reads a file whose cells are separated by something else. An empty cell is an empty `String` or a `none`, and a mistake where a number is expected. A field that is a list or a struct has no place in a row, so give each row a type of its own.

## Running another program

```dz
on start() !-> void {
    let code = Process("git").arg("status").arg("--short").run() or return
    println!("git ended with {}", code)

    let head = Process("git").arg("rev-parse").arg("HEAD").output() or return
    println!("built from {}", head.text.trim())
}
```

`run` waits until the program ends and gives its exit code. What it prints is shown, as if your own program had printed it. `output` gives you the text instead, next to the `code`.

Each argument is given on its own and arrives exactly as it is, with its spaces and quotes. No shell reads them, so a file name that a user typed can never turn into another command. To add arguments in a loop, keep the value: `let mut p = Process("tar")`, then `p.arg(name)` for each, then `p.run()`.

A program that ends with a code other than 0 is not an error, as some use it for an answer. One that can't be started is: `cannot start git: there is no such program`. On Windows, a `.cmd` file such as `npm` is a script and not a program, so it is `Process("cmd").arg("/c").arg("npm")`. A page on the web can start nothing, and both calls are errors there.

## The rest, in one list

- **Handles.** `Box<T>` owns one value on its own, and `b.clone()` is a second box with a copy of it, unless `T` has a `virtual` method: the box may then hold a type derived from `T`, which a copy would cut short. `Rc<T>` shares one value and counts its owners, and `Weak<T>` points at it without keeping it alive. A call that would free, through one `Rc`, what another of its arguments still refers to is refused (`DZ0420`): copy what you need first, or free it after the call. There is no separate `Arc` for threads ([Threads](/tour/threads/)).
- **Math.** `Vec2`, `Vec3` and `Vec4` of `f32`, `Vec2i` and `Vec3i` of `i32`, `Quat` for rotations and `Mat4`, laid out the way OpenGL, Vulkan and Direct3D read it. They have the operators, `a + b`, `2.0 * v`, `v += w`, and what game code reaches for, such as `move_towards`, `angle_to`, `slerp` and `Mat4::compose`. Numbers have methods: `x.sqrt()`, `hp.clamp(0, max)`, and `a.checked_add(b)`, `a.saturating_sub(b)` and `a.wrapping_mul(b)` say what happens to a sum that doesn't fit, where a plain one stops a debug build. `i32::MAX` and `i32::MIN` are an integer type's limits. `x.to_bits()` and `f32::from_bits(n)` go from a float to its bits and back.
- **Files.** `Path`, `File` and `Directory`: `File::read_text`, `File::write_text`, `File::copy`, `File::rename`, `Directory::list`. Every call that touches the disk can fail, and says so ([Errors](/tour/errors/)). `let lock = File::lock(&Path("world.lock")) or return` waits until no other program has that lock, and lets go of it at the end of the block, or when the program ends, even by a crash.
- **Time and randomness.** `Instant::now()`, `Duration`, `Time::sleep`. `Random::range(1, 7)` rolls a die, and `Random::seed(n)` makes a run repeat exactly. For numbers that nothing else in the program can change, such as a level made from its number, make a generator of your own: `let mut rng = Rng(42)`, then `rng.range(1, 7)`.
- **Logging and profiling.** `Log::set_sink` sends the log's lines to a function of yours, and `Profile::now()` reads the program's own profile while it runs ([Tooling](/tour/tooling/#logging)).
- **What is typed and printed**, in `io`. `io::read_line()` waits for a line, and `io::read_text()` and `io::read_bytes()` give all that is left. Whatever was piped in is read the same way. `io::write_bytes(bytes)` writes bytes that are not text. What `print!` writes into a pipe or a file is held until there is enough of it, and `io::flush()` sends it out now.
- **Base64 and SHA-256.** `base64::encode(bytes)` writes bytes as text, and `base64::decode(text)` reads them back. `sha256(bytes)` gives the 64 digits that a download's page shows, to check that a file arrived whole.
- **The process.** `Process::args()`, `Process::env(name)` and `Process::exit(code)`. `Process::load_env(&Path(".env")) or return` sets the variables a `.env` file names, except those that were set when the program started. A value of `Process` runs [another program](#running-another-program).
- **Threads.** `spawn`, `Atomic<T>`, `Mutex<T>`, `Once<T>` and `channel<T>()` ([Threads](/tour/threads/)).
- **Reflection.** `typeof<T>()` describes a type: its name, fields and their offsets ([Types and generics](/tour/types-and-generics/)).
- **The traits the language uses.** `Drop`, `Clone`, `Eq`, `Ord`, `Hash`, the operator traits such as `Add`, `Iterate` for `for` loops and `Format` for `{}`. Your own types implement them to work with the language's syntax.

## What this costs

- **You can't bring your own allocator.** Allocators belong to `std`, and a program can't name one, write one, or hand one to a `List`. A program that needs raw memory gets it from C's `malloc`, in `unsafe` code. The gain is that every allocation is the compiler's choice, and every reference into it is checked.
- **The library's `kills` clauses are trusted.** They are written by hand over `unsafe` code, and the compiler believes them. A wrong clause in `std` would be a hole in the checks. Debug builds check them while the program runs.
- **Text positions are bytes.** `find` and `split` work in bytes, and reaching the tenth character means reading the nine before it. Code that counts characters pays for it, and its function names, like `len()` and `char(n)`, say so.
- **The sort is not stable.** Two equal items may swap places. It allocates nothing and is `n log n` at worst, like C++'s `std::sort`.

What `std` holds is listed in [§14.4](/spec/14-memory-and-allocators/#144-the-standard-library-std), and the handles in [§14.5](/spec/14-memory-and-allocators/#145-handles-rc-weak-and-box). Next: [tooling](/tour/tooling/).
