
# 065 — accumulate Balances, groupby Runs

## Concept

itertools.accumulate yields running reductions; groupby groups consecutive equal keys, so data must be sorted by that key first.

## Task

Use accumulate to turn daily bank changes into running balances, then sort a list of (level, message) log pairs by level and use groupby to print each level with its messages.

## Starter

```python
from itertools import accumulate, groupby
changes = [100, -30, -20, 50]
logs = [('INFO', 'boot'), ('ERROR', 'disk'), ('INFO', 'ready')]
# TODO: running balances; group logs by level
print(changes)
```

## Hints

- accumulate(changes) defaults to running sums.
- Sort logs by the level key before groupby or groups will split.
- Each groupby group is itself an iterator — convert it to a list to print it twice.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


