
# 098 — The Full Restore Drill

## Concept

A backup is only real once restored: drill = dump, destroy (a scratch copy!), restore, verify with checksums/counts.

## Task

Run a complete fire drill on a COPY of the admindash-model database: custom-format dump, drop and recreate the copy, pg_restore, then verify with per-table counts and one aggregate checksum per major table, recording the drill in comments.

## Starter

```sql
-- Shell drill: pg_dump -Fc admindash_copy > drill.dump
-- Shell: dropdb/createdb the COPY only; pg_restore -d admindash_copy drill.dump
-- TODO: count(*) per table + md5(string_agg(...)) checksum comparison

```

## Hints

- Drill on a copy — never let a first restore attempt be the real emergency.
- pg_restore --no-owner avoids role mismatches on a fresh cluster.
- Counts plus a content checksum beat 'it looked fine'.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


