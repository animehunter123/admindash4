
# 078 — The Builder Pattern

## Concept

A builder collects optional settings through chainable &mut self -> &mut Self methods and validates everything at once in build() -> Result<T, String>.

## Task

Build a SearchQueryBuilder for bookmark search: required query text, optional scope (bookmarks/administrative), optional tag filter, page size defaulting to 20 and validated to 1..=200. build() returns all validation problems it can find, not just the first.

## Starter

```rust
struct SearchQuery { text: String, scope: String, tag: Option<String>, per_page: usize }
struct SearchQueryBuilder { /* TODO: mirror fields, all optional-ish */ }
// TODO: new(text), scope(), tag(), per_page(), build() -> Result<SearchQuery, Vec<String>>
```

## Hints

- Builder methods take &mut self and return &mut Self for chaining.
- Collect errors into a Vec<String> in build() — users fix everything in one pass.
- Defaults live in the builder's new(), not scattered at call sites.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


