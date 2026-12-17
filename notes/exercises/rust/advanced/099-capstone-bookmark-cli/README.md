
# 099 — Capstone: Bookmark CLI

## Concept

Capstone: combine serde JSON storage, tree recursion, the entry API, FromStr, and Result-based errors into one small but complete command-line program.

## Task

Build a bookmark CLI storing a tree in a JSON file: commands add <parent-id> <title> <url>, list (indented tree), find <word> (breadcrumb results), remove <id>, each a subcommand parsed from args. Every command loads, transforms, and atomically saves; errors print friendly messages and exit non-zero.

## Starter

```rust
fn main() {
    let args: Vec<String> = std::env::args().collect();
    // TODO: dispatch on args[1]: add | list | find | remove
    // Reuse: Node, find/insert/flatten, save_atomic, StoreError
}
```

## Hints

- Write each command as its own function returning Result<(), YourError> and let main print + set the exit code.
- std::process::exit(1) after printing the error keeps main tidy.
- Test the pure transforms (insert/find/flatten) as unit tests; test the binary by running it once manually.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


