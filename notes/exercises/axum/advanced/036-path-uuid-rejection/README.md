
# 036 — The UUID Bouncer

## Concept

Path<Uuid> parses the segment with FromStr; an unparseable value becomes a 400 rejection before your handler runs.

## Task

Make GET /widgets/{id} take Path<Uuid>, return the widget id as JSON, and write oneshot tests for a real UUID (200) and for the string banana (400).

## Starter

```rust
use uuid::Uuid;
async fn show(Path(id): Path<Uuid>) -> Json<Uuid> { todo!() }
// TODO: two oneshot tests
```

## Hints

- Add uuid with the v4 feature to generate a valid id in the test.
- The handler body never sees the bad value — the extractor rejects first.
- Assert on status codes; the rejection body text is Axum's, not yours.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


