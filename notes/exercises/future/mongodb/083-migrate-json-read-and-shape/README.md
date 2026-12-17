
# 083 — Shape the JSON Before It Lands

## Concept

Migration step one: read a JSON bookmarks file in Node, parse and normalize it (defaults, trimmed strings, Date objects) before any insert.

## Task

The migration begins on disk: load an admindash-style bookmarks.json, transform each entry into a clean Mongo document (defaults for missing tags, real Date objects, trimmed titles), and quarantine malformed entries into a rejects list with reasons. No database writes yet — shaping only.

## Starter

```javascript
const fs = require('fs');
const raw = JSON.parse(fs.readFileSync('bookmarks.json', 'utf8'));
// TODO: map raw entries to clean docs { title, url, tags, createdAt: Date }
// TODO: collect + count rejects with reasons
```

## Hints

- fs.readFile + JSON.parse, then a map() that shapes each raw entry into your target document.
- Convert date strings to Date objects here — Mongo will not do it for you.
- Count and log rejects (missing url) separately instead of letting them poison the batch.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


