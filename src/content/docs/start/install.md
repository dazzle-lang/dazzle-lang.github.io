---
title: Install Dazzle
description: Install dz, the Dazzle compiler, with one command on Linux, macOS and Windows, or build it from source; the C compiler it needs; and the VS Code extension.
---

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

A release holds `dz` and, on Linux and Windows, the libclang it reads C and C++ headers with, so nothing else from LLVM needs to be installed. Releases are built for Linux on x86-64 and ARM64 (glibc 2.34 or newer: Ubuntu 22.04, Debian 12, Fedora 35 and later), macOS on Apple silicon, and Windows on x86-64. On anything else, [build from source](#build-from-source).

The installer reads three settings from the environment: `DAZZLE_HOME`, where to install; `DAZZLE_VERSION`, a release tag such as `v0.3.0` rather than the latest; and `DAZZLE_NO_MODIFY_PATH=1`, to leave your shell's startup files or your Windows `PATH` alone.

## A C compiler

`dz` writes C and compiles it with a C compiler ([why C](/start/why-dazzle/#why-compile-to-c)). On Linux and Windows a release carries one, TCC, which `dz` uses for a debug build when no compiler is named. An optimised build (`--release`, `--shipping`) wants an optimising compiler, and on macOS every build needs one of your own:

- **Linux:** gcc or clang from your distribution: `sudo apt install gcc`, `sudo dnf install gcc` or `sudo pacman -S gcc`. Even the TCC a release carries needs the C library's development files, its headers and what a program is linked with: `sudo apt install libc6-dev`, `sudo dnf install glibc-devel` or `sudo pacman -S glibc`. Without them, `dz` says which to install.
- **macOS:** Xcode's command line tools, `xcode-select --install`. They also hold the libclang `dz` uses there.
- **Windows:** LLVM's clang, `winget install LLVM.LLVM`, with the Visual Studio Build Tools for the C library; or Visual Studio's `cl.exe`, which `--cc cl` uses from a regular shell.

`dz` uses the compiler `--cc`, the `DZ_CC` environment variable or `cc` under the manifest's `[build]` names, else for a debug build the TCC it ships with, else the first of `cc`, `clang` and `gcc` it finds, then MSVC on Windows.

A project that uses a C++ library, such as Dear ImGui, needs a C++ compiler as well, for the library and the C wrappers `dz` writes over its header: the C compiler's own C++ driver (`clang++` for `clang`, `g++` for `gcc`), else the one `--cxx`, `DZ_CXX` or `cxx` under `[build]` names, else the first of `clang++`, `g++` and `c++`.

Some C libraries are built by their own CMake project, such as SDL3 in the `sdl3` example. Those need **CMake** too.

## The VS Code extension

The extension gives you highlighting, the language server, and run and debug buttons. Download `dazzle.vsix` from the [latest release](https://github.com/dazzle-lang/Dazzle/releases/latest) and install it:

```bash
code --install-extension dazzle.vsix
```

It runs the `dz` on your `PATH`.

## Build from source

You need a current stable **Rust** toolchain, a C compiler as above (a build from source carries no TCC), and **libclang** from any recent LLVM: LLVM's installer on Windows, the `libclang-dev` package on Ubuntu and Debian, Xcode's command line tools or Homebrew's `llvm` on macOS.

```bash
git clone https://github.com/dazzle-lang/Dazzle.git
cd Dazzle
cargo build --release
```

The C libraries the examples build from source (raylib, SDL3, RGFW, sokol, stb, miniaudio, Box2D and Dear ImGui) are not in the repository: each example's `dazzle.toml` names its library's git repository, and `dz` fetches it on the first build, at the commit the example's `dazzle.lock` pins. `dz fetch` does that and builds the libraries, and nothing else, so the slow part of a first build can be done ahead of it: SDL3's CMake build takes minutes.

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
