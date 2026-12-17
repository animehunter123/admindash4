
# 017 — Mad Libs Response

## Concept

Handlers can build responses dynamically with format! and return the resulting String.

## Task

Write GET /welcome that returns a String built with format! combining a hard-coded visitor name and a hard-coded visit count into one sentence like "Welcome back, Petra — visit number 7!". The point is the string is assembled at request time, not stored anywhere.

## Starter

```rust
async fn welcome() -> String {
    let name = "Petra";
    let visits = 7;
    // TODO: format! the sentence and return it
    todo!()
}
```

## Hints

- format! returns a String, and String implements IntoResponse.
- Inline captured identifiers in format strings ({name}) work on modern Rust.
- No state yet — hard-coded values are the honest version of this exercise.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


