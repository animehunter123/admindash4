
# 066 — Keyword-Only Please

## Concept

Parameters after a bare * in a definition must be passed by keyword, making call sites self-documenting.

## Task

Write book(seat, *, window=False, meal='none') for a train booking, call it correctly for two passengers, and note in a comment what happens if you try to pass window positionally.

## Starter

```python
# TODO: define book(seat, *, window=False, meal='none')
book('4A', window=True, meal='veggie')
book('9C')
```

## Hints

- The bare * in the parameter list is not *args; it takes no values itself.
- Callers must write window=True explicitly.
- Return or print a readable booking summary string.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


