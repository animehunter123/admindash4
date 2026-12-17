
# Axum 019 - Multipart & File Uploads (Concept + Code)

> Track: Axum · Exercise 19 of 25 · Hints only - no solutions.

## Concept

The Multipart extractor streams form fields including files. Production rules admindash4 enforces: size caps, allow-listed extensions, store under generated names, never trust the client filename.

## Task

Write a POST /upload handler iterating multipart.next_field().await, printing each field name, and for a file field its file_name and byte length (read bytes in memory only). Add comments naming the three production safeguards where each would go. Test with curl -F if you run it.

## Starter snippet

```rust
use axum::extract::Multipart;
// TODO: loop fields, report name/size
```

## Hints

- Body-consuming extractors (Multipart/Json/Form) go last in handler argument order.
- field.bytes().await loads the file in memory - fine here, streaming is the production step.

## Check yourself

Uploading a small file reports its name and size; safeguards are commented in place.

---
*Try it before peeking at any reference. If stuck, re-read the Concept and use only one hint at a time.*


