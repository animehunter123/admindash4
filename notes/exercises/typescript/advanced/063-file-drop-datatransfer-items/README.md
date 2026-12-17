
# 063 — Dropping Actual Files

## Concept

A file drop arrives via dataTransfer.files (FileList) and items (DataTransferItemList); Files are narrowed from items by kind and getAsFile().

## Task

Write a drop handler on an upload zone that collects File objects from dataTransfer.files, filters to image/* types, returns them as File[], and also handles items-based extraction for a pasted-file variant.

## Starter

```typescript
function filesFromDrop(dt: DataTransfer | null): File[] {
  // TODO: guard null, Array.from(dt.files), filter f.type.startsWith('image/')
}
```

## Hints

- FileList is array-like, not an Array — Array.from converts it.
- For items: item.kind === 'file' then item.getAsFile() which may return null.
- preventDefault on drop also stops the browser opening the file — forget it and suffer.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


