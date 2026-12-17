
# 076 — Components All the Way Down

## Concept

Components call other components: a list component splices an item component per element.

## Task

Write fn todo_item(text, done) rendering an li, and fn todo_list(items) that loops splicing todo_item — a matryoshka of good organization.

## Starter

```rust
use maud::{html, Markup};
fn todo_item(text: &str, done: bool) -> Markup { todo!() }
fn todo_list(items: &[(&str, bool)]) -> Markup {
    // TODO: ul { @for (t, d) in items { (todo_item(t, *d)) } }
}
```

## Hints

- The list function never writes li markup itself — it delegates.
- Splice each item call inside the loop block.
- Pass values out of the tuple by destructuring.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


