# Exercise 64 — Smart pointers: Box, Rc, RefCell (solution)

**Track A · 64**

## How it works

`Box<T>` is a heap pointer with exactly one owner — it is how a type can contain itself, because `Box<List>` has a known size while `List` inside `List` would be infinitely large. `Rc<T>` is a reference-counted pointer: `clone()` bumps the count, dropping an owner lowers it, and the value is freed when the count hits zero. `RefCell<T>` allows mutation through a shared reference, checking the borrowing rules at runtime instead of compile time — it panics on a double mutable borrow, so it is for single-threaded sharing only.

## Run it

```bash
cargo run
```

## What to notice

Compare this with your `question/` attempt: the difference is the
lesson. If yours works differently and still passes the check, yours is
also right — there is rarely one true answer in code.
