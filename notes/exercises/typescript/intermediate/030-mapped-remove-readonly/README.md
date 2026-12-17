
# 030 — Thawing the Frozen Config

## Concept

The -readonly modifier in mapped types removing readonly.

## Task

Write Mutable<T> = { -readonly [K in keyof T]: T[K] } and use it to turn a frozen server config into an editable copy type for the Manage form, because even ice melts in an edit modal.

## Starter

```typescript
type Frozen = { readonly host: string; readonly port: number };
// TODO: Mutable<T> with -readonly
```

## Hints

- The minus goes before readonly, inside the brackets.
- This is exactly how the built-in utilities are implemented under the hood.
- Without the minus, a homomorphic mapped type preserves readonly.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


