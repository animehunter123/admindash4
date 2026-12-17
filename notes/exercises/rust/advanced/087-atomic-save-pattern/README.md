
# 087 — Mini-Project: Save Without Tears

## Concept

Atomic save = write to a temp file in the same directory, flush, then rename over the target — a crash mid-save can never leave a half-written data file.

## Task

Implement save_atomic(path, contents) for the JSON store, plus a load_or_seed(path, seed) that returns the seed (and saves it) when the file is missing but propagates parse errors loudly instead of overwriting corrupt data. Test both paths in a temp directory.

## Starter

```rust
use std::{fs, path::Path};
fn save_atomic(path: &Path, contents: &str) -> std::io::Result<()> {
    // TODO: write to path.with_extension("tmp"), rename over path
    todo!()
}
```

## Hints

- Rename only replaces atomically when temp and target share a filesystem — same folder guarantees it.
- Distinguish ErrorKind::NotFound (seed it) from parse failure (never silently reseed over user data).
- Tests can use std::env::temp_dir() plus a unique subfolder name per test.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


