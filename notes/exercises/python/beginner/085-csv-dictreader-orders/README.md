
# 085 — DictReader Orders

## Concept

csv.DictReader maps each row to a dict keyed by the header row, so columns are accessed by name.

## Task

Write an orders CSV (item, qty, price), read it with DictReader, and print the total revenue by multiplying qty by price for each row, converting the string values as you go.

## Starter

```python
import csv
header = ['item', 'qty', 'price']
data = [['pen', '2', '1.50'], ['mug', '1', '8.00']]
# TODO: write orders.csv, read with DictReader, total the revenue
print(header)
```

## Hints

- Every value from DictReader is a string — convert with int() and float().
- Write the file first with csv.writer so the exercise is self-contained.
- Accumulate total += qty * price in the loop.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


