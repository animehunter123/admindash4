
# 063 — Unpacking a Row into a Function

## Concept

Calling f(*list) unpacks a sequence into positional arguments and f(**dict) unpacks a dict into keyword arguments.

## Task

Given a list [3, 4] and a dict of greeting options, call a rectangle-area function with the unpacked list and a greet function with the unpacked dict, instead of indexing or naming everything by hand.

## Starter

```python
def area(width, height):
    return width * height
row = [3, 4]
options = {'name': 'Ada', 'punct': '!'}
# TODO: call area with *row and define/call greet with **options
```

## Hints

- area(*row) passes 3 and 4 as separate arguments.
- Define greet(name, punct='.') so the dict keys match its parameters.
- The * belongs at the call site here, not only in definitions.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


