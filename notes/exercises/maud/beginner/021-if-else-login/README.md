
# 021 — Logged In or Just Visiting?

## Concept

@if / @else inside html! chooses markup by a Rust condition.

## Task

Given a logged_in flag, render a Logout link when true and a Login link when false — the door behaves differently depending on your key.

## Starter

```rust
use maud::{html, Markup};
fn door(logged_in: bool) -> Markup {
    // TODO: @if logged_in { } @else { }
}
```

## Hints

- Control blocks inside html! start with @.
- Each branch is a block of markup in braces.
- @else follows the closing brace of the @if block.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


