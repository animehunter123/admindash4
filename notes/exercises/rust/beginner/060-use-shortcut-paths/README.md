
# 060 — use the Shortcut

## Concept

use brings a path into scope so you can refer to it by its short name.

## Task

Bring std::collections::HashMap into scope with use, create one, and note in a comment how the fully qualified name compares with the short one you now type.

## Starter

```rust
// TODO: use statement here
fn main() {
    let mut scores = HashMap::new();
    scores.insert("crabs", 1);
    println!("{:?}", scores);
}
```

## Hints

- The use line sits at the top of the file, outside main.
- After the import, HashMap::new() needs no std::collections:: prefix.
- Idiomatic use imports types and modules, not usually functions.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


