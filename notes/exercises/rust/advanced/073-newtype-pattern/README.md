
# 073 — Newtypes: Types That Mean Something

## Concept

A tuple struct wrapper (struct UserId(u64)) gives a primitive a distinct type, preventing argument mix-ups and letting you impl foreign traits on it.

## Task

Refactor a pretend API that took (u64, u64, String) — user id, post id, title, in some order nobody remembers — into UserId and PostId newtypes with constructors that validate (ids start at 1). Update the function signatures so swapping the ids is a compile error, and prove it with a commented-out wrong call.

## Starter

```rust
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
struct UserId(u64);
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
struct PostId(u64);
// TODO: validating constructors + fn rename_post(user: UserId, post: PostId, title: &str)
```

## Hints

- Access the inner value inside the module as id.0; outside, provide a .get() accessor.
- Deriving Hash + Eq lets newtypes be HashMap keys directly.
- The commented-out swapped call is the deliverable: the type system as documentation.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


