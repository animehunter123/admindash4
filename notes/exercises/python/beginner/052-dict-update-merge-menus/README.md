
# 052 — Merging Two Cafe Menus

## Concept

dict.update() and the | operator merge dicts, with the right-hand values winning on duplicate keys.

## Task

Merge a weekday cafe menu with a weekend menu where weekend prices override weekday ones, then print how many items the combined menu has without changing either original menu.

## Starter

```python
weekday = {'soup': 5, 'tea': 3}
weekend = {'tea': 4, 'cake': 6}
# TODO: build a combined menu, leaving both originals unchanged
print(weekday, weekend)
```

## Hints

- The | operator returns a new dict; .update() mutates the dict it is called on.
- Copy a dict first if you want to update the copy.
- len() works on dicts and counts keys.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


