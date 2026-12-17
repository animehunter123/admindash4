
# 056 — querySelector, But It Knows

## Concept

Generic DOM wrappers returning element-specific types.

## Task

Write $<E extends Element>(selector: string, root?: ParentNode): E | null wrapping querySelector, then fetch a search input as HTMLInputElement and read .value without a cast at the call site.

## Starter

```typescript
// TODO: function $<E extends Element>(sel: string): E | null
const input = $<HTMLInputElement>('#search');
```

## Hints

- The honest return includes null — querySelector makes no promises.
- The generic parameter is supplied explicitly at the call site here.
- Compare with document.querySelector<HTMLInputElement>, the built-in generic overload.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


