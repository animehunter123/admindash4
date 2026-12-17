
# 069 — Error Pages with Dignity

## Concept

Error pages are components parameterized by status code: big code, friendly title, what happened, and the way home — with the request path echoed escaped when shown.

## Task

Build error_page(code: u16, path: &str) handling 403, 404, and 500 with distinct copy (a @match on code), showing the attempted path in a <code> element for 404 only, and a home link on all. Unknown codes fall back to a generic message without panicking.

## Starter

```rust
use maud::{html, Markup};
fn error_page(code: u16, path: &str) -> Markup {
    // TODO: @let (title, msg) from match; 404 additionally shows path
    todo!()
}
```

## Hints

- Match arms: 403 => ..., 404 => ..., 500 => ..., _ => generic — the wildcard is correct HERE.
- Path in <code> splices escaped: paths are user input wearing a trenchcoat.
- Keep the layout light: error pages must render even when the fancy stuff is what's broken.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


