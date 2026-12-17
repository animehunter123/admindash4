
# 076 — Mocking at the Boundary

## Concept

unittest.mock.patch replaces an object where it is looked up, letting tests control external calls like network fetches or the clock.

## Task

Write a function that fetches a page title via urllib (do not call it for real), then test it with patch replacing the fetch helper with a Mock returning canned HTML, asserting both the parsed title and that the mock was called once with the right URL.

## Starter

```python
from unittest.mock import patch, Mock
def get_title(url, fetch=None):
    pass  # TODO: use fetch or a default urllib fetch, extract <title>
# TODO: test with a Mock fetch
print('mock ready')
```

## Hints

- Injecting fetch as a parameter is the simplest seam — no patch path headaches.
- mock_fetch.return_value configures what the mock hands back.
- mock_fetch.assert_called_once_with(url) verifies the interaction.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


