
# 070 — Numbered Lines from a File

## Concept

Iterating a file object yields lines one at a time; .readlines() returns all lines as a list.

## Task

Write a short poem to poem.txt, reopen it, and print each line with its line number starting at 1, stripping the trailing newline so your numbers do not get lonely blank lines.

## Starter

```python
from pathlib import Path
Path('poem.txt').write_text('Roses are red\nCode is blue\n')
# TODO: read the file and print numbered lines
print('written')
```

## Hints

- Use enumerate(open(...), start=1) inside a with block.
- line.rstrip() or .strip() removes the newline.
- Keep the file object inside with so it closes even on error.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


