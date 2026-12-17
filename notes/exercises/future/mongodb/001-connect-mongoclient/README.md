
# 001 — Knocking on Mongo's Door

## Concept

MongoClient.connect() opens a connection to a MongoDB server; client.close() releases it when the program ends.

## Task

Write a small Node script that connects to a local MongoDB, pings the admin database to prove the server is alive, prints a triumphant message, and closes the client in a finally block so it never leaks, even on error.

## Starter

```javascript
const { MongoClient } = require('mongodb');
const client = new MongoClient('mongodb://localhost:27017');
// TODO: connect, ping, log, close in finally
```

## Hints

- await client.db('admin').command({ ping: 1 }) is the official handshake.
- try/finally around the work guarantees close() runs on the error path too.
- Everything in the driver is promise-based — top-level await in a module, or an async main().

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


