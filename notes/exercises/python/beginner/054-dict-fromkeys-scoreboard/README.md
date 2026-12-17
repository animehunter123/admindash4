
# 054 — fromkeys Scoreboard Reset

## Concept

dict.fromkeys(keys, value) builds a dict with the same starting value for every key.

## Task

Reset a game-night scoreboard so every player starts at 0, then add points to two players and print the board; watch out for what would happen if the starting value were a mutable list instead.

## Starter

```python
players = ['Ada', 'Bo', 'Cy']
scores = {}
# TODO: create the scoreboard, then add 10 to Ada and 5 to Bo
print(scores)
```

## Hints

- dict.fromkeys(players, 0) is a class-level call, not scores.fromkeys(...).
- Integers are immutable, so sharing 0 between keys is safe.
- Add points with scores[name] = scores[name] + points.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


