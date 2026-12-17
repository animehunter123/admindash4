
# 061 — Literal Modes and Callable Sorters

## Concept

Literal[...] restricts a value to named choices; Callable[[Args], Result] types a function passed as an argument.

## Task

Write apply_sort(items, strategy) where strategy is a Callable, plus a mode parameter typed Literal['asc', 'desc'], and demonstrate both strategies and both modes on a word list.

## Starter

```python
from typing import Callable, Literal
# TODO: define apply_sort(items, key_fn, mode)
words = ['banana', 'fig', 'cherry']
print(words)
```

## Hints

- Annotate key_fn as Callable[[str], object] or similar.
- Use reverse=(mode == 'desc') inside sorted().
- Literal is documentation for checkers; Python itself will not stop a bad mode.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


