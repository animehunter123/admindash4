
# 089 — Building hx-* Attributes From Typed Props

## Concept

A typed props object for htmx attributes (hx-get, hx-target, hx-swap, hx-trigger) can be serialized to an attribute string with per-key value types.

## Task

Define HxProps with optional get/post URLs, target selector, swap: SwapMode and trigger literal union, write hxAttrs(props): string emitting only present attributes with escaped quotes, and render a search input's attributes from it.

## Starter

```typescript
type HxProps = {
  get?: string; post?: string; target?: string;
  swap?: SwapMode; trigger?: 'keyup changed delay:300ms' | 'click' | 'load';
};
function hxAttrs(p: HxProps): string { /* TODO */ }
```

## Hints

- Build [name, value] pairs and join — string concatenation invites quoting bugs.
- Escape double quotes in values before wrapping them in quotes.
- The trigger literal union documents real htmx syntax while staying type-safe.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


