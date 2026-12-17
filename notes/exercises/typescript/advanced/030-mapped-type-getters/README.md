
# 030 — Getters for Everything

## Concept

A mapped type { [K in keyof T as `get${Capitalize<K & string>}`]: () => T[K] } renames keys and reshapes values in one pass.

## Task

Define Getters<T> producing a getX(): T[K] method per property, implement makeGetters<T extends object>(obj: T): Getters<T> at runtime with a loop and a careful cast at the boundary, and use it on a Node.

## Starter

```typescript
type Getters<T> = { [K in keyof T as `get${Capitalize<K & string>}`]: () => T[K] };
function makeGetters<T extends object>(obj: T): Getters<T> { /* TODO */ }
```

## Hints

- Key remapping uses the `as` clause inside the mapped type.
- Capitalize is a built-in intrinsic string manipulation type.
- The runtime loop builds plain functions; one internal as-unknown cast is acceptable if commented.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


