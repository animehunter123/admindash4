
# 029 — Every Feature Gets a Flag

## Concept

Mapped types: { [K in keyof T]: boolean }.

## Task

Write Flags<T> = { [K in keyof T]: boolean } and derive FeatureFlags from the site's feature object, so every feature automatically gains a boolean toggle type when someone adds a new feature key.

## Starter

```typescript
type Features = { kanban: object; widgets: object; board: object };
// TODO: Flags<T> mapped type and FeatureFlags
```

## Hints

- The syntax loops over keys: [K in keyof T].
- The value type ignores T[K] entirely here — that is allowed and useful.
- Add a new key to Features and confirm FeatureFlags grows without edits.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


