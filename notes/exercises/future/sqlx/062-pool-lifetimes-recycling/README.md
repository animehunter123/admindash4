
# 062 — Connection Retirement Plan

## Concept

max_lifetime and idle_timeout recycle pooled connections so stale or leaked ones do not accumulate.

## Task

Configure a pool whose connections retire after 30 minutes of life and 10 idle minutes, then write a short comment block explaining which production ailment each setting treats — and why setting them to zero/infinite is a smell.

## Starter

```rust
// TODO: PgPoolOptions with max_lifetime and idle_timeout set
// Ailments treated: 1) ... 2) ...
```

## Hints

- Databases and firewalls also kill old connections from their side; recycling beats discovering a corpse mid-request.
- test_before_acquire is the related knob that pings a connection before handing it out.
- Durations here are std::time::Duration values on the builder.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


