
# 063 — Counter Arithmetic at the Market

## Concept

Counters support +, - and & operations and .elements() to expand counts back into items.

## Task

Combine two market-stall stock Counters, subtract what was sold, print the remaining stock with zero/negative counts removed, and list every remaining item once per unit via elements().

## Starter

```python
from collections import Counter
stock = Counter(apples=5, pears=3)
delivery = Counter(apples=2, plums=4)
sold = Counter(apples=4, pears=3)
# TODO: combine, subtract, clean up, expand
print(stock)
```

## Hints

- stock + delivery adds counts; subtracting can leave zero or negative counts.
- Counter subtraction via - already drops non-positive counts — verify that.
- list(counter.elements()) repeats each item its count times.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


