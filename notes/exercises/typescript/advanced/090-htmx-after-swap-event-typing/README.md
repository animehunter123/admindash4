
# 090 — Listening for htmx's Own Events

## Concept

htmx fires lifecycle events (htmx:afterSwap, htmx:afterRequest) whose detail payloads can be typed via a CustomEvent map and a typed listener helper.

## Task

Define HtmxEventMap { 'htmx:afterSwap': CustomEvent<{ target: Element; successful: boolean }> }, write onHtmx<K extends keyof HtmxEventMap> wrapping addEventListener, and log the swapped target's id after each swap.

## Starter

```typescript
type HtmxEventMap = {
  'htmx:afterSwap': CustomEvent<{ target: Element; successful: boolean }>;
  // TODO: afterRequest with an xhr-ish detail of your design
};
function onHtmx<K extends keyof HtmxEventMap>(name: K, fn: (e: HtmxEventMap[K]) => void) { /* TODO */ }
```

## Hints

- Inside the helper, one cast bridges the generic name to the concrete listener — keep it inside.
- detail.target is the swapped element per htmx's documented payload.
- This is the same typed-listener pattern as the CustomEvent exercise, generalized.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


