
# 053 — yield from and the Snack Pipeline

## Concept

yield from delegates to another generator, flattening nested iteration into one stream.

## Task

Write generators for starters, mains and desserts (two dishes each), then a menu() generator that uses yield from to stream all six dishes as one sequence, and print them numbered.

## Starter

```python
def starters():
    yield 'soup'
    yield 'salad'
# TODO: mains(), desserts(), and menu() using yield from
print(list(starters()))
```

## Hints

- Inside menu(), write yield from starters() instead of a loop over it.
- menu() is lazy — nothing cooks until you iterate it.
- enumerate(menu(), 1) gives the numbering.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


