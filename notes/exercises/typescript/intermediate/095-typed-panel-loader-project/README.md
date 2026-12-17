
# 095 — Mini-Project: Panel Loader With Abort

## Concept

Mini-project combining fetchJson, AbortSignal, and async state unions.

## Task

Build loadPanel<T>(url, signal): Promise<PanelState<T>> where PanelState is a success/error union (aborts become an 'aborted' variant, not an exception), so htmx-swapped panels can report their fate without try/catch confetti.

## Starter

```typescript
type PanelState<T> = { status: 'success'; data: T } | { status: 'error'; message: string } | { status: 'aborted' };
// TODO: async loadPanel<T>(url: string, signal: AbortSignal): Promise<PanelState<T>>
```

## Hints

- Catch inside the loader and translate: AbortError name check becomes the aborted variant.
- Reuse fetchJson<T> and HttpError from earlier exercises — composition is the curriculum now.
- The return type is a Promise of a union, never a bare T: honesty about failure, typed.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


