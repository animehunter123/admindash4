
# 098 — Mini Project: Backup a File with shutil

## Concept

shutil.copy(src, dst) copies a file; combining it with pathlib and dates makes a dated backup tool.

## Task

Write backup(path) that copies a given file to a sibling file whose name includes today's date (like notes-2027-01-15.txt), prints where the backup went, and refuses gracefully if the source does not exist.

## Starter

```python
import shutil
from pathlib import Path
from datetime import date
# TODO: define backup(path) and demo it on a file you create
print(date.today())
```

## Hints

- Build the new name from path.stem, the date and path.suffix.
- Check path.exists() first and print a message instead of copying.
- shutil.copy takes strings or Path objects for both arguments.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


