
# 002 — Collections Appear When Needed

## Concept

client.db(name) and db.collection(name) are lazy handles — databases and collections are created implicitly on first write.

## Task

Grab handles for a database called admindash_future and a collection called bookmarks WITHOUT creating anything, prove with listCollections that bookmarks does not exist yet, then insert one document and prove it exists now. Mongo creates rooms only when you put furniture in them.

## Starter

```javascript
const db = client.db('admindash_future');
const bookmarks = db.collection('bookmarks');
// TODO: list collections before and after a first insert
```

## Hints

- db.listCollections({ name: 'bookmarks' }).toArray() answers existence without side effects.
- Just holding a Collection object creates nothing on the server.
- One insertOne is the furniture that makes the room real.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


