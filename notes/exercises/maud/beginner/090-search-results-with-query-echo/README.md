
# 090 — You Searched For… Trouble

## Concept

Search results echo the query (escaped) above a list or an empty state.

## Task

Build fn search_page(q, results) rendering an h2 echoing q, then results as linked list items or a No results for q empty state that also echoes q — twice the echo, twice the escaping practice.

## Starter

```rust
use maud::{html, Markup};
fn search_page(q: &str, results: &[String]) -> Markup {
    // TODO: h2 with (q); @if results.is_empty() empty state @else ul
}
```

## Hints

- The query is attacker-controlled text — plain splices keep it safe.
- Reuse the empty-state pattern from exercise 27.
- Test with a query containing <script> for peace of mind.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


