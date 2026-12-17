
# 078 — Named Groups and a Lookahead

## Concept

Named groups (?P<name>...) label captured parts; a lookahead (?=...) requires what follows without consuming it.

## Task

Parse log lines like '2027-01-15 ERROR disk full' with one compiled pattern using named groups for date, level and message, and use a lookahead in a second pattern to find words that are immediately followed by '!' in a shouty sentence.

## Starter

```python
import re
line = '2027-01-15 ERROR disk full'
pattern = None  # TODO: compiled pattern with named groups
# TODO: parse the line and a lookahead search
print(line)
```

## Hints

- Access captures with match.group('level') or match.groupdict().
- Compile once with re.compile and reuse the pattern object.
- r'\w+(?=!)' matches the word but not the exclamation mark itself.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


