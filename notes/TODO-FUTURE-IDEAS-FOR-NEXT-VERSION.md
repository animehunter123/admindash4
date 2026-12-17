
# TODO — Future Ideas for the Next Version (backlog, v0.0.38 → next)

A structured wishlist. Nothing here is committed work: items move
into a version's plan only when the user picks them. Themes are
seeded from FUTURE-IDEAS.md; the eye-check section carries the
known not-yet-verified-by-eye items forward so they are never
silently dropped.

## How to use this file

- **P0 eye-checks** block calling a release "verified" — they are
  checks, not features.
- **Candidate features** are ordered by (value ÷ risk), not by
  enthusiasm. Each names its seam so an estimate can be checked
  against the code.
- When an item ships, delete it here and record it in that
  version's CHANGELOG instead.

## P0 — Eye-check items still open (verify in a real browser)

Carried from the v0.0.37 eye-check list in `TODO.md` — these were
verified at served-HTML / built-bundle / headless-suite / live-HTTP
level only:

- [ ] Kanban: subnav tabs switch boards; New / Rename / Clone /
      Delete board all work; a card added on board 2 does not
      appear on board 1; the Undo toast after board
      create/clone/delete actually restores/removes the board.
- [ ] Navbar: hovering any tree row (Bookmarks, Administrative,
      My Bookmarks, all depths, both nav modes) shows ONLY
      pencil + plus; the plus modal states the placement and the
      new item lands there.
- [ ] Navbar drag: blue insertion line before/after, folder-middle
      drop-into highlight, confirm modal names the move, cancel
      moves nothing, Undo asks before moving back.
- [ ] Undo confirm: after a "+" add, Undo opens the confirm modal
      first; canceling keeps the item; confirming removes it.
      Ordinary deletes still undo instantly.
- [ ] Manage → Reset is the LAST section; all three buttons ask
      twice; "Erase seeded examples" removes seed content and
      keeps user-created content.
- [ ] dev.sh on a machine with no node and no cargo installs them
      (dnf/apt/pacman + rustup paths are untested on bare machines).
- [ ] DNS/DHCP Cleaner against a real Windows box (fake-WinRM
      harness only, so far) — the full checklist is in `TODO.md`
      (snapshot DCs first; step 1 known-dead/known-live check;
      steps 4–10 eyeballed against the consoles; step-3 dry-run
      row-by-row before any confirm).

## P1 — Candidate features (from FUTURE-IDEAS.md)

- [ ] **Trees registry → top-level `trees` key** (mechanical move
      documented in `model.rs`; do it before adding per-tree
      features). Seam: `store.rs` + registry readers.
- [ ] **Per-tree search scope** once cloned trees are common
      (depends on the registry move). Seam: `SearchScope` in
      `model.rs`, `pages::search_index_json`.
- [ ] **Cleaner scheduled read-only runs** — trigger + run-history
      record only; step 3 stays manual forever. Seam:
      `dnsdhcp::router` handlers + `DnsDhcpRun` history.
- [ ] **Backup mirroring** — copy the newest snapshot to a second
      location, verified against the manifest fingerprints. Seam:
      `backup::snapshot_system`.
- [ ] **In-app API bearer tokens** — hashed token section, Manage
      mint/revoke UI, service-user identity, role-capped. Seam:
      `auth.rs` Viewer. (Proxy pattern remains supported either
      way.)
- [ ] **LDAP group lookup** to enrich SSO (e.g. a group → editor),
      cached, never on the hot path. Seam: `ad.rs` + `auth.rs`.

## P2 — Larger / deferred

- [ ] **SQLite store** behind the existing `Store` trait
      (`SqliteStore` stub in `store.rs`); JSON dump is the
      migration. Only with a concrete scale need — the one-file
      model's inspectability is a feature.
- [ ] **Persistent sessions** (prerequisite only for
      multi-instance work; otherwise restart-logout is accepted).
- [ ] **Postgres / multi-instance** — depends on both items above;
      breaks the zero-ops deployment story, needs a real reason.
- [ ] **One framework-based app bundle** (React) if a future app
      is stateful enough to justify it. Seam: `build.mjs` entry
      points.

## P2 — Polish and hardening

- [ ] Migrate remaining fixed-port frontend suites (9995–9999) to
      random ports; the zombie-server failure class disappears
      (RUNBOOK.md §6).
- [ ] Keyboard alternatives audit for every drag interaction
      (navbar, ButtonBoard tiles, Manage rows, board/widget drag).
- [ ] Search-index versioning (ETag) to avoid full re-fetches after
      edits on large trees.
- [ ] Re-decide the search-scoring question **with the user**:
      multi-word AND + relevance (current, provisional) vs
      admindash3 single-string parity. Record the decision in
      MEMORY-facing docs either way; do not let it drift.

## Explicitly NOT planned

- Making the DNS/DHCP Cleaner step 3 runnable in a batch or on a
  schedule — its dry-run + typed confirm is the safety model.
- Storing RemoteShell or cleaner passwords anywhere new, or
  logging them — the current "never stored / never logged" rules
  are invariants, not limitations.
- A second data file for app state — new state goes in the single
  JSON file (or, one day, behind the `Store` trait).

## Pointers

- Themes & seams: `notes/FUTURE-IDEAS.md`
- Current eye-check source of truth: `TODO.md`
- Storage invariants: `notes/MEMORY.md`


