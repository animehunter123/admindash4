
# 085 — A Fixture Worth Searching

## Concept

Search behavior (matching, ordering) is testable with a small, deliberately adversarial fixture set.

## Task

Seed six bookmarks whose titles and tags are designed to trip up naive search: substring matches, tag-only matches, a case difference, one exact title. Write tests asserting which results a search for 'rust' returns and in what order your implementation promises.

## Starter

```rust
-- fixture: 'Rust Book', 'rustacean notes', 'Cooking' (tag: rust), 'RUST', ...
#[tokio::test] async fn search_rust() { /* TODO: assert ids in order */ }
```

## Hints

- The fixture IS the specification — design titles that separate substring, prefix and tag matching.
- Decide case sensitivity on purpose (LOWER() both sides, or a citext/ICU collation) and let a test pin the decision.
- Assert the full ordered id list; 'contains' assertions let ranking bugs slip through.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


