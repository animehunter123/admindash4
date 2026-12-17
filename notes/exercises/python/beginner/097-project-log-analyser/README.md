
# 097 — Mini Project: Tiny Log Analyzer

## Concept

Splitting log lines into fields and tallying levels with a dict turns raw text into a summary.

## Task

Given log lines like 'INFO boot ok' and 'ERROR disk full', count how many lines have each level, list all the ERROR messages, and print the level counts in a tidy report.

## Starter

```python
lines = ['INFO boot ok', 'ERROR disk full', 'INFO ready', 'ERROR net down']
# TODO: count levels and collect error messages
print(lines)
```

## Hints

- line.split(maxsplit=1) separates the level from the message.
- Count levels in a dict; append messages only when level == 'ERROR'.
- Guard against a blank line so split does not give an empty list.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


