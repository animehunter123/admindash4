
# 058 — renderHook: Testing useDebounce

## Concept

renderHook from Testing Library runs a hook in a test component; act() advances timers/state updates safely.

## Task

Test your useDebouncedValue hook with fake timers: initial value returns immediately, a new value does NOT appear until the delay elapses, and rapid changes collapse to the last value only.

## Starter

```jsx
import { renderHook, act } from '@testing-library/react';
test('debounces', () => {
  vi.useFakeTimers();
  const { result, rerender } = renderHook(({ v }) => useDebouncedValue(v, 300), { initialProps: { v: 'a' } });
  // TODO: rerender({v:'ab'}), act(() => vi.advanceTimersByTime(300)), assert
});
```

## Hints

- rerender with new props simulates the parent re-rendering.
- Wrap timer advances in act so state flushes before assertions.
- result.current is the hook's latest return value.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


