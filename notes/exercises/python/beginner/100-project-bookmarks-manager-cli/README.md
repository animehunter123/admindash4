
# 100 — Capstone Project: Bookmarks Manager

## Concept

A small CLI combining JSON files, dicts, functions, pathlib and error handling manages a real bookmarks collection.

## Task

Build a bookmarks manager: bookmarks live in bookmarks.json as a list of {title, url, tags}; provide add, search(word) matching title or tags, and list functions, save after every add, survive a missing or corrupt JSON file with a friendly message, and demo all three functions.

## Starter

```python
import json
from pathlib import Path
STORE = Path('bookmarks.json')
# TODO: load safely, define add/search/list_all, demo them
print('bookmarks manager')
```

## Hints

- Wrap the load in try/except json.JSONDecodeError and start empty on failure.
- Search should check the word against the title and each tag, case-insensitively.
- This mirrors real import tools: load, change, save — in that order, every time.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


