
# 067 — Receipts with Aligned Columns

## Concept

f-string format specs like {value:<12} and {price:>6.2f} align text left/right and fix decimal places.

## Task

Print a neat three-line cafe receipt where item names line up in a left-aligned column and prices line up right-aligned with two decimals, plus a total line.

## Starter

```python
items = [('soup', 5.5), ('tea', 3.0), ('cake', 4.25)]
# TODO: print aligned rows and a total
print('done')
```

## Hints

- Use f'{name:<10}{price:>6.2f}' inside a loop.
- Accumulate the total in a variable as you loop.
- < aligns left, > aligns right, and .2f means two decimals.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


