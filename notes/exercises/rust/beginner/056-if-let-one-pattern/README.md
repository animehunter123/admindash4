
# 056 — if let, the Shortcut

## Concept

if let runs a block for one pattern and skips the rest — concise match for a single case.

## Task

Given Some(hat) as an Option<String>, use if let to print a celebration only when a hat exists, then repeat with None and confirm silence. No full match allowed.

## Starter

```rust
fn main() {
    let find1: Option<String> = Some(String::from("wizard hat"));
    let find2: Option<String> = None;
    // TODO: if let Some(hat) = find1 { ... }
}
```

## Hints

- The pattern goes left of =, the value on the right — backwards from match intuition.
- The bound name exists only inside the block.
- An else can tag along, but the exercise is about skipping it.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


