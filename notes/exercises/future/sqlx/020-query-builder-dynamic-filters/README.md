
# 020 — The QueryBuilder Buffet

## Concept

sqlx::QueryBuilder assembles SQL at runtime with push, push_bind and build_query_as for conditions you cannot know at compile time.

## Task

The admin search form has optional filters — maybe a tree, maybe a tag, maybe neither, the user is feeling mysterious. Use QueryBuilder to start from a base SELECT and append each WHERE fragment only when its filter is Some, binding values safely as you go.

## Starter

```rust
use sqlx::query_builder::QueryBuilder;
// TODO: base query, then push(" AND tree = ") + push_bind(tree) per present filter
// TODO: build_query_as::<Bookmark>() and fetch_all
```

## Hints

- push writes raw SQL text; push_bind writes the placeholder AND queues the value — never format values into the string yourself.
- Remember the spaces: QueryBuilder does not add separators between pushes.
- build_query_as needs the row type to implement FromRow.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


