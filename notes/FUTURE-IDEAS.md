# Future ideas — admindash4

Ideas, not promises. Nothing here is scheduled; the list exists so
a good idea from a user or a late-night thought does not get lost.
If one gets built, move it to the changelog and delete it here.

## Webapps as pages (the big one)

- The dashboard will keep growing by adding whole webapps as
  pages (next candidate: a **dns-dhcp-cleaner** page). See
  [WEBAPP-AS-A-PAGE.md](WEBAPP-AS-A-PAGE.md) for the template:
  one route + one page function + one nav registration, reusing
  the shell, theme and components, with the page developed
  standalone first and brought in only when it works.
- A page registry that does not need a code change per page
  (pages declared in the JSON file) is a possible later step —
  but only if it does not make the working site harder to reason
  about. The template comes first; the registry, if ever, later.

## Search

- A Manage setting to hide the search-scope toggle already
  exists (`site.search_scope_toggle`); the remaining ask is for
  admin search to default to everything instead of only
  Bookmarks — that is a one-line default change, but it changes
  what every admin sees, so it needs Lock's explicit call.
- Search the ButtonBoard tags as well as titles/URLs.

## Trees and boards

- Tree rename/clone and the "New!" flag land in v0.0.27. The
  next step, if users ask for it, is per-tree sharing: a tree
  visible to a named set of users rather than everyone/logged-in.
- Kanban: card descriptions stay plain text on purpose (speed,
  v3.1 decision). Rich text there is a deliberate no unless the
  speed case is re-made.

## Data

- SQLite/sqlx replacing the single JSON file. The seam is
  `backend/src/store.rs`; the data file, backups and history
  layout must keep working the same way from the operator's
  point of view (one thing to back up, one thing to restore).
- The attachment-bytes backup gap (RUNBOOK.md): a restore can
  reference a board attachment whose bytes were deleted after
  the backup. Fixing it means backing up the bytes too.

## Operations

- A read-only health/metrics page for the 30+ homelab users'
  admins (who is logged in, when the file was last written).
- The Docker build and nginx CNAMEs still need a real-lab test;
  so does AD login (see WINDOWS-ACTIVE-DIRECTORY.md).
