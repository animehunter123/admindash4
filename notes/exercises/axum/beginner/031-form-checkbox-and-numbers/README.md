
# 031 — Checkboxes Lie by Omission

## Concept

Unchecked HTML checkboxes send nothing at all, so form structs model them as Option<String> or bool-with-default rather than plain bool.

## Task

Build a pizza order form (GET page + POST handler) with a size text field, an extra_cheese checkbox, and a quantity number input parsed as u32. The POST reply summarizes the order, treating a missing checkbox as 'no extra cheese'. Order for the whole office; the struct must survive reality.

## Starter

```rust
#[derive(serde::Deserialize)]
struct Order {
    size: String,
    quantity: u32,
    extra_cheese: Option<String>, // present = "on" when ticked
}
// TODO: form page + POST handler
```

## Hints

- A ticked checkbox arrives as the string "on"; unticked arrives as a missing key.
- extra_cheese.is_some() is your boolean.
- quantity: u32 rejects a non-number automatically — try it and see.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


