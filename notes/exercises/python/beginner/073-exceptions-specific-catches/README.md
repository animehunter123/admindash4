
# 073 — Catch the Right Gremlin

## Concept

Separate except blocks for different exception types let a program respond differently to each failure.

## Task

Run three risky operations — dividing by zero, converting 'banana' to int, and indexing past the end of a list — catching each with its own except block that prints a specific, friendly message.

## Starter

```python
snacks = ['nuts']
# TODO: three try/except blocks, one per gremlin
print('survived')
```

## Hints

- The three types are ZeroDivisionError, ValueError and IndexError.
- Put only the risky line inside each try.
- A generic except Exception would work but defeats the exercise — be specific.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


