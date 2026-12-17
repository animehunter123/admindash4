
# 100 — Capstone: The Backup Drill

## Concept

Capstone operations: a documented backup, restore and health-check routine for a production SQLite bookmark database.

## Task

Finish the track like an operator: write and execute a full backup-and-restore drill for your capstone bookmark database — checkpoint the WAL, integrity-check, snapshot with .backup, restore into a scratch file, integrity-check again, and run the capstone search against the restored copy. Leave the drill as a short commented runbook in the file.

## Starter

```sql
-- runbook.sql / shell notes
-- TODO: checkpoint, integrity_check, .backup to a dated file
-- TODO: restore to a scratch file, integrity_check, sample queries
-- TODO: write the 5-line runbook as comments
```

## Hints

- Combine .backup (76) for the snapshot, integrity_check (91) before and after, and wal_checkpoint (74) first so the snapshot is complete.
- A backup you have not restored is a rumor — the drill includes restoring and querying the copy.
- Record timings and sizes; a routine you cannot describe in five lines will not be run.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


