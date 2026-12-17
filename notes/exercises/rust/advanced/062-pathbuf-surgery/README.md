
# 062 — PathBuf Surgery

## Concept

Path/PathBuf methods (join, extension, file_stem, with_extension, components) manipulate paths as structured data, never string concatenation.

## Task

Write an upload-file organizer: given paths like 'uploads/2024/Photo.JPG', produce a safe storage name (lowercased stem, extension checked against an allow-list of image/office types, directories stripped). Reject anything with a '..' component and explain why string surgery would have missed it.

## Starter

```rust
use std::path::Path;
fn safe_name(p: &Path) -> Option<String> {
    // TODO: components check, file_stem, extension allow-list
    todo!()
}
```

## Hints

- path.components() exposes ParentDir components explicitly — match on Component variants.
- extension() returns Option<&OsStr>; compare case-insensitively via to_string_lossy().to_lowercase().
- join() with an absolute or '..' argument does surprising things — that's the lesson.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


