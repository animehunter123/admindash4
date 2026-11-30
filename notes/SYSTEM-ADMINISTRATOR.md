# System administrator guide — admindash4 v0.0.27

For the person who keeps the dashboard running: backups, restores,
and what to do when something breaks. Everything here is about the
ONE data file, `data/admindash4.json` — the whole site (trees,
posts, widgets, users, settings) lives in it.

## Where the data lives

- **Live file:** `data/admindash4.json` (or `$DATA_DIR/admindash4.json`
  when `DATA_DIR` is set — `dev.sh` uses a temp dir; Docker mounts
  `./data:/data`).
- **Backups:** `data/backups/<stamp>/` — one folder per backup, newest
  100 kept. A snapshot is written on EVERY store mutation, plus
  whenever you press **Backup now** in Manage.
- **History:** `data/history/` — per-mutation snapshots, shown on
  Manage → History with a short diff of what changed.
- **Uploads:** `data/uploads/` (favicons, icons) — included in
  backups.

## Recover a damaged JSON file

The live file is plain JSON. If the server will not start, or a
page 500s after a hand edit, work through these in order — do not
delete anything until you have a copy of the broken file.

### 1. Find out what is wrong

```bash
python3 -m json.tool data/admindash4.json > /dev/null
# or, to see the first error with its line number:
python3 -c "import json; json.load(open('data/admindash4.json'))"
```

- **A syntax error** (a missing comma or brace after a `vi` edit):
  fix that one spot, re-run the check above, and restart the server.
  The server migrates the file on open (`schema_version` steps in
  `backend/src/schema.rs`) — it never rewrites your data except
  through a migration step.
- **A `schema_version is newer than this program understands` error:**
  the file came from a newer admindash4 than the binary you are
  running. Run the newer binary, or restore an older backup (step 2)
  — do not hand-edit `schema_version` down; the migration steps
  only run forward.

### 2. Restore the last good backup (the normal path)

In the browser, logged in as admin: **Manage → Backups → Restore**
on the newest backup folder. That is `POST
/admin/backups/<stamp>/restore` — it replaces the live file with
the backup's copy and reloads the store. Verified end to end in
v0.0.27: backup → mutate → restore returns the live file
byte-identical to the backup (sha256 check, see `notes/CHANGELOG.md`
§18).

From the shell, the same thing by hand (stop the server first):

```bash
cp data/admindash4.json data/admindash4.json.broken   # keep the evidence
cp data/backups/<newest-stamp>/admindash4.json data/admindash4.json
python3 -m json.tool data/admindash4.json > /dev/null  # must print nothing = valid
./dev.sh   # or restart the container
```

### 3. Restore one item from History

If only one thing is wrong (a deleted tree node, a bad edit),
Manage → History shows every mutation with its diff. Restoring
from there puts back the file as it was at that mutation — the
same whole-file write every other mutation uses, so it is safe.

### 4. Start from the seed (last resort)

If every backup is gone, delete (or move aside) the live file and
restart: the server re-seeds from `backend/seed/admindash4.json`
(the shipped trees, users `admin`/`admin`, `editor`/`editor`,
`sas`/`operator`, and the example widgets). Your data is gone at
that point — this is why step 2 exists. Keep a copy of
`data/admindash4.json` somewhere off the machine (it is one file;
that is the whole point of the design).

## Routine jobs

- **Backup now:** Manage → Backups → Backup now
  (`POST /admin/backups/now`), or copy `data/admindash4.json`
  off the machine — the single-file backup.
- **Check the server is up:** `GET /healthz` returns `ok`.
- **Logs:** the server logs to stdout; under Docker,
  `docker compose logs -f admindash4`.
- **After an upgrade:** the server migrates the data file on first
  boot (one schema step per version, `schema_version` in the file
  tells you where you are — v0.0.28 is version 17). Watch the
  first boot's log; a migration writes a history snapshot first,
  so a bad step is recoverable from Manage → History.
