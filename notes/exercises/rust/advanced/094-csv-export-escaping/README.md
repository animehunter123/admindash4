
# 094 — Mini-Project: Export Without Breaking CSV

## Concept

CSV escaping is a small spec: quote fields containing commas, quotes, or newlines, and double any inner quotes — hand-rolled correctly beats almost-right.

## Task

Write a board exporter producing CSV text from posts (title, author, tags joined by ';', body) that survives titles like 'He said "hi", twice' and multi-line bodies. Include the header row, and test by asserting the exact expected output string for nasty inputs.

## Starter

```rust
fn csv_field(s: &str) -> String {
    // TODO: quote when needed, double inner quotes
    todo!()
}
fn export_csv(posts: &[Post]) -> String { todo!() }
```

## Hints

- The trigger set is exactly three characters: comma, double-quote, newline.
- tags joined with ';' sidesteps commas inside the list itself — a deliberate format choice.
- Build output with a String and push_str; end every row with \n including the last.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


