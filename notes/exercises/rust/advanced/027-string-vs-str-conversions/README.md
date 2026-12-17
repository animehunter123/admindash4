
# 027 — String, &str, and the Border Crossings

## Concept

to_string(), .to_owned(), .clone(), as_str(), &String deref coercion, and format! each cross the owned/borrowed border differently.

## Task

Build a greeting-card maker that stores owned names in a Vec<String> but formats cards through functions taking &str, with zero unnecessary clones. Add a counter-based test or comments marking exactly where each allocation happens.

## Starter

```rust
fn card(name: &str, event: &str) -> String {
    todo!() // TODO: one format!, no clones of the inputs
}
fn main() { let names = vec!["Figa".to_string()]; }
```

## Hints

- &String coerces to &str automatically at call sites — lean on deref coercion.
- format! allocates one new String; pushing into a reused buffer with push_str allocates less often.
- If a function only reads, its parameter should be &str, never String.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


