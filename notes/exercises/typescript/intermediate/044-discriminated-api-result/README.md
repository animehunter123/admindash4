
# 044 — Loading, Loaded, or Loudly Broken

## Concept

Discriminated unions modeling async UI states.

## Task

Model PanelState as idle/loading/success/error variants and write renderPanel(state) that returns a message per state, accessing data only in success and message only in error — the state machine the board page deserves.

## Starter

```typescript
type PanelState =
  | { status: 'idle' } | { status: 'loading' }
  | { status: 'success'; data: string[] } | { status: 'error'; message: string };
// TODO: renderPanel(state: PanelState): string
```

## Hints

- status is the discriminant; each variant carries only its own payload.
- Accessing state.data outside the success branch should be an error — verify it is.
- A switch on state.status narrows each case block.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


