
# 023 — Delete the Folder, Doom Its Bookmarks

## Concept

ON DELETE CASCADE automatically deletes child rows when their parent row is deleted.

## Task

Deleting a folder should take its bookmarks with it — no orphans haunting the database. Rebuild bookmarks with a cascading foreign key to folders, seed a folder with three bookmarks, delete the folder, and count what remains.

## Starter

```sql
-- folders(id, name), bookmarks(id, folder_id, url)
-- TODO: declare the FK with ON DELETE CASCADE
-- TODO: seed, delete the folder, SELECT COUNT(*) FROM bookmarks;
```

## Hints

- The cascade action is declared on the child's foreign key, not on the parent.
- Remember PRAGMA foreign_keys = ON or nothing cascades.
- Cascades chain: if bookmarks had children with cascades, they would go too.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


