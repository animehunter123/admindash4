
# 093 — Project: Test the Merge Tool

## Concept

Testing a data-merge function means asserting idempotence, duplicate handling and input immutability with tmp files and fixtures.

## Task

Take (or rewrite) an idempotent bookmark-merge function and write a pytest suite for it: merging into empty, merging a duplicate URL with new tags, running the merge twice, and confirming the incoming list was not mutated; use tmp_path for a file-based save/load round-trip test.

## Starter

```python
import copy, json
import pytest
def merge(target, incoming):
    pass  # TODO: simple URL-keyed merge
# TODO: four tests plus a tmp_path round trip
print('suite ready')
```

## Hints

- Assert second_run == first_run (deep-compared) for the idempotence test.
- Snapshot inputs with copy.deepcopy before the call to test immutability.
- Keep merge deliberately small — the tests are the exercise.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


