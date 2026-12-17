
# 086 — pathlib: Join and Check

## Concept

Path objects join with /, and .exists(), .is_file() and .is_dir() test what a path points at.

## Task

Build a path to a notes file inside a data folder using /, report whether the folder and file exist before creating anything, create them, and report again.

## Starter

```python
from pathlib import Path
folder = Path('data')
note = folder / 'notes.txt'
# TODO: report existence, create folder and file, report again
print(note)
```

## Hints

- folder.mkdir(exist_ok=True) creates the folder safely.
- note.write_text('hello') creates the file.
- Print note.exists() and note.is_file() — they are method calls, not properties.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


