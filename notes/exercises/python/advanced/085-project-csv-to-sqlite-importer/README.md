
# 085 — Project: CSV to SQLite Importer

## Concept

Combining csv.DictReader, parameterized INSERTs and a transaction imports a file into a database safely and atomically.

## Task

Write an importer that reads an orders CSV (item, qty, price), creates an orders table, inserts all rows in one transaction with ? placeholders (never string-formatting values into SQL), and prints a per-item revenue summary from a GROUP BY query.

## Starter

```python
import csv, sqlite3
from pathlib import Path
Path('orders.csv').write_text('item,qty,price\npen,2,1.5\nmug,1,8\n')
# TODO: import into :memory: db, then GROUP BY summary
print('csv ready')
```

## Hints

- Convert qty/price while building the row tuples for executemany.
- GROUP BY item with SUM(qty * price) does the summary in SQL.
- Placeholders protect you even when an item name contains a quote.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


