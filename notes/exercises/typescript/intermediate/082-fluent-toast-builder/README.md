
# 082 — Toast, Assembled to Order

## Concept

Fluent builder with optional steps and a terminal build returning a discriminated type.

## Task

Build ToastBuilder with message(), undoable(opId), and confirm(label) steps where build() returns the matching ToastAction variant from the earlier exercise — order in the kitchen determines what leaves the kitchen.

## Starter

```typescript
type ToastAction =
  | { kind: 'plain'; message: string }
  | { kind: 'undoable'; message: string; opId: string };
// TODO: class ToastBuilder chaining to build(): ToastAction
```

## Hints

- Track internally which optional steps were called; build picks the variant.
- Keep the fluent methods returning this for the simple version.
- Stretch goal: type the steps so undoable and confirm cannot both be set.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


