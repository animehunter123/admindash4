
# 081 — Filenames That Try to Escape

## Concept

User-supplied filenames may contain ../, slashes and absolute paths; sanitizing to a bare file name prevents directory traversal on save.

## Task

Write sanitise_filename(name) -> Option<String> that strips any directory components and rejects empty or dot-only results, unit-test it against ../../etc/passwd, a/b.txt and .., then use it in an upload handler.

## Starter

```rust
fn sanitise_filename(name: &str) -> Option<String> { todo!() }
// Tests: traversal, nested path, plain name, ".."
```

## Hints

- std::path::Path::file_name does most of the stripping for you.
- Reject after stripping: an input of only ../ leaves nothing usable.
- This pure function deserves more tests than the handler around it.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


