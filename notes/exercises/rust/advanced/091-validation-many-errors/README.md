
# 091 — Validation: Report Everything

## Concept

Validation that accumulates Vec<Error> instead of failing fast lets a form show every problem at once; Result<T, Vec<E>> is the signature.

## Task

Write validate_node(title, href, tags) -> Result<ValidNode, Vec<String>> checking: title non-empty and <= 80 chars, href starts with http://, https://, or /, at most 5 tags, no duplicate tags, no tag over 24 chars. A node breaking three rules must return exactly three messages, in field order.

## Starter

```rust
fn validate_node(title: &str, href: &str, tags: &[String]) -> Result<(), Vec<String>> {
    let mut errors = Vec::new();
    // TODO: push a message per broken rule, Ok only if errors is empty
    todo!()
}
```

## Hints

- Push into errors as you go; the final if errors.is_empty() decides Ok vs Err(errors).
- Duplicate detection: compare tags.len() with a HashSet of tags' length.
- Keep messages user-shaped: name the field and the limit, not the code.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


