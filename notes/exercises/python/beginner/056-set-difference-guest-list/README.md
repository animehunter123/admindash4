
# 056 — Who Did Not RSVP?

## Concept

Set difference (-) keeps items in the first set that are not in the second; symmetric_difference (^) keeps items in exactly one.

## Task

From an invited-guest set and an RSVP set, print the guests who have not replied, and then the names that appear in exactly one of the two lists after a plus-one sneaks into the RSVPs.

## Starter

```python
invited = {'Ada', 'Bo', 'Cy', 'Dee'}
rsvped = {'Bo', 'Dee', 'Eli'}
# TODO: print non-responders and one-list-only names
print(invited)
```

## Hints

- invited - rsvped answers 'invited but not replied'.
- Order matters for -, but not for ^.
- Eli is in exactly one set, so Eli belongs in the second answer.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


