
# 089 — Mini-Project: One Modal at a Time

## Concept

Mini-project: discriminated union state machine for modal management.

## Task

Build ModalManager whose state is closed | editing(nodeId) | confirming(message, onYesLabel), with open/close methods and a current() accessor — because two modals stacked is a cry for help, and the type should say so.

## Starter

```typescript
type ModalState =
  | { kind: 'closed' }
  | { kind: 'editing'; nodeId: string }
  | { kind: 'confirming'; message: string };
// TODO: class ModalManager { openEdit(id), openConfirm(msg), close(), current() }
```

## Hints

- A single private state field of the union type enforces one-at-a-time structurally.
- current() returns the union; callers must narrow — that friction is intentional.
- Add an exhaustive describe(state) using your never tripwire.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


