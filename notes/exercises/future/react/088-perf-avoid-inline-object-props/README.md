
# 088 — The Inline Style Object Trap

## Concept

Inline object/array literals create new identities every render, silently defeating memo on every child that receives them.

## Task

Hunt the memo-breakers in a dashboard: children receive style={{...}}, options={[...]} and onSelect={() => ...} inline. Hoist constants, useMemo the computed ones, useCallback the handler — and prove child render counts drop.

## Starter

```jsx
// BEFORE: <Widget style={{ padding: 8 }} options={['a','b']} onSelect={() => pick(id)} />
const OPTIONS = ['a', 'b']; // hoisted constant
// TODO: stable style via useMemo/const; handler via useCallback; verify with logs
```

## Hints

- Constants that never change belong OUTSIDE the component entirely.
- Per-item handlers: pass the id as a prop and one stable handler down.
- Render-count logs before/after are the deliverable evidence.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


