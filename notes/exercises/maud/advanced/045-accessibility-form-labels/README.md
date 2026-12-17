
# 045 — Labels, Descriptions, Errors

## Concept

Accessible forms wire label for= to input id=, connect help/error text with aria-describedby, and mark invalid fields aria-invalid="true" — all relationships by id.

## Task

Build a text_field component taking name, label, value, optional help text, and optional error: it generates matching ids from the field name, renders label + input + help + error with correct aria-describedby listing exactly the ids that exist, and adds aria-invalid only when there's an error.

## Starter

```rust
use maud::{html, Markup};
fn text_field(name: &str, label: &str, value: &str, help: Option<&str>, error: Option<&str>) -> Markup {
    // TODO: @let id/name-derived ids; conditional describedby list
    todo!()
}
```

## Hints

- Build the describedby string conditionally in Rust: join the help id and/or error id that will actually render.
- aria-invalid="true" only in the error branch — attribute presence with a wrong value is its own bug.
- The error paragraph should also have role or be reachable — keep it simple: id + describedby suffices here.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


