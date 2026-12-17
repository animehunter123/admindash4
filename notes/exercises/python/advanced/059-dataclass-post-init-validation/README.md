
# 059 — post_init: Validate on Birth

## Concept

__post_init__ runs after a dataclass's generated __init__, making it the place for validation and derived fields.

## Task

Write a Bookmark dataclass (title, url, tags list) whose __post_init__ raises ValueError for a URL not starting with http, lowercases all tags, and derives a domain field from the URL.

## Starter

```python
from dataclasses import dataclass, field
# TODO: define Bookmark with __post_init__ validation
print(Bookmark('Python', 'https://python.org', ['Docs']))
```

## Hints

- Use field(init=False) for the derived domain field.
- Parse the domain with url.split('/')[2] or urllib.parse.
- With frozen=False you can assign inside __post_init__ normally.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


