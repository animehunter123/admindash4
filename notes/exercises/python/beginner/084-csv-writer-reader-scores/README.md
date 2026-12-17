
# 084 — CSV Scores Round Trip

## Concept

csv.writer writes rows from lists and csv.reader reads them back as lists of strings.

## Task

Write a small scores CSV with a header row and three players, read it back, skip the header, and print each player with their score converted to int (because CSV only knows strings).

## Starter

```python
import csv
rows = [['name', 'score'], ['Ada', 30], ['Bo', 25]]
# TODO: write scores.csv, read it back, print name and int score
print(rows)
```

## Hints

- Open CSV files with newline='' as the csv docs recommend.
- writer.writerows(rows) writes the whole list at once.
- Use next(reader) to skip the header row before looping.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


