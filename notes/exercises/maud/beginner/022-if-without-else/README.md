
# 022 — Admins Only, Quietly

## Concept

An @if with no @else renders nothing when the condition is false.

## Task

Render an Admin badge next to a username only when is_admin is true; ordinary users see just their name, no empty badge-shaped hole.

## Starter

```rust
use maud::{html, Markup};
fn user_line(name: &str, is_admin: bool) -> Markup {
    // TODO: name plus @if badge
}
```

## Hints

- Place the @if block as a sibling of the name splice inside a p or span.
- Nothing — not even whitespace markup — is emitted for a false branch.
- A span makes a tidy badge element.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


