
# 053 — Pop Goes the Vending Machine

## Concept

dict.pop(key, default) removes a key and returns its value, optionally with a safe fallback.

## Task

Simulate a vending machine stored as a dict of slot to snack: dispense two requested slots, report the snack or 'empty slot' for each, and show what remains in stock.

## Starter

```python
machine = {'A1': 'crisps', 'B2': 'nuts'}
requests = ['A1', 'Z9']
# TODO: dispense each request safely
print(machine)
```

## Hints

- Give .pop() a second argument so a missing slot does not raise KeyError.
- The returned value is the snack; the dict loses that key.
- Loop over requests instead of writing each dispense out by hand.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


