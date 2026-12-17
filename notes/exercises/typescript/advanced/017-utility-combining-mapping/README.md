
# TypeScript 017 - Combining Utilities & Mapped Types

> Track: TypeScript · Exercise 17 of 25 · Hints only - no solutions.

## Concept

Real code composes utilities: Partial<Pick<T,...>> for edit forms, Readonly<Record<...>> for constant tables, and hand-written mapped types { [K in keyof T]: ... } when no built-in fits.

## Task

Build: (1) type NodeEditPatch = Partial<Pick<NodeRecord, "title" | "url" | "tags">>, (2) type ReadonlyScopeLabels = Readonly<Record<Scope, string>>, (3) your own mapped type type Nullable<T> = { [K in keyof T]: T[K] | null } applied to Bookmark, with a value using null for a field. Re-declare NodeRecord, Scope, Bookmark.

## Starter snippet

```typescript
// Re-declare NodeRecord, Scope, Bookmark here.
// TODO
```

## Hints

- Mapped type syntax mirrors the built-ins - Partial is exactly this shape internally.
- Composition order matters: Partial<Pick<>> vs Pick<Partial<>> - try both in a comment.

## Check yourself

All three types compile and values demonstrate each.

---
*Try it before peeking at any reference. If stuck, re-read the Concept and use only one hint at a time.*


