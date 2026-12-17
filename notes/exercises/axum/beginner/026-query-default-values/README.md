
# 026 — Defaults, Dear Watson

## Concept

serde's #[serde(default)] and default functions give Query fields fallback values when parameters are omitted.

## Task

Build GET /gallery with a limit field that defaults to 10 and a sort field that defaults to the string "newest" (via a default function), so /gallery, /gallery?limit=3, and /gallery?limit=3&sort=oldest all work and the response reports the effective values.

## Starter

```rust
fn default_sort() -> String { "newest".to_string() }

#[derive(serde::Deserialize)]
struct Gallery {
    #[serde(default = "default_limit")] limit: u32,
    // TODO: sort with default_sort
}
fn default_limit() -> u32 { 10 }
```

## Hints

- #[serde(default)] alone uses the type's Default impl; named functions let you pick 10 instead of 0.
- Defaults apply per-field: providing limit must not disturb sort's default.
- The response should print effective values so you can see the defaults fire.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


