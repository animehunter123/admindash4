
# 064 — Omit the Secret

## Concept

The Omit utility type removes properties from a type.

## Task

An internal User record includes a password hash that must never reach the profile page. Use Omit to derive a PublicUser type without that property and create a public profile value.

## Starter

```typescript
interface User { id: number; name: string; passwordHash: string; }
// TODO: derive PublicUser with Omit
type PublicUser = User;
let profile: PublicUser = { id: 1, name: 'Ada' };
```

## Hints

- Omit takes the source type and the property name (or union) to drop.
- Omit is Pick's mirror image — choose whichever list is shorter.
- The omitted property must not appear in values of the new type.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


