
# 042 — The Prop Type Detective

## Concept

Conditional types selecting a property type by key with fallback.

## Task

Write PropOr<T, K, Fallback> that yields T[K] when K is a key of T and Fallback otherwise, for a template helper that must survive being asked for columns a table does not have.

## Starter

```typescript
// TODO: PropOr<T, K, F> = K extends keyof T ? T[K] : F
type A = PropOr<{ title: string }, 'title', 'n/a'>;
type B = PropOr<{ title: string }, 'missing', 'n/a'>;
```

## Hints

- The condition is about K this time, not about T's shape.
- Three type parameters is fine — conditional types do not charge by the parameter.
- B should be exactly the fallback literal type.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


