# Exercise 64 — Smart pointers: Box, Rc, RefCell

**Track A · 64**

## Goal

Ownership is strict, but smart pointers bend it safely: `Box` puts a value on the heap, `Rc` shares ownership, `RefCell` moves borrow checks to runtime.

## Your task

- Build a recursive list with `Box`: `enum List { Cons(i32, Box<List>), Nil }` and print its length.
- Share a counter between two owners with `Rc<RefCell<i32>>` and bump it from both.

## Run it

```bash
cargo run
```

## Check you got it right

`cargo run` prints `list length: 3` and `counter: 2`.

## Stuck?

Read the error message out loud, then look in `../solution/` — but
only after you have tried. The solution README explains the mechanism,
it does not just give the answer.
