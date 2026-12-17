
# 073 — panic! Lifeboat Drill

## Concept

panic! aborts the current thread with a message when the program reaches an impossible state.

## Task

Write a countdown function that panics with a clear message if asked to start below zero, call it safely once, and leave the unsafe call commented out with a note about what it prints.

## Starter

```rust
fn countdown_from(n: i32) {
    // TODO: panic! if n is negative, else print n
}
fn main() {
    countdown_from(3);
}
```

## Hints

- panic!("message") behaves like println! for formatting.
- Run the bad call once in a scratch copy to read a real panic message and backtrace note.
- Panics are for bugs and impossibilities, not everyday bad input — that is Result's job.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


