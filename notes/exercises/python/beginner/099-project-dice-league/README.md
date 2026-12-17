
# 099 — Mini Project: Dice League

## Concept

Combining random rolls, dicts of players, sorting and functions simulates a tiny tournament.

## Task

Simulate a dice league: four players each roll three dice per round for three rounds, accumulate totals in a dict, and print a final leaderboard sorted by total with the champion announced.

## Starter

```python
import random
players = ['Ada', 'Bo', 'Cy', 'Dee']
totals = {}
# TODO: play 3 rounds, accumulate, print sorted leaderboard
print(players)
```

## Hints

- Initialize totals with dict.fromkeys(players, 0).
- A player's round score is sum of three random.randint(1, 6) rolls.
- Sort totals.items() by the total descending for the leaderboard.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


