
# 019 — Excluding the Nuclear Button

## Concept

The Exclude<T, U> utility type removing union members.

## Task

From type Action = 'view' | 'edit' | 'delete' | 'reset-all', define SafeAction = Exclude<Action, 'reset-all'> and write a dispatcher that can only ever receive safe actions from anonymous visitors.

## Starter

```typescript
type Action = 'view' | 'edit' | 'delete' | 'reset-all';
// TODO: SafeAction and dispatchSafe(a: SafeAction)
```

## Hints

- Exclude works on union members, not object properties — that is Omit's job.
- You can exclude several members with a union as the second argument.
- Assigning 'reset-all' to a SafeAction variable should fail loudly.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


