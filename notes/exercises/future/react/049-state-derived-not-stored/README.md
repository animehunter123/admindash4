
# 049 — Derived State: Don't Store What You Can Compute

## Concept

Values computable from existing state/props (filtered lists, totals, counts) should be computed in render, not duplicated into state.

## Task

Rescue a buggy cart component that stores items AND total AND count separately (they keep disagreeing): delete the redundant state, derive total and count during render, and note which bugs become impossible.

## Starter

```jsx
function Cart() {
  const [items, setItems] = useState([]);
  // BUG BAIT: const [total, setTotal] = useState(0); const [count, setCount] = useState(0);
  // TODO: remove redundant state; derive with reduce/length in render
  return <div>{items.length}</div>;
}
```

## Hints

- total = items.reduce((sum, i) => sum + i.price * i.qty, 0) — computed fresh each render.
- Two sources of truth WILL diverge; one source cannot disagree with itself.
- If derivation were expensive, useMemo is the optimization — correctness first.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


