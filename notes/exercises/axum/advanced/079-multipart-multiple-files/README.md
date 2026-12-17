
# 079 — Many Files, One Form

## Concept

Multipart::next_field iterates fields one by one; file fields expose file_name() and bytes() while text fields give text().

## Task

Build POST /upload accepting a multipart form with any mix of fields, returning JSON listing each file field's name and byte size while ignoring text fields gracefully.

## Starter

```rust
async fn upload(mut mp: Multipart) -> Result<Json<Vec<FileInfo>>, AppError> {
    // TODO: while let Some(field) = mp.next_field().await...
    todo!()
}
```

## Hints

- field.name(), field.file_name() and field.bytes() are the key methods.
- Multipart errors need a From or map into your AppError to use ?.
- Crafting a multipart body in a test by hand is fiddly — a small helper pays off.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


