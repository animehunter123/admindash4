
# 074 — Progress Bars That Clamp

## Concept

A progress bar's width style is computed data: percent clamped to 0..=100 in Rust, rendered via style attribute plus proper role/aria-valuenow for assistive tech.

## Task

Build progress(label, value, max) rendering a labeled bar: percent = value*100/max clamped, a div role="progressbar" with aria-valuemin/max/now, an inner fill div with style width, and the percent as visible text. max = 0 must not divide by zero or render NaN%.

## Starter

```rust
use maud::{html, Markup};
fn progress(label: &str, value: u64, max: u64) -> Markup {
    // TODO: @let pct computed + clamped in Rust before html!
    todo!()
}
```

## Hints

- Compute pct as f64 or integer math — integer (value * 100 / max) with a max==0 guard is simplest and testable.
- style=(format!("width: {}%", pct)) — dynamic style via attribute splice.
- aria-valuenow takes the raw value, aria-valuemax the max — not the percent.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


