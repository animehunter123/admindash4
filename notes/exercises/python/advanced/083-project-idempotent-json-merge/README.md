
# 083 — Project: Idempotent JSON Merge

## Concept

An idempotent merge keyed by a stable identity (like a lowercased title or URL) can be run repeatedly with the same result as running it once.

## Task

Write merge_bookmarks(target, incoming) in the spirit of an admindash3 import script: merge incoming bookmark dicts into a target list keyed by lowercased URL, updating tags on a match instead of duplicating, and prove running the merge twice changes nothing the second time.

## Starter

```python
import copy, json
target = [{'title': 'Python', 'url': 'https://python.org', 'tags': ['docs']}]
incoming = [{'title': 'Python', 'url': 'HTTPS://python.org', 'tags': ['reference']}]
# TODO: define merge_bookmarks and run it twice, comparing
print(target)
```

## Hints

- Key the lookup by url.lower() — URLs in the wild disagree about case.
- Build an index dict of existing entries first instead of scanning per item.
- Compare a deepcopy snapshot after run one and run two to prove idempotence.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


