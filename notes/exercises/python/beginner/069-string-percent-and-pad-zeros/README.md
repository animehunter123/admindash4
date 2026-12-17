
# 069 — Pad Those Badge Numbers

## Concept

The f-string spec {n:04d} zero-pads an integer and {s:^9} centers a string within a width.

## Task

Print employee badges for ids 7, 42 and 305 as four-digit zero-padded numbers, each next to a name centered in a nine-character field between pipe characters so the padding is visible.

## Starter

```python
staff = [(7, 'Ada'), (42, 'Bo'), (305, 'Cy')]
# TODO: print one badge line per person
print(staff)
```

## Hints

- f'{id:04d}' turns 7 into 0007.
- The ^ spec centers: f'{name:^9}'.
- Surround the centered field with | characters to see the spaces.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


