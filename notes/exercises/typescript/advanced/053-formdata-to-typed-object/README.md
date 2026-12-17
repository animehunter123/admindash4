
# 053 — FormData In, Typed Object Out

## Concept

FormData entries are string | File values; converting them into a typed form model requires per-field extraction and validation.

## Task

Write readNodeForm(fd: FormData): Result-ish { title: string; url: string; pinned: boolean } that pulls fields with fd.get, treats a missing pinned checkbox as false, rejects a File where a string belongs, and throws a field-naming error on bad input.

## Starter

```typescript
function readNodeForm(fd: FormData) {
  const title = fd.get('title'); // FormDataEntryValue | null
  // TODO: narrow each field deliberately
}
```

## Hints

- typeof value === 'string' separates text fields from File uploads.
- Checkbox semantics again: absent means false, the string 'on' means true.
- A tiny str(fd, name) helper removes the repeated narrowing noise.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


