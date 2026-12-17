
# 060 — Mistakes, Itemized

## Concept

Validation errors render as a conditional list above a re-shown form.

## Task

Given Vec<String> errors, render a ul.errors with one li per error when the list is non-empty, and nothing when it is empty — a form's conscience, itemized.

## Starter

```rust
use maud::{html, Markup};
fn errors(errors: &[String]) -> Markup {
    // TODO: @if !errors.is_empty() { ul.errors { @for } }
}
```

## Hints

- Guard the whole list with one @if.
- Error strings splice escaped — they may contain user input.
- This partial composes above any form partial.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


