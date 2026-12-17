
# 096 — Project: Lazy CSV Cleaner

## Concept

Chaining generator stages over csv.DictReader cleans a large CSV row by row: strip fields, drop blanks, convert types, and write out incrementally.

## Task

Write a cleaner that streams a messy people CSV (extra spaces, blank rows, age as text) through generator stages into a clean CSV, counting rows kept and dropped, and never holds more than one row in memory at a time by design.

## Starter

```python
import csv
from pathlib import Path
Path('messy.csv').write_text('name, age\n Ada , 30\n\nBo,25\n')
# TODO: read, clean stages, write clean.csv, report counts
print('messy.csv written')
```

## Hints

- DictReader is already an iterator — wrap it in generator functions per stage.
- csv.DictWriter can write each cleaned row as it arrives.
- Count kept/dropped in the stage that makes the decision, via a mutable counter dict.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


