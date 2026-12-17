
# 052 — Stacked Decorators, Loud and Proud

## Concept

Stacked decorators apply bottom-up: the decorator closest to the function wraps it first.

## Task

Write @shout (uppercases a returned string) and @bracket (wraps a result in [ ]) decorators, stack them both ways on two greeting functions, and print the four combinations to prove order matters.

## Starter

```python
import functools
# TODO: define shout and bracket decorators
def greet():
    return 'hello'
print(greet())
```

## Hints

- Each wrapper should call the wrapped function, transform its string result, and return it.
- The bottom decorator in the stack runs its transformation first.
- Keep greet itself unchanged; make two differently stacked copies.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


