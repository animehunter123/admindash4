
# 001 — The Badge That Only Takes Names

## Concept

Generic constraints with <T extends { name: string }>.

## Task

Build identityBadge<T>(item: T) for admindash4 tree nodes: it returns the item unchanged but proves at compile time that anything without a string name is rejected by the bouncer.

## Starter

```typescript
type TreeNode = { id: string; name: string; url?: string };
// TODO: write identityBadge with a constraint
const node = { id: 'n1', name: 'Docs', url: '/docs' };
```

## Hints

- Put the constraint after T with extends, not in the parameter list.
- Return type is T itself, so extra fields like url survive the call.
- Try passing { id: 'x' } and read the error — it should name the missing property.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


