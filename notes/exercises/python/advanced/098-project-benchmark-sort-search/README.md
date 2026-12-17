
# 098 — Project: Benchmark Report — Sort and Search

## Concept

Combining timeit, statistics and a formatted report turns hunches about algorithms into measured comparisons.

## Task

Benchmark linear search versus binary search (bisect) on sorted lists of three sizes, take the median of several repeats for each, and print a small table of size versus both timings with a one-line conclusion under it.

## Starter

```python
import bisect, statistics, timeit
def bench(fn, repeats=5):
    times = timeit.repeat(fn, number=200, repeat=repeats)
    return statistics.median(times)
# TODO: build sorted lists, bench both searches, print table
print('bench ready')
```

## Hints

- Search for an element near the end so linear search does its worst typical work.
- bisect needs the list sorted — that set-up cost stays outside the timing.
- Format the table with the f-string alignment specs you already know.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


