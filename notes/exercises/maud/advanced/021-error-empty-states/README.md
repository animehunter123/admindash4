
# Maud 021 - Error & Empty States as Markup

> Track: Maud · Exercise 21 of 25 · Hints only - no solutions.

## Concept

Empty searches, 404s, and 'no results' are templates too: consistent markup, a helpful action link, and the user's query echoed - escaped, always, since it is attacker-controlled text.

## Task

Write fn not_found(path: &str) -> Markup and fn no_results(query: &str) -> Markup (echo the query in quotes, show a 'clear search' link). Both through layout(). Test no_results with a query containing <b>.

## Starter snippet

```rust
use maud::{html, Markup};
// TODO: not_found + no_results via layout
```

## Hints

- Echoing the query is the test: it must come out escaped.
- Status codes are axum's job - this fn only makes the body; note that split.

## Check yourself

Hostile query renders as text; both pages share layout chrome.

---
*Try it before peeking at any reference. If stuck, re-read the Concept and use only one hint at a time.*


