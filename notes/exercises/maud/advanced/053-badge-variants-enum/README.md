
# 053 — Badges with a Variant Enum

## Concept

A BadgeKind enum (Info/Success/Warning/Danger/Neutral) mapped to classes in one @match keeps badge styling consistent and call sites semantic.

## Task

Build badge(kind, text) where kind selects class + an optional leading symbol (✓, !, ×, i), then use it to render a post's three simultaneous states (Pinned=Info, Protected=Danger, Mine=Success) in a row. A call site must never pass a raw class name.

## Starter

```rust
use maud::{html, Markup};
enum BadgeKind { Info, Success, Warning, Danger, Neutral }
fn badge(kind: BadgeKind, text: &str) -> Markup {
    // TODO: @let (class, symbol) = @match or plain match before html!
    todo!()
}
```

## Hints

- A plain Rust match returning (&str, &str) before html! is often cleaner than @match here.
- Symbols are text content — they splice escaped harmlessly; don't PreEscape them.
- Derive Clone/Copy on the enum so callers can reuse a kind value.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


