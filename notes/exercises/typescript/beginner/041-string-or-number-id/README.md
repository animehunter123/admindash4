
# 041 — String or Number ID

## Concept

Using a union type alias for identifiers that arrive in two formats.

## Task

An old database uses numeric ids; the new one uses string ids, and both still arrive. Create an Id type alias for the union, write a function that normalizes any Id to a string, and test both forms.

## Starter

```typescript
// TODO: define the Id alias
function normaliseId(id): string { return ''; }
normaliseId(42);
normaliseId('user-42');
```

## Hints

- The alias is a union of string and number.
- String() or a template string handles both branches uniformly here.
- Annotate the parameter with the alias, not with any.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


