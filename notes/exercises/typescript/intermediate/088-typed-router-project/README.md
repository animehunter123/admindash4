
# 088 — Mini-Project: Routes Without Typos

## Concept

Mini-project using const assertions, template literal types, and narrowing.

## Task

From a routes table checked with satisfies, build navigate(path) that only accepts the table's literal paths, plus parseRoute(path: string) narrowing an arbitrary string to a known route or null — the front door only opens for addresses on the list.

## Starter

```typescript
const routes = { home: '/', board: '/panels/board', kanban: '/kanban' } satisfies Record<string, string>;
type Path = typeof routes[keyof typeof routes];
// TODO: navigate(p: Path), parseRoute(s: string): Path | null
```

## Hints

- Path is a union of the table's literal values thanks to inference surviving satisfies.
- parseRoute compares against Object.values with a guard predicate.
- navigate taking a plain string would defeat the exercise — check its signature twice.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


