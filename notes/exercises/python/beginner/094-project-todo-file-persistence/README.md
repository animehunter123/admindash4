
# 094 — Mini Project: To-Do List That Remembers

## Concept

Reading lines from a file into a list and writing the list back on every change gives a program memory between runs.

## Task

Build a to-do tool with add, list and done(number) functions stored in todos.txt, one task per line, where done removes the task by its displayed number and saves immediately.

## Starter

```python
from pathlib import Path
TODO = Path('todos.txt')
# TODO: load tasks, define add/list/done, demo all three
print('todos')
```

## Hints

- Load with TODO.read_text().splitlines() if the file exists, else start empty.
- Displayed numbers are 1-based; list indexes are 0-based — adjust carefully.
- Save by joining tasks with '\n' in write_text().

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


