
# 036 — A Repository That Stores Anything (Typed)

## Concept

A generic class Repository<T extends { id: number }> gives CRUD methods whose types all flow from the single parameter T.

## Task

Implement Repository with add (rejecting duplicate ids), get, update(id, patch: Partial<T>), remove and list, then instantiate it for Node and for Widget without a line of duplicated logic.

## Starter

```typescript
class Repository<T extends { id: number }> {
  #items = new Map<number, T>();
  // TODO: add/get/update/remove/list
}
```

## Hints

- update merging a Partial<T> over the stored item keeps the id immutable if you spread patch first, id last.
- Duplicate-id rejection: return a boolean or throw — pick one and type it.
- #private fields are real runtime privacy, unlike the private keyword.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


