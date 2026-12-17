
# 045 — Box Thinks Inside the Box

## Concept

Box<T> gives a recursive type a known size: enum List { Cons(i32, Box<List>), Nil } compiles where the unboxed version cannot.

## Task

Build a cons-list of your weekend plans with Box, write length and contains methods that walk it recursively, and a from_vec constructor. Then add a Tree enum (Leaf/Branch with two Boxes) and count its leaves.

## Starter

```rust
enum List { Cons(i32, Box<List>), Nil }
use List::{Cons, Nil};
// TODO: len(), contains(x), from_vec(&[i32]) -> List
```

## Hints

- Match on self with a reference pattern to walk without consuming the list.
- from_vec is easiest built back-to-front: fold from the tail.
- The compiler error for the unboxed version literally suggests Box — recreate it in a comment.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


