
# 003 — One Bookmark, Freshly Minted

## Concept

collection.insertOne(doc) stores a document and returns a result containing the generated insertedId.

## Task

Insert a single bookmark document (title, url, tree, tags array, createdAt date) into the bookmarks collection and print the id Mongo assigned it. Then fetch it back by that id to shake its hand.

## Starter

```javascript
const doc = { title: 'Rust Book', url: 'https://doc.rust-lang.org/book/', tree: 'Bookmarks', tags: ['rust'], createdAt: new Date() };
// TODO: insertOne, print result.insertedId, fetch it back
```

## Hints

- The driver mutates your object too — after insertOne, doc._id exists.
- findOne({ _id: result.insertedId }) is the handshake.
- Dates stored as real Date objects stay dates; strings that look like dates do not.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


