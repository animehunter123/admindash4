
# 092 — Mini Project: Expense Tracker in CSV

## Concept

Appending rows to a CSV and reading them back with DictReader turns a file into a tiny ledger.

## Task

Build an expense tracker: add_expense(item, amount) appends a row to expenses.csv (writing a header only if the file is new), and total() reads the file and sums all amounts.

## Starter

```python
import csv
from pathlib import Path
LEDGER = Path('expenses.csv')
# TODO: define add_expense and total, then demo both
print(LEDGER)
```

## Hints

- Check LEDGER.exists() before deciding to write the header.
- Open in mode 'a' with newline='' when appending.
- Amounts come back as strings — float() them in total().

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


