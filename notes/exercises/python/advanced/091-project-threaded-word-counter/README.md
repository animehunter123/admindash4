
# 091 — Project: Threaded Multi-File Word Counter

## Concept

A ThreadPoolExecutor over independent files plus a shared Counter guarded appropriately (or merged per-file results) parallelises I/O-bound text work.

## Task

Generate five small text files, count words per file in a thread pool returning per-file Counters, merge them into one total Counter on the main thread, and print the top five words overall plus each file's total.

## Starter

```python
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
# TODO: create files, count per file in pool, merge, report
print('counter ready')
```

## Hints

- Merging Counters with + on the main thread avoids locks entirely.
- Executor.map preserves file order for the per-file report.
- Per-file counting is CPU-light here, but the pattern is the point — note that in a comment.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


