
# 084 — Testing That the Boundary Catches

## Concept

Boundary tests render a throwing child, assert fallback UI, and silence the expected console.error noise deliberately.

## Task

Write tests for your ErrorBoundary: a throwing child shows the fallback (and not the children), a healthy child renders normally, and after reset with fixed children the content recovers.

## Starter

```jsx
function Bomb({ shouldThrow }) { if (shouldThrow) throw new Error('boom'); return <p>safe</p>; }
test('boundary shows fallback', () => {
  // TODO: spy/silence console.error; render boundary+Bomb; assertions
});
```

## Hints

- React logs caught errors to console.error — spy on it to keep test output clean, and assert it was called.
- Recovery test: rerender with shouldThrow=false after triggering reset.
- The fallback's role/text is what you assert on — implementation details are not.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


