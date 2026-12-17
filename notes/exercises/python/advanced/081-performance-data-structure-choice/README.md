
# 081 — Pick the Right Structure, Prove It

## Concept

Membership tests are O(1) average in sets/dicts but O(n) in lists; measuring both makes the asymptotic difference visible.

## Task

Benchmark membership testing for 10,000 lookups in a 50,000-item list versus the same data as a set, print both timings and their ratio, and write one sentence in a comment explaining when the list would still be the right choice.

## Starter

```python
import timeit, random
data = list(range(50000))
lookups = [random.randrange(50000) for _ in range(10000)]
# TODO: time 'x in data' loop vs 'x in set(data)' loop
print('benchmark ready')
```

## Hints

- Build the set once, outside the timed code, or you measure conversion too.
- timeit with a lambda wrapping a small loop keeps the snippet honest.
- Order preservation and duplicates are the list's counter-arguments.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


