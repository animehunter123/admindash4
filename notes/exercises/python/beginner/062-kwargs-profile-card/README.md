
# 062 — Profile Cards with **kwargs

## Concept

**kwargs collects any keyword arguments into a dict inside the function.

## Task

Write make_profile(name, **details) that prints a profile card with the name first and then each extra detail as 'key: value', and call it with different extras for two people.

## Starter

```python
# TODO: define make_profile(name, **details)
make_profile('Ada', city='Lisbon', hobby='chess')
make_profile('Bo', job='baker')
```

## Hints

- Loop over details.items() to print each extra.
- The caller chooses the keyword names; your function does not list them.
- Keep name as a normal parameter before **kwargs.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


