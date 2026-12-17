
# 075 — Raise Your Own Age Gate

## Concept

raise ValueError('message') creates and throws an exception deliberately when input is invalid.

## Task

Write check_age(age) that raises ValueError with a clear message for negative ages or ages over 150, returns 'ok' otherwise, and demonstrate catching your own raised error.

## Starter

```python
# TODO: define check_age(age)
for age in (25, -3, 999):
    pass  # TODO: call check_age and catch ValueError
print('checked')
```

## Hints

- raise ValueError('...') goes inside an if guard.
- Your caller can catch it with the same except ValueError as built-in errors.
- Check both invalid ranges before returning 'ok'.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


