
# 091 — Mini Project: Contact Book in JSON

## Concept

Combining dicts, functions and json.dump/load builds a persistent contact book in one file.

## Task

Build a contact book with add(name, phone), find(name) and list_all() functions backed by a dict, save it to contacts.json after each add, and load it at startup if the file exists.

## Starter

```python
import json
from pathlib import Path
STORE = Path('contacts.json')
contacts = {}
# TODO: load if exists; define add/find/list_all; demo them
print(contacts)
```

## Hints

- Guard the load with STORE.exists() so the first run does not crash.
- Save inside add() so persistence cannot be forgotten.
- find() should use .get() and report a friendly miss.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


