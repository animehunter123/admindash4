
# 036 — Writing Your Own Readonly

## Concept

Implementing Readonly from scratch as a homomorphic mapped type.

## Task

Define MyReadonly<T> = { readonly [K in keyof T]: T[K] }, apply it to a session object, and prove equivalence with the built-in by assigning each to the other — rolling your own to see how the factory does it.

## Starter

```typescript
type Session = { user: string; role: string };
// TODO: MyReadonly<T>; const a: MyReadonly<Session>; const b: Readonly<Session> = a;
```

## Hints

- Homomorphic means mapping over keyof T directly, which preserves modifiers by default.
- Adding readonly explicitly is what makes your version freeze things.
- If mutual assignment compiles both ways, the types are structurally identical.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


