
# 077 — Package It: pyproject and src Layout

## Concept

A pyproject.toml with a [project] table plus a src/ layout makes a package installable with pip install -e .

## Task

Sketch a complete tiny package on disk: pyproject.toml declaring name/version/requires-python, a src/linktools/__init__.py exposing a slugify function, and a test that imports it — then describe (or run) the editable install that makes the import work.

## Starter

```python
# pyproject.toml would declare [build-system] and [project]
# src/linktools/__init__.py would define slugify
# TODO: write out the three files' full contents as comments/strings
print('package sketch')
```

## Hints

- requires-python like '>=3.10' belongs under [project].
- An editable install (pip install -e .) is what puts src/ on the path without copying.
- Keep __init__.py small: import and re-export the public function.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


