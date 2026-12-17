
# 070 — Timeouts and a Semaphore Door

## Concept

asyncio.wait_for raises TimeoutError after a limit; asyncio.Semaphore caps how many coroutines run a section at once.

## Task

Guard a slow coroutine with wait_for so it times out gracefully, then run six quick jobs through a Semaphore(2) while tracking and printing the maximum number ever inside the guarded section at once.

## Starter

```python
import asyncio
active = {'now': 0, 'max': 0}
# TODO: slow() with wait_for timeout; jobs under Semaphore(2)
print(active)
```

## Hints

- async with semaphore: marks the guarded section.
- Increment active['now'] on entry, update max, decrement in a finally.
- Catch asyncio.TimeoutError (TimeoutError in 3.11+) around wait_for.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


