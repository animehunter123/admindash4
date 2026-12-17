
# 088 — read_text, write_text, No open()

## Concept

Path.read_text() and Path.write_text() handle a whole file in one call, with no explicit open or close.

## Task

Use pathlib only to save a haiku to a file, read it back, count its lines and characters, and rename the file by replacing its suffix with .md using with_suffix().

## Starter

```python
from pathlib import Path
p = Path('haiku.txt')
# TODO: write, read back, count, and compute the .md path
print(p)
```

## Hints

- p.write_text(haiku) then p.read_text() — no with block needed.
- Count lines with len(text.splitlines()).
- p.with_suffix('.md') returns the new path; .rename() would move the file.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


