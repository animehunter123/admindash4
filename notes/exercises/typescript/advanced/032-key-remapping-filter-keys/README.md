
# 032 — Keeping Only the String Keys' Values

## Concept

Remapping a key to never in the `as` clause filters properties out of a mapped type by their value type.

## Task

Define StringProps<T> keeping only properties whose values are string, and KeysOfType<T, V> returning the union of matching key names; apply both to a Node type that mixes strings, numbers and booleans.

## Starter

```typescript
type KeysOfType<T, V> = { [K in keyof T]: T[K] extends V ? K : never }[keyof T];
type StringProps<T> = /* TODO: Pick with KeysOfType, or one mapped type */
```

## Hints

- Indexing the mapped result by keyof T unions the per-key outcomes.
- never entries vanish from the union — that is the filtering mechanism.
- Compare your one-pass mapped version with the Pick composition in a comment.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


