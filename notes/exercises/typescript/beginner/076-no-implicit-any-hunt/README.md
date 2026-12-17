
# 076 — noImplicitAny Hunt

## Concept

The noImplicitAny flag reports parameters and variables with no inferrable type.

## Task

Three functions in a utility file rely on implicit any. Annotate every parameter and return type so the file would compile with noImplicitAny enabled, without changing any behavior.

## Starter

```typescript
function double(n) { return n * 2; }
function label(name, excited) { return excited ? name + '!' : name; }
function first(list) { return list[0]; }
// TODO: annotate all three fully
```

## Hints

- Work parameter by parameter: what does each function actually receive?
- first is a natural candidate for a generic — or a typed array parameter.
- Return types can be inferred, but writing them documents intent.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


