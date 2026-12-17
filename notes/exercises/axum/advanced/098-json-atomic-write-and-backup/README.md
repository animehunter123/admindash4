
# 098 — Write, Rename, Breathe Easy

## Concept

Atomic saves write to a temp file then rename over the target, so a crash mid-write never leaves a truncated store; a .bak copy adds a second chance.

## Task

Upgrade save_store to: copy the current file to path.bak, write the new JSON to path.tmp, then rename .tmp over the real path; test that after two saves the .bak holds the first version.

## Starter

```rust
fn save_store_atomic(path: &Path, store: &Store) -> Result<(), AppError> {
    // TODO: fs::copy to .bak, fs::write to .tmp, fs::rename
    todo!()
}
```

## Hints

- Path::with_extension("bak") and ("tmp") build the sibling paths.
- rename within one filesystem is atomic; across filesystems it is not — same dir avoids that.
- If the very first save has no existing file, the .bak step must be optional.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


