
# 087 — Project: A Small Decorator Toolkit

## Concept

A module of reusable decorators (timed, counted, memoized-by-hand) shares cross-cutting behavior across many functions.

## Task

Build a toolkit module with @counted (tracks call counts in a dict), @timed (prints elapsed time) and @once (runs the function only the first time, caching its result), and demonstrate all three on small example functions, including stacking two of them.

## Starter

```python
import functools, time
call_counts = {}
# TODO: define counted, timed, once
# TODO: demo each, then stack two on one function
print(call_counts)
```

## Hints

- All three need @functools.wraps to stay composable when stacked.
- @once can store its result in a closure variable or an attribute on the wrapper.
- Stacking order changes what gets counted — note which in a comment.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


