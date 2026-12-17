
# 049 — Every Page, Named and Numbered

## Concept

Discriminated unions for routes with per-route parameters.

## Task

Model Route as home (no params), board (page number), and node (node id), then write routeToUrl(r: Route): string building '/', '/board?page=2', and '/nodes/abc' — invalid route shapes should be unrepresentable.

## Starter

```typescript
type Route =
  | { page: 'home' } | { page: 'board'; pageNum: number } | { page: 'node'; id: string };
// TODO: routeToUrl(r: Route): string
```

## Hints

- The discriminant is page; params ride along per variant.
- Template literals build the URLs cleanly per branch.
- A Route with pageNum on home cannot be constructed — point at where the type forbids it.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


