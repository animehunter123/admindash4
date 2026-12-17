
# 091 — Mini-Project: localStorage, But Typed

## Concept

Mini-project: generic storage wrapper with a schema map and JSON guards.

## Task

Build TypedStorage<Schema> where get<K extends keyof Schema>(key): Schema[K] | null parses JSON and set stringifies, with a schema for theme (string) and pageSize (number) — the stringly swamp of localStorage behind one typed bridge.

## Starter

```typescript
type Schema = { theme: string; pageSize: number };
// TODO: class TypedStorage<S> { get<K extends keyof S>(k: K): S[K] | null; set<K>(k: K, v: S[K]): void }
```

## Hints

- JSON.parse returns any — the cast to S[K] happens once, inside get.
- Corrupt JSON should yield null, not a crash: try/catch at the boundary.
- Keys not in the schema are compile errors, which is the entire product.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


