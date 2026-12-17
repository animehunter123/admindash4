
# 089 — Good News, Briefly

## Concept

A flash message partial branches on a kind enum to pick styling and icon text.

## Task

Given an enum Flash { Success(String), Error(String) } and an Option<Flash>, render a dismissible-looking div.flash with class success or error and the message — news that pops up, then politely leaves.

## Starter

```rust
use maud::{html, Markup};
enum Flash { Success(String), Error(String) }
fn flash(f: &Option<Flash>) -> Markup {
    // TODO: @match f { Some(Flash::Success(m)) => ..., Some(Flash::Error(m)) => ..., None => ... }
}
```

## Hints

- @match on the Option with patterns for each variant.
- The None arm can render empty markup: html! {} style block or nothing.
- Messages splice escaped — flashes often echo user actions.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


