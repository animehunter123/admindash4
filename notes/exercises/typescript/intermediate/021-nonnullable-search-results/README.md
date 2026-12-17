
# 021 — No Ghosts in the Results

## Concept

The NonNullable<T> utility type stripping null and undefined.

## Task

A search lookup returns (Node | null | undefined)[]; define FoundNode = NonNullable<LookupResult> and write a collector whose array type proves every ghost entry has been exorcised.

## Starter

```typescript
type LookupResult = { id: string } | null | undefined;
// TODO: FoundNode and collect(results: LookupResult[]): FoundNode[]
```

## Hints

- NonNullable removes both null and undefined in one move.
- Runtime still needs a check — the type describes the after, not the how.
- Compare with Exclude<LookupResult, null> and spot what is left behind.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


