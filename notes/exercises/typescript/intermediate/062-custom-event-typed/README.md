
# 062 — Custom Events With Payloads

## Concept

CustomEvent<T> and augmenting the event map for typed dispatch.

## Task

Create and dispatch new CustomEvent<{ nodeId: string }>('ad4:undo', { detail }) from a toast button, and write a listener whose event.detail.nodeId is typed — shouting across the DOM, but with enunciation.

## Starter

```typescript
// TODO: dispatch CustomEvent<{ nodeId: string }>('ad4:undo', { detail: { nodeId: 'n1' } })
// TODO: addEventListener('ad4:undo', ...) — what type is e here, honestly?
```

## Hints

- CustomEvent<T> types detail as T.
- A plain addEventListener with a string name gives you Event — the detail typing needs a cast or a map augmentation.
- bubbles: true if ancestors should hear it; composed matters across shadow DOM.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


