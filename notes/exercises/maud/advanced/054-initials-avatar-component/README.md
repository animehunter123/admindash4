
# 054 — Initials Avatars, No Images Needed

## Concept

A deterministic avatar: initials from the name plus a color class chosen by hashing the name — pure function of input, so tests can pin exact output.

## Task

Build avatar(name, size_class) rendering a span with up-to-two initials (first letters of first/last words, uppercased) and one of 6 color classes selected by a simple byte-sum hash of the name. Handle single-word names, empty names ('?'), and hyphenated first names sensibly; pin all cases in tests.

## Starter

```rust
use maud::{html, Markup};
fn initials(name: &str) -> String { todo!() }
fn colour_class(name: &str) -> &'static str { todo!() }
fn avatar(name: &str, size: &str) -> Markup { todo!() }
```

## Hints

- split_whitespace gives words; take first char of first and last via chars().next().
- Byte-sum modulo 6 is deterministic across runs — unlike RandomState HashMap hashing. Don't use hashers with random seeds.
- The span needs role="img" and aria-label=(name) so the initials aren't read letter-by-letter.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


