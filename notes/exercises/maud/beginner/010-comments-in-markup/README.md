
# 010 — Notes to Future You

## Concept

Rust comments (// and /* */) work inside html! and never reach the output.

## Task

Add a // comment above each element of a small about section explaining what it is, and verify the comments do not appear in the rendered string.

## Starter

```rust
use maud::{html, Markup};
fn about() -> Markup {
    // TODO: commented h2 and p
}
```

## Hints

- Comments are Rust comments, not HTML <!-- --> comments.
- Place them between elements inside the macro.
- Render with .into_string() and search for your comment text.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


