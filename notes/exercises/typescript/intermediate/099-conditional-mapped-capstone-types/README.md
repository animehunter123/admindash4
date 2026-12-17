
# 099 — Capstone Types: Async Props Only

## Concept

Combining conditional and mapped types to filter keys by value type.

## Task

Write AsyncKeys<T> extracting keys whose values are functions returning promises, and AsyncProps<T> picking just those props — then apply both to a panel API mixing sync getters and async loaders, separating the sprinters from the marathon runners.

## Starter

```typescript
type PanelApi = { title: string; refresh(): Promise<void>; count(): number; reload(): Promise<string[]> };
// TODO: AsyncKeys<T> = { [K in keyof T]: T[K] extends (...a: any[]) => Promise<unknown> ? K : never }[keyof T]
```

## Hints

- Map each key to itself or never, then index by keyof T to collect the survivors.
- Pick<T, AsyncKeys<T>> composes the second type from the first.
- count(): number must be excluded — its return is not a Promise.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


