
# 002 — Two Knobs, One Machine

## Concept

Functions with multiple independent type parameters <K, V>.

## Task

Write makeEntry<K, V>(key: K, value: V) for a settings store, then create a string-to-number entry and a number-to-boolean entry and show both keep their exact types without any annotation at the call site.

## Starter

```typescript
// TODO: makeEntry<K, V>(key, value) returning { key, value }
const a = makeEntry('pageSize', 20);
const b = makeEntry(1, true);
```

## Hints

- Declare both parameters in the angle brackets, comma-separated.
- Let inference fill K and V from the arguments; do not default them to string.
- Check the returned object's property types by hovering in your editor.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


