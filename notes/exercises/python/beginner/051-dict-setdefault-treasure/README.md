
# 051 — The setdefault Treasure Chest

## Concept

dict.setdefault(key, default) returns the existing value or inserts and returns the default.

## Task

Group a list of (team, player) pairs into a dict of team to player lists for a very serious pirate league, creating each team's list only when it is first needed.

## Starter

```python
pairs = [('Red', 'Ada'), ('Blue', 'Bo'), ('Red', 'Cy')]
teams = {}
# TODO: group players by team
print(teams)
```

## Hints

- Call teams.setdefault(team, []) to get a list you can append to.
- One line inside the loop can both create and fetch the list.
- Compare this with the counting pattern using .get(key, 0).

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


