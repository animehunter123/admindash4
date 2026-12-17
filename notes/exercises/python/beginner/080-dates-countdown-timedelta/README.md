
# 080 — Countdown with timedelta

## Concept

Subtracting two dates gives a timedelta whose .days counts whole days; adding a timedelta shifts a date.

## Task

Given a launch date 30 days after today, print the launch date, the exact number of days until launch, and the date one week before launch as the freeze deadline.

## Starter

```python
from datetime import date, timedelta
today = date.today()
# TODO: compute launch, countdown and freeze dates
print(today)
```

## Hints

- launch = today + timedelta(days=30).
- (launch - today).days is the countdown.
- Subtract timedelta(weeks=1) from launch for the freeze date.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


