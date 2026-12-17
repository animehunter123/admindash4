
# 057 — ExitStack Opens the Whole Drawer

## Concept

contextlib.ExitStack enters many context managers dynamically and closes them all, even ones decided at runtime.

## Task

Use ExitStack to open three output files at once (names from a list), write a line to each, and rely on the stack to close them all; verify by reading one file back.

## Starter

```python
from contextlib import ExitStack
names = ['a.txt', 'b.txt', 'c.txt']
# TODO: open all three with ExitStack and write a line to each
print(names)
```

## Hints

- stack.enter_context(open(name, 'w')) returns the file object to keep.
- Use the stack inside a single with ExitStack() as stack: block.
- Files close in reverse order when the with block exits.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


