
# 080 — Bouncer for File Types

## Concept

Upload validation checks the extension (or content type) against an allow-list and enforces a per-file byte cap before saving anything.

## Task

Extend an upload handler to accept only .png/.jpg/.txt files under 10 KB, returning 415 for a bad type and 413 for an oversize file, with the checks happening before any bytes are kept.

## Starter

```rust
const ALLOWED: [&str; 3] = ["png", "jpg", "txt"];
const MAX: usize = 10 * 1024;
// TODO: check file_name extension, then bytes length
```

## Hints

- Extension extraction: rsplit('.') on the file name, lowercased.
- Trusting extensions is naive — add a comment naming content-type sniffing as the grown-up step.
- StatusCode::UNSUPPORTED_MEDIA_TYPE is 415's constant name.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


