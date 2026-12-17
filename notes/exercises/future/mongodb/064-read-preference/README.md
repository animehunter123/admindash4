
# 064 — Let the Secondaries Help

## Concept

Read preference (primary, secondary, nearest, …) chooses which replica set members serve a query.

## Task

Reads that can tolerate a whisker of staleness should not queue behind the primary's writes. Connect with different read preferences, run the same bookmark query through each, and write down when 'secondaryPreferred' is a good idea for a bookmark app and when it is a bug waiting to happen.

## Starter

```javascript
const { MongoClient } = require('mongodb');
// TODO: connect twice: default and readPreference 'secondaryPreferred'
// TODO: run the same find on both; note (in comments) the staleness trade
```

## Hints

- Set it per client, per database, per collection or per operation — most specific wins.
- secondary reads can be stale; that trade is the entire point of the option.
- In the Node driver: new MongoClient(url, { readPreference: 'nearest' }).

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


