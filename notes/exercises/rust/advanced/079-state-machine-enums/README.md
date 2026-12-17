
# 079 — Enums as State Machines

## Concept

Modeling states as enum variants (with per-state data) makes illegal transitions unrepresentable: a function takes Draft and returns Published, never a flag soup.

## Task

Model a kanban card lifecycle: Draft -> InReview -> Published -> Archived, where InReview carries a reviewer name and Published carries a timestamp. Write transition functions that consume one state and return Result<NextState, String>, and reject skipping review with a clear error.

## Starter

```rust
enum Card { Draft { title: String }, InReview { title: String, reviewer: String }, Published { title: String, at: u64 }, Archived { title: String } }
// TODO: submit(card, reviewer), approve(card, at), archive(card)
```

## Hints

- Consume the old state (take self by value) so a used Draft can't be submitted twice.
- Match exhaustively and return Err for transitions that don't make sense from that state.
- Move shared fields (title) out of the matched variant into the new one.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


