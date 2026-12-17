
# 057 — Remember the Search

## Concept

A search form re-renders its input with the current query so the text survives the submit.

## Task

Given the current query string, render a GET form to /search with an input named q prefilled with the query — admindash4's search box behavior.

## Starter

```rust
use maud::{html, Markup};
fn search_box(q: &str) -> Markup {
    // TODO: form method="get" action="/search" { input name="q" value=(q) }
}
```

## Hints

- GET forms put values in the URL — method="get".
- Prefill with value=(q); escaping keeps quotes in queries safe.
- An empty query still renders the form, just with an empty value.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


