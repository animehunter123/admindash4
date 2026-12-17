
# 057 — Pantry Sets: Add, Remove, Discard

## Concept

set.add() inserts, .remove() raises KeyError if missing, and .discard() silently does nothing if missing.

## Task

Maintain a pantry set: add two ingredients, remove one that is definitely there, and discard one that might not be there, printing the pantry after each step without ever crashing.

## Starter

```python
pantry = {'rice', 'beans'}
# TODO: add 'pasta', remove 'beans', discard 'quinoa'
print(pantry)
```

## Hints

- Choose .discard() for the ingredient you are unsure about.
- .remove() is the strict one — use it only when you know the item exists.
- Sets print in no guaranteed order; that is fine.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


