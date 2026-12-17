
# 091 — Mini-Project: Share Links That Expire

## Concept

Mini-project: expiring share links service — TTL index plus token lookup, built on exercises 70–71.

## Task

Build a tiny share-link service on Mongo: creating a share stores a random token with an expiry, resolving a token returns the URL, and expired links clean themselves up via TTL — no cron job, no manual deletes. Demonstrate a link living, resolving, and being gone after expiry.

## Starter

```javascript
// TODO: createShare(url, ttlSeconds) -> token; resolveShare(token) -> url | null
// TODO: TTL index does the cleanup; no delete code in resolve
```

## Hints

- Generate tokens with crypto.randomBytes and store only the token → url mapping with an expiry Date.
- A lookup that finds nothing cannot distinguish 'expired' from 'never existed' — decide if that is acceptable and say why.
- Test with a 5-second expiry and patience for the TTL thread's ~60s cadence.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


