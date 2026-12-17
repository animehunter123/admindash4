
# 031 — The Souvenir Eater

## Concept

Passing a String to a function moves it into the function's parameter.

## Task

Write a function that takes a souvenir String and prints it being shelved. Call it from main, and comment on why main cannot use the souvenir afterwards.

## Starter

```rust
fn shelve(souvenir: String) {
    // TODO: print the shelving
}
fn main() {
    let mug = String::from("I went to the borrow checker and all I got was this mug");
}
```

## Hints

- A parameter typed String takes ownership on the call.
- The value is dropped when the function ends.
- Pass mug by value — no & anywhere yet.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


