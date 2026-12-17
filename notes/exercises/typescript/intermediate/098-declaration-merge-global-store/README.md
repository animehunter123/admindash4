
# 098 — Declaring a Global Store Into Existence

## Concept

Declaration merging across .d.ts files for a global app namespace.

## Task

Split a global Ad4 namespace across two .d.ts files — one declaring Ad4.undo, another Ad4.search — relying on declaration merging so app code sees one unified Ad4, the way big codebases grow globals one honest slice at a time.

## Starter

```typescript
// a.d.ts: declare global { namespace Ad4 { interface UndoApi { undo(): void } const undo: UndoApi } }
// b.d.ts: TODO add search to the same namespace
// app.ts: Ad4.undo.undo();
```

## Hints

- Namespaces with the same name in the same global scope merge automatically.
- Each file must remain a module or a proper ambient context — consistency matters.
- If merging fails, check for a stray export turning one file into a module with its own scope.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


