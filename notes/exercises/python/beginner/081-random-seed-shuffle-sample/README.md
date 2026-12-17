
# 081 — Seeded Shuffle and Sample

## Concept

random.seed(n) makes random choices reproducible; shuffle() reorders in place, sample() picks distinct items, choices() allows repeats.

## Task

Seed the random module, shuffle a deck of eight cards, deal a sample of three distinct cards, and use choices() to flip three coins worth of 'H'/'T' picks where repeats are expected.

## Starter

```python
import random
deck = list(range(1, 9))
# TODO: seed, shuffle, sample 3, and choices for coin flips
print(deck)
```

## Hints

- Call random.seed(42) before anything random so results repeat.
- shuffle mutates deck; sample returns a new list and never repeats an item.
- random.choices(['H', 'T'], k=3) is the with-repeats picker.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


