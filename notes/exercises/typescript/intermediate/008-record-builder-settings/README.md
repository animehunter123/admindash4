
# 008 — Building Records Key by Key

## Concept

Constructing a Record<K, V> incrementally with a generic builder function.

## Task

Write buildRecord<K extends string, V>(entries: [K, V][]): Record<K, V> and use it to assemble a map of section ids to visibility booleans for the Manage page.

## Starter

```typescript
const pairs = [['board', true], ['links', false]] as const;
// TODO: buildRecord(entries) -> Record<K, V>
```

## Hints

- Start from an empty object and cast it once, carefully, at the start.
- Object.fromEntries exists, but check what its return type loses.
- The tuple type [K, V][] is what keeps keys and values linked.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


