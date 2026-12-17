
# 024 — A Nickname, If Any

## Concept

@if let pattern matches inside a template, e.g. @if let Some(x) = opt.

## Task

Given an optional nickname, render it in parentheses after the full name when present, and just the full name when absent.

## Starter

```rust
use maud::{html, Markup};
fn display(name: &str, nick: Option<&str>) -> Markup {
    // TODO: @if let Some(n) = nick
}
```

## Hints

- @if let works like Rust's if let, binding the inner value.
- The bound variable is spliced with (n) inside the block.
- No @else is needed when absence means adding nothing.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


