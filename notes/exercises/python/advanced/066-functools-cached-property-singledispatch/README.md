
# 066 — cached_property and singledispatch

## Concept

functools.cached_property computes an attribute once per instance; singledispatch picks an implementation by the type of the first argument.

## Task

Write a Report class whose expensive summary is a cached_property (prove it computes once with a print inside), and a render() singledispatch function with different implementations for str, list and dict inputs.

## Starter

```python
from functools import cached_property, singledispatch
# TODO: Report class and render() with register()ed variants
print(render('hi'), render([1, 2]))
```

## Hints

- cached_property needs a normal instance __dict__ — no slots on this class.
- @render.register(list) stacks on the base @singledispatch function.
- The base implementation should handle or reject unknown types clearly.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


