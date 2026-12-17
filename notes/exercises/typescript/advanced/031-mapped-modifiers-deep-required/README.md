
# 031 — Peeling Off the Question Marks, Deeply

## Concept

Mapped-type modifiers (-? and -readonly) remove optionality, and recursing into nested objects makes the transformation deep.

## Task

Write DeepRequired<T> that removes optional and readonly at every nesting level (objects only, arrays kept as arrays), and apply it to a nested Prefs type with an optional nested theme object.

## Starter

```typescript
type DeepRequired<T> = { [K in keyof T]-?: DeepRequired<T[K]> };
// TODO: stop the recursion correctly for arrays and primitives — refine the above
```

## Hints

- The naive version mangles arrays and functions; guard with conditional checks.
- -? also removes undefined from the value union — that is the point.
- Test with a value that omits a nested field under // @ts-expect-error.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


