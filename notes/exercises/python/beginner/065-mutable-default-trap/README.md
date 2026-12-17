
# 065 — The Mutable Default Trap

## Concept

A mutable default argument is created once and shared between calls; use None as the default to avoid it.

## Task

Write add_to_cart(item, cart=None) that returns a fresh list per call when no cart is given, and demonstrate that two separate shoppers do not end up sharing the same bananas.

## Starter

```python
# TODO: define add_to_cart(item, cart=None)
first = add_to_cart('banana')
second = add_to_cart('apple')
print(first, second)
```

## Hints

- Inside the function, replace None with a new list before appending.
- Do not use cart=[] as the default — that list is shared.
- Return the cart so the caller can see the result.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


