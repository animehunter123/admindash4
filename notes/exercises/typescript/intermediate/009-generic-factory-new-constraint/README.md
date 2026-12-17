
# 009 — The Factory Needs a Key

## Concept

Constraining a type parameter to constructable types with new () => T.

## Task

Write createInstance<T>(ctor: new () => T): T and use it to manufacture a SearchBox class and a Toast class, so the factory returns the exact class type instead of a vague Object in a trench coat.

## Starter

```typescript
class SearchBox { query = ''; }
class Toast { message = ''; }
// TODO: createInstance(ctor)
```

## Hints

- A constructor signature looks like a function type whose name is new.
- The parameter type is the constructor, not an instance: typeof SearchBox.
- No arguments version first: new () => T keeps it simple.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


