
# 048 — Toasts With Undo, Typed

## Concept

Discriminated unions for action payloads with variant-specific fields.

## Task

Model ToastAction as plain (message only), undoable (message plus operation id), and confirm (message plus confirm label), then write showToast(a: ToastAction) that reads operation id only where it exists.

## Starter

```typescript
type ToastAction =
  | { kind: 'plain'; message: string }
  | { kind: 'undoable'; message: string; opId: string }
  | { kind: 'confirm'; message: string; confirmLabel: string };
// TODO: showToast
```

## Hints

- Discriminate on kind before touching opId or confirmLabel.
- An if-chain narrows just as well as a switch here.
- Try reading opId in the plain branch and enjoy the refusal.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


