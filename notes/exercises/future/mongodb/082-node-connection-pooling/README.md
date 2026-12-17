
# 082 — One Client to Rule the Pool

## Concept

Node driver connection pooling: one MongoClient per app, maxPoolSize tuned, with connection lifecycle events for observability.

## Task

Fifty concurrent bookmark queries should sail through one well-configured client. Set up a single shared MongoClient with an explicit pool size, fire the concurrent queries, log a couple of pool events to prove connections were reused, and close cleanly.

## Starter

```javascript
// TODO: one shared MongoClient with maxPoolSize 10
// TODO: run 50 concurrent finds; log pool events
// TODO: graceful close at the end
```

## Hints

- Creating a client per request is the classic pool-exhaustion bug — one client, reused, is the rule.
- Monitor via client.on('connectionPoolCreated') style events or the driver's monitoring events with monitorCommands.
- Always client.close() on shutdown; unclosed pools keep processes alive.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


