
# 083 — Digging in Nested JSON

## Concept

Loaded JSON becomes nested dicts and lists, navigated by alternating key lookups and indexing.

## Task

Load a bookmarks JSON string shaped like a small link tree (folders containing link dicts with title and url), then print every link title with its folder name, tolerating a folder whose links list is empty.

## Starter

```python
import json
data = '{"folders": [{"name": "Docs", "links": [{"title": "Python", "url": "https://example.com"}]}]}'
bookmarks = json.loads(data)
# TODO: print folder name and title for every link
print(bookmarks.keys())
```

## Hints

- Loop folders, then loop folder['links'] inside.
- An empty links list simply runs the inner loop zero times.
- json.loads (with an s) parses a string; json.load parses a file.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


