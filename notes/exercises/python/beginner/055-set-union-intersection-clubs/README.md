
# 055 — Clubs, Unions and Overlaps

## Concept

Set union (|) combines members and intersection (&) keeps only members present in both sets.

## Task

Given the chess club and robotics club rosters, print everyone in either club, everyone in both clubs, and how many students do at least one club.

## Starter

```python
chess = {'Ada', 'Bo', 'Cy'}
robotics = {'Bo', 'Cy', 'Dee'}
# TODO: print the union and the intersection
print(len(chess))
```

## Hints

- Use chess | robotics for union and chess & robotics for intersection.
- The methods .union() and .intersection() do the same jobs.
- Sets have no duplicates, so len() of the union is the headcount.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


