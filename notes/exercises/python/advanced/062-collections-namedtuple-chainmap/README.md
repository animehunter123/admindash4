
# 062 — namedtuple Points and ChainMap Layers

## Concept

namedtuple gives immutable records with named fields; ChainMap layers dicts so earlier maps win lookups.

## Task

Use a Point namedtuple to compute the distance between two points, then use a ChainMap of user settings over defaults to show an override winning while untouched defaults still show through.

## Starter

```python
from collections import namedtuple, ChainMap
Point = namedtuple('Point', ['x', 'y'])
defaults = {'theme': 'light', 'size': 12}
user = {'theme': 'dark'}
# TODO: distance between points; layered settings lookup
print(Point(0, 0), user)
```

## Hints

- Distance uses math.hypot(p2.x - p1.x, p2.y - p1.y).
- ChainMap(user, defaults)['theme'] checks user first.
- ChainMap does not copy or merge the dicts — it is a live view.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


