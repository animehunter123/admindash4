
# 088 — Every Swap Mode, Handled

## Concept

htmx swap styles form a closed string union; a Record<SwapMode, handler> map forces a handler per mode at compile time.

## Task

Define SwapMode as the union of htmx swap styles ('innerHTML', 'outerHTML', 'beforebegin', 'afterbegin', 'beforeend', 'afterend', 'delete', 'none'), write applySwap(target, html, mode) dispatching through a complete Record map of small DOM functions, and prove adding a bogus mode errors.

## Starter

```typescript
type SwapMode = 'innerHTML' | 'outerHTML' | 'beforebegin' | 'afterbegin' | 'beforeend' | 'afterend' | 'delete' | 'none';
const swappers: Record<SwapMode, (t: Element, html: string) => void> = { /* TODO: all eight */ };
```

## Hints

- insertAdjacentHTML covers the begin/end positions natively.
- 'delete' ignores html and removes the target; 'none' does nothing — both still need entries.
- Record completeness is the compiler doing your checklist for you.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


