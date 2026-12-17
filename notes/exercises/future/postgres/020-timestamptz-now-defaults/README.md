
# 020 — now() and the Timezone Tango

## Concept

timestamptz stores an instant and displays it per session timezone; now() is the transaction start time.

## Task

Create an events table defaulting created_at to now(), insert events, then display the same instants in Tokyo and in UTC by changing the session timezone, noting what does and does not change.

## Starter

```sql
-- TODO: CREATE TABLE events(id int, created_at timestamptz DEFAULT now())
-- TODO: INSERT rows, SET TIME ZONE twice, SELECT after each

```

## Hints

- SET TIME ZONE 'Asia/Tokyo' changes display only, never the stored instant.
- Compare with a plain timestamp column to feel the difference.
- now() stays constant inside one transaction; clock_timestamp() does not.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


