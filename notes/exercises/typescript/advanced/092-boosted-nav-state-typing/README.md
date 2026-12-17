
# 092 — Boosted Navigation Without Losing Your Place

## Concept

hx-boost turns links into AJAX navigation with history pushes; client state (scroll, open folders) must be captured and restored around swaps in a typed shape.

## Task

Define PageState { openFolders: number[]; scrollY: number }, write captureState(): PageState reading the DOM and restoreState(state) applying it, and wire them around a simulated boosted navigation function with typed before/after hooks.

## Starter

```typescript
type PageState = { openFolders: number[]; scrollY: number };
function captureState(): PageState { /* TODO: query open folders, read scrollY */ }
function restoreState(s: PageState): void { /* TODO */ }
```

## Hints

- openFolders comes from elements with a data-open attribute and dataset ids you already know how to parse.
- history.state can carry a PageState — note its structured-clone limits (no functions).
- Keep capture/restore pure with respect to each other: capture reads, restore writes.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


