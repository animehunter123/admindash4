
# 028 — One Handler Per Verb

## Concept

Record<K, V> with a literal-union key forcing completeness.

## Task

Define Handlers = Record<'pin' | 'clone' | 'delete', (id: string) => void> for board actions and implement the full object — leave one verb out and watch the compiler file a missing-persons report.

## Starter

```typescript
// TODO: type Verb = 'pin' | 'clone' | 'delete'
// TODO: const handlers: Record<Verb, (id: string) => void> = { ... }
```

## Hints

- Record with a finite union key requires every key present — that is its superpower.
- A string key would let anything in; the union is what enforces the guest list.
- Try Record<Verb, ...> versus a hand-written object type and compare the missing-key error.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


