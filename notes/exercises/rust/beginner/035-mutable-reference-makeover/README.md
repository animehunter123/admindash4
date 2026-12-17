
# 035 — Mutable Borrow Makeover

## Concept

A mutable reference &mut lets a function change the borrowed value in place.

## Task

Write a shout function that takes &mut String and appends three exclamation marks. Apply it to a sleepy announcement and print the newly loud result.

## Starter

```rust
fn shout(text: &mut String) {
    // TODO: append the exclamation marks
}
fn main() {
    let mut announcement = String::from("the library is open");
}
```

## Hints

- Three things need mut flavor: the variable, the call, and the parameter type.
- push_str works through a mutable reference.
- Nothing is returned; the change happens in place.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


