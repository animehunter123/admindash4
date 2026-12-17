
# 100 — Capstone: Pocket Dashboard

## Concept

Capstone combining structs, an enum, Vec, HashMap, modules, match dispatch and Result — everything from chapters 1-10.

## Task

Assemble a pocket dashboard: a stats module computing average and mode of a Vec<i32>, a Bookmark vault with find_by_title, and a Command enum menu dispatched by match. Wire all three into main printing one tidy dashboard report.

## Starter

```rust
mod stats { // TODO: pub fn average(numbers: &[i32]) -> Option<f64>
}
struct Bookmark { title: String, url: String, visits: u32 }
fn main() {
    // TODO: build data, run the three parts, print the report
}
```

## Hints

- Reuse patterns, not code files: entry counting for mode, Option for empty average, if let for the bookmark hit.
- Keep each part in its own function so main reads like a table of contents.
- If it compiles and prints a coherent report, you have finished the basic track — nicely done.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


