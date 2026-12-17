
# 056 — A Timer as a Context Manager Class

## Concept

A class-based context manager implements __enter__ and __exit__, running setup and teardown around a with block.

## Task

Write a Timer class usable as 'with Timer() as t:' that records elapsed seconds on exit, then time a deliberately slow loop and print the elapsed time from the instance afterwards.

## Starter

```python
import time
class Timer:  # TODO: add elapsed attr, __enter__ and __exit__
    pass
with Timer() as t:
    sum(range(100000))
print(t.elapsed)
```

## Hints

- Store time.perf_counter() in __enter__ and return self.
- Compute elapsed in __exit__; its three exception arguments can be ignored here.
- __exit__ returning None (falsy) means exceptions are not suppressed.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


