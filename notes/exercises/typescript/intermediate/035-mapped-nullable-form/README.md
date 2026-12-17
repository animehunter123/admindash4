
# 035 — Everything Can Be Empty (Briefly)

## Concept

Mapped types transforming value types: { [K in keyof T]: T[K] | null }.

## Task

Write Nullable<T> and apply it to a link form's initial state, where every field starts null while the user stares at the blank modal deciding what to type.

## Starter

```typescript
type LinkForm = { title: string; url: string; tags: string[] };
// TODO: Nullable<T> and const blank: Nullable<LinkForm>
```

## Hints

- The transformation lives on the value side of the colon: T[K] | null.
- tags becomes string[] | null, not (string | null)[] — notice the difference.
- Initialize every field to null and let the type confirm you missed none.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


