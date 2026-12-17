
# 090 — Project: Atomic File Writes

## Concept

Writing to a temporary file in the same directory and then os.replace()-ing it over the target makes saves crash-safe: readers never see a half-written file.

## Task

Write atomic_write_json(path, data) using a temp file in the target's directory plus os.replace, use it inside a context manager or helper that cleans up the temp file on failure, and demo it saving a bookmarks list, including a simulated failure mid-write.

## Starter

```python
import json, os
from pathlib import Path
def atomic_write_json(path, data):
    pass  # TODO: temp file in same dir, write, os.replace
atomic_write_json(Path('out.json'), {'ok': True})
print(Path('out.json').read_text())
```

## Hints

- The temp file must live in the same directory as the target for replace to be atomic.
- Use tempfile.NamedTemporaryFile(dir=path.parent, delete=False) or a fixed '.tmp' sibling name.
- Wrap the write in try/finally to unlink a leftover temp file after a failure.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


