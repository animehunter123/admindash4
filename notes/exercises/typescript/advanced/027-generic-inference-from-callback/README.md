
# 027 — Inference Follows the Callback

## Concept

TypeScript infers a generic from a callback's return type, so mapWith<T, U>(items, fn) needs no explicit type arguments at call sites.

## Task

Implement mapWith and filterWith where U is inferred purely from the callback, call both on a Node[] producing string[] and Node[] respectively, and annotate zero explicit generics at the call sites.

## Starter

```typescript
function mapWith<T, U>(items: readonly T[], fn: (item: T, i: number) => U): U[] { /* TODO */ }
// TODO: two call sites, no <...> written by hand
```

## Hints

- If callers must write the generics, the signature order or fn shape is wrong.
- readonly T[] accepts both mutable and readonly arrays as input.
- Hover the results in your editor: the inferred types are the deliverable.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


