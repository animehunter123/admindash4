
# 074 — unittest TestCase Essentials

## Concept

unittest organizes tests as methods on a TestCase subclass with assertion methods like assertEqual and assertRaises.

## Task

Write a small slugify(text) function (lowercase, spaces to hyphens) and a TestCase with at least four tests: a normal case, an empty string, mixed case input, and an assertRaises check on a second function that rejects empty input.

## Starter

```python
import unittest
def slugify(text):
    return text.lower().replace(' ', '-')
# TODO: TestCase with four test methods
if __name__ == '__main__':
    unittest.main()
```

## Hints

- Test methods must start with test_ and take self.
- Use self.assertEqual(actual, expected) — expected first reads better in failures.
- assertRaises works as a context manager: with self.assertRaises(ValueError):

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


