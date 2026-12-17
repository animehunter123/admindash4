
# 071 — Galleries with figure and figcaption

## Concept

Semantic image markup pairs <figure> with <figcaption> and meaningful alt text; a lazy-loading attribute and width/height hints prevent layout shift.

## Task

Build a photo gallery from Vec<Photo> (src, alt, caption, w, h): a grid of figures with loading="lazy", explicit width/height attributes, captions under images, and an empty-gallery state. Alt text splices as an attribute — a quote in alt must not break out (test it).

## Starter

```rust
use maud::{html, Markup};
struct Photo { src: String, alt: String, caption: String, w: u32, h: u32 }
fn gallery(photos: &[Photo]) -> Markup { todo!() }
```

## Hints

- img is a void element in maud: no {} block after it.
- alt=(photo.alt) — attribute splices escape quotes automatically; your test asserts &quot; appears.
- figcaption inside figure, after the img — order matters to the semantics.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


