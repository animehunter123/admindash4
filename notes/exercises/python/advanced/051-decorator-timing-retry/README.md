
# 051 — Retry It, Decorator Style

## Concept

A decorator can wrap a call in a retry loop, re-invoking the function when it raises a chosen exception.

## Task

Write a @retry(times=3) decorator factory that retries a flaky function which fails twice before succeeding (use a counter to simulate the flakiness), preserving the original function's name.

## Starter

```python
import functools
attempts = {'n': 0}
# TODO: define retry(times) decorator
# TODO: decorate a flaky() that fails twice, then call it
print(attempts)
```

## Hints

- retry is a factory: it returns the actual decorator, which returns the wrapper.
- Catch Exception inside the wrapper loop and re-raise after the last attempt.
- Use @functools.wraps(func) on the wrapper.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


