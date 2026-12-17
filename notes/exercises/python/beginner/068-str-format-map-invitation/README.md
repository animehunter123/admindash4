
# 068 — Invitations with str.format_map

## Concept

str.format_map(dict) fills {placeholders} in a template from a dict, raising KeyError for a missing key unless the dict supplies defaults.

## Task

Fill a party invitation template from two different guest dicts, then try a dict missing the venue and handle or describe the error that follows.

## Starter

```python
template = 'Hi {name}, party at {venue} on {day}!'
guest = {'name': 'Ada', 'venue': 'the hall', 'day': 'Friday'}
# TODO: print the filled invitation
print(template)
```

## Hints

- template.format_map(guest) does the filling.
- A plain dict raises KeyError for {venue} if it is absent.
- Try collections.defaultdict or a dict subclass only if you want the bonus version.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


