
# 074 — else and finally at the Vault

## Concept

The else block of try/except runs only when no exception occurred; finally runs either way.

## Task

Write a vault-opening simulation: parse a numeric code from input text, print 'opened' from the else block on success, an error message on ValueError, and 'alarm reset' from finally in all cases; test it with a good and a bad code.

## Starter

```python
def try_code(text):
    pass  # TODO: try int(text), with except, else and finally
try_code('1234')
try_code('banana')
```

## Hints

- Structure it as try / except ValueError / else / finally.
- finally is where 'alarm reset' belongs so it always prints.
- Call the function twice rather than using real input().

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


