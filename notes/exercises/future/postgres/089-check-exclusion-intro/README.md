
# 089 — No Overlapping Bookings

## Concept

An EXCLUDE constraint with range types rejects rows whose ranges overlap for the same resource — beyond what UNIQUE can say.

## Task

A meeting_rooms bookings table must never double-book: use an exclusion constraint over (room, tstzrange of the booking) so overlapping inserts fail, while back-to-back bookings succeed.

## Starter

```sql
-- Needs: CREATE EXTENSION IF NOT EXISTS btree_gist;
-- TODO: CREATE TABLE bookings(room text, during tstzrange, EXCLUDE USING gist (...))
-- TODO: INSERT overlapping (fail) and adjacent (pass) bookings

```

## Hints

- EXCLUDE USING gist (room WITH =, during WITH &&) is the shape.
- tstzrange(start, end) builds the range; '[)' bounds make adjacency legal.
- btree_gist lets a gist index include the text room column.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


