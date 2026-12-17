
# 078 — Import Type

## Concept

import type imports only types, making type-only dependencies explicit and erasable.

## Task

A view file needs the Bookmark type but none of the model file's runtime code. Write the import type statement for it, plus a normal import for a createBookmark function, showing you know which is which.

## Starter

```typescript
// models.ts exports: interface Bookmark, function createBookmark
// view.ts — TODO: write both import lines
let draft;
```

## Hints

- import type uses the same braces syntax with the type keyword added.
- Type-only imports are erased completely at compile time.
- Mixing both in one file is normal — values one way, types the other.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


