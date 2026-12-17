
# 071 — writelines Shopping List

## Concept

file.writelines(list) writes each string as-is, so newline characters must be included in the strings themselves.

## Task

Save a shopping list to shopping.txt using writelines(), then read it back and print the items as a Python list with the newlines removed.

## Starter

```python
items = ['milk', 'eggs', 'bread']
# TODO: write items one per line with writelines, then read them back
print(items)
```

## Hints

- Build the lines to write with a comprehension adding '\n' to each item.
- writelines does not add separators for you.
- Strip each line when reading back to recover the clean items.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


