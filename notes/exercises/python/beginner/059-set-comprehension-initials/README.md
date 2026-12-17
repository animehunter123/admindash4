
# 059 — Set Comprehension Initials

## Concept

A set comprehension {expr for x in xs} collects unique transformed values, dropping duplicates automatically.

## Task

From a guest list with repeated names in mixed case, build the set of unique lowercase first initials, then print them sorted for a place-card printer that insists on alphabetical order.

## Starter

```python
names = ['Ada', 'alan', 'Bo', 'Bea', 'Cy']
# TODO: build the set of lowercase initials
print(names)
```

## Hints

- name[0].lower() gives one initial.
- Wrap the comprehension in sorted() only when you print it.
- The set itself removes the duplicate initials for you.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


