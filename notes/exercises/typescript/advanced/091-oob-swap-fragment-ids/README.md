
# 091 — Out-of-Band Swaps, In-Band Types

## Concept

Out-of-band fragments carry hx-swap-oob and an id matching a page element; typing fragment builders by target id keeps OOB updates consistent.

## Task

Define OobTarget = 'node-count' | 'toast-area' | 'board-title', write oobFragment(target, html) emitting a div with that id and hx-swap-oob='true', and a handler-shaped function returning a main fragment plus two OOB fragments as one string.

## Starter

```typescript
type OobTarget = 'node-count' | 'toast-area' | 'board-title';
function oobFragment(target: OobTarget, inner: string): string { /* TODO */ }
```

## Hints

- The fragment's id must equal the on-page element's id — the type makes typos compile errors.
- Template literals build the wrapper; escape nothing here that the caller owns.
- Returning one concatenated string mirrors how a server handler responds.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


