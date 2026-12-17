
# 070 — Editing JSON in Place

## Concept

json_set, json_insert and json_remove modify JSON documents in place; json_object and json_array build them.

## Task

The JSON blobs need maintenance: bump a nested visits counter, add a source field only if absent, and strip a deprecated array. Use the three modification functions appropriately, then assemble a brand-new JSON document from plain columns with json_object to prove you can build as well as edit.

## Starter

```sql
-- events(data) from exercise 69
-- TODO: json_set a new meta.visits value
-- TODO: json_insert a 'source' key (twice — note the difference)
-- TODO: json_remove the tags array
```

## Hints

- json_set overwrites or creates; json_insert only creates when the path is absent; json_remove deletes paths.
- Pair modifications with UPDATE ... SET data = json_set(data, ...) and a WHERE.
- Build one document from loose columns with json_object('k', col, ...) to see the other direction.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


