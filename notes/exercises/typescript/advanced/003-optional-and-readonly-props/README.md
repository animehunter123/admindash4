
# TypeScript 003 - Optional & Readonly Properties

> Track: TypeScript · Exercise 3 of 25 · Hints only - no solutions.

## Concept

prop?: T means the property may be absent (reading it gives T | undefined under strict). readonly prevents reassignment after creation - compile-time only. Both model real API data: optional query params, immutable ids.

## Task

Define interface SearchParams { q?: string; page?: number; readonly scope: string }. Write code reading q with a fallback, a function that tries (in a comment) to reassign scope and states the error, and an object literal omitting q.

## Starter snippet

```typescript
interface SearchParams { q?: string; page?: number; readonly scope: string }
// TODO
```

## Hints

- Reading an optional prop gives T | undefined - handle it before use under strict.
- readonly is shallow: contents of a readonly object/array need their own protection.

## Check yourself

Code compiles under --strict; fallback handles missing q.

---
*Try it before peeking at any reference. If stuck, re-read the Concept and use only one hint at a time.*


