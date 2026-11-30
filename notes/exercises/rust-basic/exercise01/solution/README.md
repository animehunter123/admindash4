# Exercise 01 — Hello, Rust (solution)

**Track A · 01**

## How it works

`cargo run` compiles the crate in `Cargo.toml` and runs the binary.
`println!` is a macro — the `!` is how you spot macros in Rust.
`{}` inside the string is a slot; the values after the comma fill
the slots in order. `let` binds a name to a value; the value's type
(`&str` here) is inferred, you do not have to write it.

## Run it

```bash
cargo run
```

## What to notice

Compare this with your `question/` attempt: the difference is the
lesson. If yours works differently and still passes the check, yours is
also right — there is rarely one true answer in code.
