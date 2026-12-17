
# 079 — re.sub with a Function, Verbose Flags

## Concept

re.sub accepts a function as the replacement, called per match; re.VERBOSE lets a pattern span lines with comments and re.IGNORECASE relaxes case.

## Task

Censor every number in a chat log by replacing it with '#' repeated to the same length using a sub function, and write the pattern in VERBOSE form with a comment per part, matching 'secret' in any case for a second redaction pass.

## Starter

```python
import re
log = 'call 5551234 or 42 at noon, SECRET plan'
def censor(match):
    pass  # TODO: return '#' * len(match.group())
# TODO: re.sub for numbers, verbose pattern for secret
print(log)
```

## Hints

- re.sub(pattern, censor, log) calls censor(match) for each match.
- In VERBOSE mode, literal spaces in the pattern are ignored — use \s or [ ].
- Combine flags with |, as in re.VERBOSE | re.IGNORECASE.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


