
# 018 — The Bouncer Omits the Password

## Concept

The Omit<T, K> utility type for subtracting properties.

## Task

Given a full User record with a passwordHash, define PublicUser = Omit<User, 'passwordHash'> and write toPublicUser(u: User): PublicUser for an account panel that must never leak the hash.

## Starter

```typescript
type User = { id: string; name: string; role: string; passwordHash: string };
// TODO: PublicUser and toPublicUser
```

## Hints

- Omit takes the keys to remove as a union of string literals.
- Build the result explicitly or destructure-and-rest; check what rest's inferred type is.
- Omit is not distributive over unions — note that for later, it matters in bigger codebases.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


