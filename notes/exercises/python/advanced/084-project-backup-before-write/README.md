
# 084 — Project: Backup Before You Write

## Concept

Copying a data file to a timestamped .bak before modifying it makes a destructive script safe to re-run and easy to undo.

## Task

Write save_with_backup(path, data) that, when the JSON file already exists, first copies it to a sibling backup named with a timestamp, then writes the new data with indent=2; demo it by saving twice and listing the backups created.

## Starter

```python
import json, shutil
from pathlib import Path
from datetime import datetime
STORE = Path('data.json')
# TODO: define save_with_backup and demo two saves
print(STORE)
```

## Hints

- Build the backup name from path.name plus datetime.now().strftime('%Y%m%d-%H%M%S').
- Only back up when the file exists — the first save has nothing to lose.
- shutil.copy preserves the old bytes exactly; do not re-serialize the old data.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


