
# 030 — Everything Else Goes Here

## Concept

A _ wildcard arm in @match catches every unmatched value.

## Task

Given an HTTP status code, render specific messages for 200 and 404 and a generic Something happened for anything else.

## Starter

```rust
use maud::{html, Markup};
fn status_msg(code: u16) -> Markup {
    // TODO: @match code { 200 => ..., 404 => ..., _ => ... }
}
```

## Hints

- Literal number patterns work in @match arms.
- Put the wildcard last — arms are tried in order.
- Each arm can render a different element or class.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


