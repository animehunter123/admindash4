# Exercise 54 — Vectors: growable lists

**Track A · 54**

## Goal

A `Vec<T>` is a growable, heap-allocated list. It is the workhorse of every list in admindash4.

## Your task

- Start with `vec!["bookmarks", "board"]`, push `"widgets"`, and print the list.
- Pop the last item, print it, then print the list's length.

## Run it

```bash
cargo run
```

## Check you got it right

`cargo run` prints the three-item list, then `widgets`, then length 2.

## Stuck?

Read the error message out loud, then look in `../solution/` — but
only after you have tried. The solution README explains the mechanism,
it does not just give the answer.
