
# 095 — Search As You Type, Server Style

## Concept

A search-fragment endpoint takes the same Query params as a JSON search but renders result rows as HTML for hx-get swaps.

## Task

Build GET /search/results?q=... that filters state nodes by title substring and returns a <ul> fragment (or a 'no matches' row), reusing the filter logic from a JSON /api/search handler via a shared function.

## Starter

```rust
fn filter_nodes(nodes: &[Node], q: &str) -> Vec<&Node> { todo!() }
async fn results(Query(p): Query<SearchParams>) -> Html<String> { todo!() }
```

## Hints

- Extract the filter into a plain fn both handlers call — no HTTP types inside it.
- Empty q should return the 'type something' hint row, not everything.
- Case-insensitive contains is the expected match rule; state it in a test.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


