
# 064 — product, permutations, combinations

## Concept

itertools.product builds Cartesian products, permutations orderings, and combinations unordered selections.

## Task

For a tiny tournament: use product to list every home/away fixture pairing of three teams (excluding self-play), combinations for the two-player doubles pairings, and permutations to count trophy-stand orderings.

## Starter

```python
from itertools import product, combinations, permutations
teams = ['A', 'B', 'C']
# TODO: fixtures, pairings, ordering count
print(teams)
```

## Hints

- Filter product pairs where home == away.
- combinations(teams, 2) needs no filtering — order does not repeat.
- len(list(permutations(teams))) counts the orderings; for 3 teams expect 6.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


