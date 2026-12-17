
# 073 — From Vec to <ul>

## Concept

Rendering a collection as HTML means mapping items to strings and joining them into one Html response — the manual ancestor of templating.

## Task

Build GET /animals holding a hard-coded Vec of animal names in the handler, rendering them as an HTML unordered list inside an <h1>-topped page. Escape nothing, template nothing: format! and join do the whole job, and seeing the seams is the point.

## Starter

```rust
async fn animals() -> axum::response::Html<String> {
    let animals = vec!["axolotl", "capybara", "quokka"];
    // TODO: map to <li> strings, join, wrap in a page
    todo!()
}
```

## Hints

- iter().map(|a| format!("<li>{a}</li>")).collect::<String>() builds the list body in one expression.
- Html<String> accepts the owned page you assembled.
- User-supplied text would need escaping; hard-coded axolotls are safe.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


