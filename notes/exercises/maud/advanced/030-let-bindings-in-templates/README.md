
# 030 — @let: Compute Once, Splice Twice

## Concept

@let binds a computed value inside html! so expensive or repeated expressions (counts, formatted dates, class strings) are computed once and spliced many times.

## Task

Render a folder summary that computes the total descendant link count once with @let and uses it in three places: the heading, a badge, and an aria-label. Also @let a pluralized label ('1 link' vs '7 links') instead of repeating the conditional.

## Starter

```rust
use maud::{html, Markup};
fn count_links(n: &Node) -> usize { todo!() }
struct Node { title: String, children: Vec<Node>, href: Option<String> }
fn folder_summary(n: &Node) -> Markup {
    html! { // TODO: @let total = count_links(n); then splice three times
    }
}
```

## Hints

- @let total = expr; — the semicolon matters, and the binding lives for the rest of the block.
- Pluralization: @let label = if total == 1 { "1 link" } else { ... } — build a String.
- If you find yourself calling the same fn twice in one template, that's the @let smell.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


