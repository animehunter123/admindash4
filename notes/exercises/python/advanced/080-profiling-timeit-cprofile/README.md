
# 080 — Profile It Before You Optimize It

## Concept

timeit measures a snippet's speed reliably; cProfile reports how many times each function ran and how long it took.

## Task

Take two ways of building a word-frequency count (a manual loop and a Counter) over a repeated paragraph, time both with timeit, then run the slower-looking one under cProfile and identify its hottest function from the output.

## Starter

```python
import timeit
from collections import Counter
text = 'the quick brown fox jumps ' * 200
# TODO: timeit both counting approaches; cProfile one
print(len(text.split()))
```

## Hints

- timeit.timeit(callable, number=100) avoids string-code quoting pain.
- Use cProfile.run('count_manual(text)') or a Profile object for a report.
- Read the ncalls and cumtime columns before declaring a winner.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


