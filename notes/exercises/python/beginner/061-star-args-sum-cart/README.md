
# 061 — A Cart That Takes Any Number of Prices

## Concept

*args collects any number of positional arguments into a tuple inside the function.

## Task

Write total(*prices) that sums any number of item prices, then call it with zero, one and four prices to prove the till accepts both a window shopper and a splurger.

## Starter

```python
# TODO: define total(*prices)
print(total())
print(total(5))
print(total(1, 2, 3, 4))
```

## Hints

- Define it as def total(*prices): and prices will be a tuple.
- sum() works directly on that tuple.
- An empty call should naturally give 0.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


