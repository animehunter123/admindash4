
# 070 — Attachment Lists by Extension

## Concept

File-type presentation is a mapping function: extension -> (icon, label) computed in Rust, rendered as a list with sizes and download links.

## Task

Render an attachment list where each file gets an icon by extension (🖼 image, 📄 doc/pdf, 🗜 archive, 🎬 video, ❔ other), a humanized size, and a download link. Extension matching is case-insensitive ('Photo.JPG' is an image) and files with no extension fall back gracefully.

## Starter

```rust
use maud::{html, Markup};
struct Attachment { name: String, bytes: u64 }
fn icon_for(name: &str) -> &'static str { todo!() }
fn attachment_list(files: &[Attachment]) -> Markup { todo!() }
```

## Hints

- Extract extension via rsplit('.') or Path::extension — lowercase before matching.
- icon_for as a pure fn gets its own unit tests, including 'archive.tar.gz' (gz wins) and 'README' (none).
- Filenames splice escaped — a file named '<b>.png' must not bold your page.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


