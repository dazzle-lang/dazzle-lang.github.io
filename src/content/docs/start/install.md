---
title: Install Dazzle
description: Install dz, the Dazzle compiler, with one command on Linux, macOS and Windows, or build it from source; the C compiler it needs; and the VS Code extension.
---

Dazzle is one program, `dz`, which checks your code and builds it. This page installs it, says when it needs a C compiler and which, and adds the VS Code extension.

In short:

- One command installs `dz` on Linux, macOS and Windows.
- On Windows a debug build needs nothing more. An optimised build, and every build on Linux and macOS, uses a C compiler of your own.
- A project that uses a C++ library also needs a C++ compiler.

## Install

On **Linux** or **macOS**:

```bash
curl -fsSL https://dazzle-lang.github.io/install.sh | sh
```

On **Windows**, in PowerShell:

```powershell
irm https://dazzle-lang.github.io/install.ps1 | iex
```

The installer downloads the latest [release](https://github.com/dazzle-lang/Dazzle/releases), checks it against its checksum, unpacks it into `~/.dazzle` (`%USERPROFILE%\.dazzle` on Windows), and adds `~/.dazzle/bin` to your `PATH`. Run it again to update. Then:

```bash
dz new hello
cd hello
dz run
```

A release holds `dz` and the libclang it reads C and C++ headers with, so nothing else from LLVM needs to be installed. Releases are built for Linux on x86-64 and ARM64 (glibc 2.34 or newer: Ubuntu 22.04, Debian 12, Fedora 35 and later), macOS on Apple silicon, and Windows on x86-64. On anything else, [build from source](#build-from-source).

The installer reads three settings from the environment: `DAZZLE_HOME`, where to install; `DAZZLE_VERSION`, a release tag such as `v0.4.1` rather than the latest; and `DAZZLE_NO_MODIFY_PATH=1`, to leave your shell's startup files or your Windows `PATH` alone.

## A C compiler

`dz` makes the machine code of a debug build itself, by Cranelift. For an optimised one it writes C and has a C compiler build it ([why C](/start/why-dazzle/#why-compile-to-c)). A debug build still needs one to link the program and to build the C libraries it uses. On Windows a release carries it, TCC. It comes with the Windows API's headers, MinGW-w64's, so it builds a program with a window, such as the raylib, RGFW and sokol examples, with no compiler of your own. An optimised build (`--release`, `--shipping`) needs an optimising compiler, and on Linux and macOS a debug build is linked by yours too:

- **Linux:** gcc or clang from your distribution: `sudo apt install gcc`, `sudo dnf install gcc` or `sudo pacman -S gcc`. On a system with neither, a debug build goes through C, with a TCC that the release carries. `dz dev` needs one of the two. TCC still needs the C library's development files, its headers and what a program is linked with: `sudo apt install libc6-dev`, `sudo dnf install glibc-devel` or `sudo pacman -S glibc`. Without them, `dz` says which to install.
- **macOS:** Xcode's command line tools, `xcode-select --install`. `dz` reads the Mac's own headers with their libclang, which matches the SDK they come with; the one a release carries reads a web build's, which Apple's is too old for.
- **Windows:** LLVM's clang, `winget install LLVM.LLVM`, with the Visual Studio Build Tools for the C library; or Visual Studio's `cl.exe`, which `--cc cl` uses from a regular shell.

Which compiler `dz` uses: the one named by `--cc`, else by the `DZ_CC` environment variable, else by `cc` in the manifest's `[build]` table. Naming one, or `--backend c`, also has a debug build go through C. With none named, a debug build uses Cranelift, on Windows with the TCC it ships with. On Linux and macOS, and for an optimised build, `dz` takes the first of `cc`, `clang` and `gcc` it finds, then MSVC on Windows. A compiler you name is used or the build fails: `dz` never quietly picks another.

A project that uses a C++ library, such as Dear ImGui, needs a C++ compiler as well, for the library and for the C wrappers `dz` writes over its header. It is named the same way, with `--cxx`, `DZ_CXX` or `cxx` under `[build]`. With none named, it is the C compiler's own C++ driver (`clang++` for `clang`, `g++` for `gcc`), else the first of `clang++`, `g++` and `c++`. On Windows, where the Windows SDK is installed, a project with a C++ library or one built with CMake takes the clang that comes with Visual Studio when it is there (the installer calls it "C++ Clang tools for Windows"), then the first of `cc`, `clang` and `gcc` that is not MinGW's, then `cl.exe`. Visual Studio's own clang is always new enough for its C++ headers; one installed apart may not be.

On Windows that compiler builds the libraries only, in a debug build: each is a DLL beside the program, and Cranelift still builds your code, so an edit does not wait for the slower compiler. A compiler you name builds everything, so leave `cc` and `cxx` out of the manifest unless the project needs them. On Linux and macOS that compiler also links the program.

Some C libraries are built by their own CMake project, such as SDL3 in the `sdl3` example. Those need **CMake** too.

## The VS Code extension

The extension gives you highlighting, the language server, and run and debug buttons. Download `dazzle.vsix` from the [latest release](https://github.com/dazzle-lang/Dazzle/releases/latest) and install it:

```bash
code --install-extension dazzle.vsix
```

It runs the `dz` on your `PATH`.

## Build from source

You need a current stable **Rust** toolchain, a C compiler as above (a build from source carries no TCC), and **libclang** from any recent LLVM: LLVM's installer on Windows, the `libclang-dev` package on Ubuntu and Debian, Xcode's command line tools or Homebrew's `llvm` on macOS. On Windows, a C++ header may need a newer clang than the LLVM you have; `dz` then uses the libclang of Visual Studio's "C++ Clang tools" component, if it is installed.

```bash
git clone https://github.com/dazzle-lang/Dazzle.git
cd Dazzle
cargo build --release
```

The C libraries the examples build from source (raylib, SDL3, RGFW, sokol, stb, miniaudio, Box2D, Jolt and Dear ImGui) are not in the repository: each example's `dazzle.toml` names its library's git repository, and `dz` fetches it on the first build, at the commit the example's `dazzle.lock` pins. `dz fetch` does that and builds the libraries, and nothing else, so the slow part of a first build can be done ahead of it: SDL3's CMake build takes minutes.

The compiler is then `target/release/dz` (`dz.exe` on Windows). Put it on your `PATH`. `dz` finds libclang beside its own executable, in a `lib/` folder next to it, through the `LIBCLANG_PATH` environment variable, or in an installed LLVM.

To build the VS Code extension from the checkout instead (it needs Node.js):

```bash
cd editors/vscode
npm install
npm run deploy
```

## Troubleshooting

If `dz` cannot find libclang, set `LIBCLANG_PATH` to the folder that holds it. For anything else, [open an issue](https://github.com/dazzle-lang/Dazzle/issues).

## Next

[Write your first program](/start/first-program/).
