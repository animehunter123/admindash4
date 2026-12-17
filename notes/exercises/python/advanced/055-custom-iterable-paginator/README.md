
# 055 — A Custom Iterable Paginator

## Concept

A class with __iter__ returning a fresh iterator (often itself a generator method) can be looped over repeatedly.

## Task

Write a Paginator class that takes a list and a page size and yields pages (lists) when iterated, so the same paginator can be looped twice with identical results.

## Starter

```python
class Paginator:
    def __init__(self, items, size):
        self.items, self.size = items, size
    # TODO: implement __iter__ yielding pages
print(Paginator(list(range(7)), 3))
```

## Hints

- Make __iter__ a generator method using yield and slicing.
- Slice items[i:i+size] with i stepping by size.
- A generator method gives a fresh iterator on every iter() call.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


