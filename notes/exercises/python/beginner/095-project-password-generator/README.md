
# 095 — Mini Project: Password Generator

## Concept

Combining string constants, random.choice and a loop (or comprehension) builds a random password generator.

## Task

Write make_password(length) that builds a password from lowercase, uppercase, digits and punctuation, print three passwords of length 12 and check each one really is 12 characters long.

## Starter

```python
import random, string
POOL = string.ascii_letters + string.digits + string.punctuation
# TODO: define make_password(length) and print three
print(len(POOL))
```

## Hints

- random.choice(POOL) picks one character per iteration.
- Collect characters in a list and ''.join() them at the end.
- string module constants save you typing the alphabets.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


