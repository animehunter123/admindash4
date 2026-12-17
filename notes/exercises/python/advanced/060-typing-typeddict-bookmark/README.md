
# 060 — TypedDict for Bookmark Data

## Concept

TypedDict describes the shape of a dict with known string keys, giving editors and checkers something to verify.

## Task

Define a BookmarkDict TypedDict (title: str, url: str, tags: list[str], pinned: NotRequired[bool]), write a function that formats one, and call it with a bookmark that omits the optional key.

## Starter

```python
from typing import TypedDict, NotRequired
# TODO: define BookmarkDict and format_bookmark(b)
b = {'title': 'Python', 'url': 'https://python.org', 'tags': []}
print(b)
```

## Hints

- NotRequired[bool] marks pinned as optional (Python 3.11+).
- Access values with b['title'] — TypedDict is still a plain dict at runtime.
- Annotate the function parameter as BookmarkDict.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


