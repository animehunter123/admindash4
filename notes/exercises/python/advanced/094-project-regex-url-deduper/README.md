
# 094 — Project: URL Validator and Deduper

## Concept

A compiled regex validates URL shape while normalization (scheme/host case, trailing slash) defines when two URLs count as the same bookmark.

## Task

Write normalise_url(url) that lowercases scheme and host and strips a single trailing slash, validate URLs with a regex, then dedupe a messy bookmark list (mixed case hosts, trailing slashes, one invalid entry) reporting what was dropped and why.

## Starter

```python
import re
URL_RE = re.compile(r'^https?://[^\s/]+\.[^\s]+', re.I)
urls = ['HTTPS://Example.com/', 'https://example.com', 'notaurl']
# TODO: normalise_url, validate, dedupe with report
print(urls)
```

## Hints

- Split the URL at '://' to normalize the host part separately from the path.
- Keep a seen-set of normalized URLs; the first occurrence wins.
- Collect dropped entries with a reason string instead of silently skipping.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


