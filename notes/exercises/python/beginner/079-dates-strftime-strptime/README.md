
# 079 — strftime, strptime, Party Time

## Concept

strftime formats a date as text with codes like %Y-%m-%d; strptime parses text back into a date using the same codes.

## Task

Parse the party date '2027-03-05' with strptime, print it in a friendlier format like '05 Mar 2027', and print the weekday name so guests know it is a Friday night (check: it is).

## Starter

```python
from datetime import datetime
text = '2027-03-05'
# TODO: parse, reformat, and print the weekday
print(text)
```

## Hints

- datetime.strptime(text, '%Y-%m-%d') parses it.
- strftime('%d %b %Y') gives the friendly form.
- %A gives the full weekday name.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


