
# 075 — pytest Fixtures and Parametrize

## Concept

pytest fixtures supply set-up objects to tests by parameter name; @pytest.mark.parametrize runs one test over many input/expected pairs.

## Task

Write pytest tests for a word-count function: a fixture providing a temp text file with known contents, and a parametrized test covering at least four slug or word-count cases in a table.

## Starter

```python
import pytest
def count_words(text):
    return len(text.split())
# TODO: a tmp_path-based fixture test and a parametrize table
print(count_words('one two'))
```

## Hints

- The built-in tmp_path fixture gives a fresh temp directory per test.
- Decorate with @pytest.mark.parametrize('text,expected', [...]) and name the test parameters to match.
- Run it with python3 -m pytest on the file.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


