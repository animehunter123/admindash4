
# 094 — Fragments Without a Shell

## Concept

A Markup value need not be a full document — fragments splice into htmx-style partial responses.

## Task

Write fn post_list_fragment(posts) returning only a ul of post titles (no html or body), suitable for swapping into an existing page — admindash4's panel updates work this way.

## Starter

```rust
use maud::{html, Markup};
fn post_list_fragment(titles: &[String]) -> Markup {
    // TODO: just the ul, no document shell
}
```

## Hints

- Skip DOCTYPE and html entirely — the caller owns the page.
- The fragment is a normal partial function; only its content differs.
- Test that the output starts with <ul.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


