
# 072 — The Append-Only Diary

## Concept

Opening a file in mode 'a' appends to the end without erasing existing content, unlike mode 'w'.

## Task

Create diary.txt with one entry, append two more entries in separate with blocks (as if on later days), and print the whole diary to show nothing was overwritten.

## Starter

```python
# TODO: write entry 1 with mode 'w', append entries 2 and 3 with mode 'a'
# TODO: read and print the diary
print('diary time')
```

## Hints

- Only the first write should use 'w'; the rest use 'a'.
- End each entry string with '\n'.
- Read the file once at the end with mode 'r' or the default.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


