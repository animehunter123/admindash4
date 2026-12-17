
# 095 — Project: Bookmark Importer

## Concept

Project combining lines, split_once, struct construction, and counting successes versus Result-style failures.

## Task

Import lines formatted 'title | url' into Bookmark structs: good lines become bookmarks in a Vec, lines missing the separator are counted as rejects. Print the vault size, the reject count, and every imported title.

## Starter

```rust
struct Bookmark { title: String, url: String, visits: u32 }
fn main() {
    let raw = "Rust Book | rust-lang.org\nbad line here\nDocs | doc.rust-lang.org";
    // TODO: iterate raw.lines(), split_once('|'), build or reject
}
```

## Hints

- split_once returns Option<(&str, &str)> — match or if let it.
- trim() both halves before storing them as Strings.
- visits can start at 0 for fresh imports.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


