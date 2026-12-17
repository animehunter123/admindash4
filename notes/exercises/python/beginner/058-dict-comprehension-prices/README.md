
# 058 — Dict Comprehension Price Tags

## Concept

A dict comprehension {k: v for k, v in items.items() if cond} builds a transformed dict in one expression.

## Task

From a dict of item to price, build a new dict of only the items under 10 with a 10 percent discount applied, leaving the original price list untouched.

## Starter

```python
prices = {'pen': 2, 'desk': 80, 'mug': 8}
# TODO: build discounted dict for items under 10
print(prices)
```

## Hints

- Iterate prices.items() so you have both key and value.
- Put the under-10 test after 'if' at the end of the comprehension.
- Round the discounted price with round(value * 0.9, 2).

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


