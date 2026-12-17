
# 095 — Project: A Typed Data Pipeline

## Concept

Annotating a small pipeline (parse, transform, summarize) with TypedDict, Callable and generics makes data flow checkable end to end.

## Task

Build a pipeline over raw order dicts: a TypedDict for the raw and cleaned shapes, a transform function typed dict-to-dict, and a summarize step; annotate everything, use a TypeVar-based first() helper for lists, and print the summary for sample data.

## Starter

```python
from typing import TypedDict, TypeVar
T = TypeVar('T')
# TODO: RawOrder/CleanOrder TypedDicts, transform, summarize, first()
raw = [{'item': 'pen', 'qty': '2', 'price': '1.5'}]
print(raw)
```

## Hints

- def first(items: list[T]) -> T | None works for any list type.
- The transform converts qty/price strings to numbers — that is the shape change.
- Annotations do not run at runtime; optionally note how mypy would be invoked.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


