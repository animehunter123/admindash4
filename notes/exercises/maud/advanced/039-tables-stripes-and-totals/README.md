
# 039 — Stripes, Totals, and Honest Tables

## Concept

Row striping via index-aware loops (@for with enumerate in a @let or a pre-zipped iterator) and a <tfoot> computed from the same data keep tables readable and truthful.

## Task

Render an attachments report table: filename, size (humanized: KB/MB), downloads — zebra-striped rows via the loop index, and a footer row with total size and total downloads computed from the data, never passed in separately where it could disagree.

## Starter

```rust
use maud::{html, Markup};
struct FileRow { name: String, bytes: u64, downloads: u64 }
fn report(rows: &[FileRow]) -> Markup {
    html! { // TODO: table with thead, striped tbody via enumerate, tfoot totals
    }
}
```

## Hints

- @for (i, row) in rows.iter().enumerate() gives the index for .alt[i % 2 == 1] toggles.
- Compute totals with @let before the table: rows.iter().map(|r| r.bytes).sum().
- Humanize sizes with a small Rust helper fn — templates call functions, they don't do arithmetic gymnastics.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


