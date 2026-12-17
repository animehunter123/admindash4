
# 099 — Project: Mini Template Engine with Regex

## Concept

re.sub with a replacement function over a {{placeholder}} pattern, plus a dict of values, is the core of every template engine.

## Task

Write render(template, values) that replaces {{name}} placeholders (allowing spaces inside the braces), supports dotted lookups like {{user.name}} into nested dicts, leaves unknown placeholders untouched with a warning list, and demo it on an invitation template.

## Starter

```python
import re
PLACEHOLDER = re.compile(r'{{\s*([\w.]+)\s*}}')
# TODO: render(template, values) with dotted lookup and warnings
print(render if False else 'engine ready')
```

## Hints

- Walk dotted names by splitting on '.' and indexing step by step with .get().
- The replacement function receives a match; return str(value) or the original text.
- Collect unknown names in a list the caller can inspect — a second return value works.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


