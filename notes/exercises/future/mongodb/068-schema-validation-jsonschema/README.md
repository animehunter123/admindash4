
# 068 — The $jsonSchema Bouncer

## Concept

$jsonSchema validation in a validator rejects documents that violate required fields, types or patterns on insert/update.

## Task

Bookmarks keep arriving with missing titles and 'notaurl' urls. Create the collection with a $jsonSchema validator requiring a string title, an http(s) url and a tags array of strings, then throw four test documents at it — one valid, three broken in different ways — and record which rule caught each.

## Starter

```javascript
// TODO: createCollection('bookmarks', { validator: { $jsonSchema: {...} } })
// require: title (string), url (string matching ^https?://), tags (array of string)
// TODO: one valid insert, three invalid ones
```

## Hints

- Set it with db.createCollection(name, { validator: { $jsonSchema: {...} } }) or collMod on an existing collection.
- bsonType checks BSON types ('string', 'objectId', 'array'); required lists mandatory fields.
- A pattern on url (e.g. '^https?://') catches junk that type checks cannot.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


