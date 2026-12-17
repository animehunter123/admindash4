
# 066 — FormData, Decanted

## Concept

Extracting typed values from FormData's string | File union.

## Task

Write parseNodeForm(data: FormData): { title: string; pageSize: number } reading entries, rejecting File values where text belongs, and converting the page size — FormData hands you everything as strings and wishes you luck.

## Starter

```typescript
// TODO: parseNodeForm(data: FormData)
// data.get('title') returns FormDataEntryValue | null
```

## Hints

- FormDataEntryValue is string | File — the File check is not optional.
- null means the field was absent; decide per field whether that is an error or a default.
- Number('') is 0, not NaN — validate the raw string before converting.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


