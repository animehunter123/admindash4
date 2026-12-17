
# 096 — Big Pages, Borrowed Data

## Concept

Rendering performance in maud is mostly allocation discipline: pre-size with Markup::render into one String, avoid building intermediate Markup per row when a direct loop writes the same output.

## Task

Render a 500-row audit-log table two ways — (a) collecting a Vec<Markup> of rows then splicing, (b) one html! with the @for inline — and compare with a simple timing print in an example main (not a benchmark suite). Write up which was faster and WHY in comments, including when (a)'s flexibility is worth it anyway.

## Starter

```rust
use maud::{html, Markup};
struct LogRow { ts: String, actor: String, action: String }
fn table_collect(rows: &[LogRow]) -> Markup { todo!() }
fn table_inline(rows: &[LogRow]) -> Markup { todo!() }
```

## Hints

- Both versions must produce IDENTICAL strings — assert equality in a test before timing anything.
- Vec<Markup> allocates a String per row plus the final concatenation; inline writes once.
- std::time::Instant around each render, several iterations, is enough for an order-of-magnitude feel.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


