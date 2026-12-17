
# SQLite (sqlite3)

A future track on SQLite, the embedded file-based SQL database: schema design, constraints, foreign keys, indexes, views, triggers, transactions, window functions, FTS5 full-text search, JSON1, WAL mode and CLI backups — ending with a recursive bookmark tree modeled in SQL and JSON data migrated in. Hint-only: no solutions.

Hint-only exercises — no solutions are included. Work in learning order.

| # | Exercise | Concept |
|---|----------|---------|
| 1 | [Create a Table (SQLite)](001-create-table/README.md) | CREATE TABLE with INTEGER PRIMARY KEY, TEXT, NOT NULL and DEFAULT. |
| 2 | [Insert Rows (SQLite)](002-insert-rows/README.md) | INSERT INTO ... VALUES with parameters (?) avoids SQL injection. |
| 3 | [SELECT with WHERE (SQLite)](003-select-where/README.md) | WHERE filters; ORDER BY and LIMIT shape the result. |
| 4 | [Update and Delete (SQLite) (SQLite)](004-update-delete/README.md) | UPDATE/DELETE without WHERE affect every row — always double-check. |
| 5 | [Joins Intro (SQLite)](005-joins-intro/README.md) | JOIN combines tables on a foreign key. |
| 6 | [Indexes Intro (SQLite)](006-indexes-intro/README.md) | An index speeds lookups on a column at the cost of write overhead. |
| 7 | [Transactions in SQLite (SQLite)](007-transactions-sqlite/README.md) | BEGIN/COMMIT make a group atomic; ROLLBACK undoes it. |
| 8 | [Upsert (INSERT ON CONFLICT) (SQLite)](008-upsert/README.md) | ON CONFLICT ... DO UPDATE inserts or updates in one statement. |
| 9 | [Full-Text Search Intro (SQLite)](009-fts-intro/README.md) | FTS5 virtual tables provide ranked full-text search. |
| 10 | [Backup and VACUUM (SQLite)](010-backup-and-vacuum/README.md) | .backup copies a live DB safely; VACUUM reclaims freed pages. |
| 11 | [The Table That Refuses to Panic](011-create-table-if-not-exists/README.md) | CREATE TABLE IF NOT EXISTS makes schema setup re-runnable without errors. |
| 12 | [Bolt On a Favicon Column](012-alter-table-add-column/README.md) | ALTER TABLE ... ADD COLUMN appends a column to an existing table without rebuilding it. |
| 13 | [Rename Without the Drama](013-alter-table-rename/README.md) | ALTER TABLE ... RENAME TO and RENAME COLUMN change names while keeping the data. |
| 14 | [Demolition, But Make It Safe](014-drop-table-safely/README.md) | DROP TABLE IF EXISTS removes a table and never errors when it is already gone. |
| 15 | [SQLite's Type System Is a Vibe](015-type-affinity/README.md) | SQLite type affinity converts values toward a column's declared type instead of enforcing it strictly. |
| 16 | [The ID That Never Comes Back](016-autoincrement-vs-rowid/README.md) | AUTOINCREMENT guarantees monotonically increasing rowids by never reusing a deleted max id, unlike a plain INTEGER PRIMARY KEY. |
| 17 | [One URL, One Bookmark](017-unique-constraint/README.md) | A UNIQUE column constraint rejects duplicate values at insert time. |
| 18 | [Bouncer at the Column Door](018-check-constraint/README.md) | CHECK constraints reject any row whose check expression evaluates to false. |
| 19 | [Defaults That Do the Paperwork](019-default-values-expressions/README.md) | DEFAULT supplies a value when an INSERT omits the column, including CURRENT_TIMESTAMP and parenthesized expressions. |
| 20 | [The NULL That Slipped Through](020-not-null-pitfalls/README.md) | NOT NULL rejects missing values, but a nullable column with a UNIQUE constraint still admits many NULLs. |
| 21 | [Two Columns, One Key](021-composite-primary-key/README.md) | A composite PRIMARY KEY (a, b) makes the combination unique rather than either column alone. |
| 22 | [Foreign Keys Are Off Until You Ask](022-foreign-keys-basics/README.md) | PRAGMA foreign_keys = ON enables enforcement of FOREIGN KEY ... REFERENCES constraints, which are decorative without it. |
| 23 | [Delete the Folder, Doom Its Bookmarks](023-fk-on-delete-cascade/README.md) | ON DELETE CASCADE automatically deletes child rows when their parent row is deleted. |
| 24 | [SET NULL, RESTRICT and Friends](024-fk-update-actions-set-null/README.md) | Foreign key actions ON UPDATE CASCADE, ON DELETE SET NULL and RESTRICT each define a different reaction to parent changes. |
| 25 | [Folders All the Way Down](025-self-referencing-foreign-key/README.md) | A self-referencing foreign key (parent_id REFERENCES the same table) models a tree in one table. |
| 26 | [The Junction Table Social Club](026-many-to-many-junction/README.md) | A many-to-many relationship is modeled with a junction table holding two foreign keys. |
| 27 | [Index the Column You Actually Query](027-index-on-foreign-key/README.md) | CREATE INDEX on a foreign key column turns per-folder bookmark lookups from scans into seeks. |
| 28 | [Composite Index: Order Is the Whole Point](028-composite-index-column-order/README.md) | A composite index (a, b) serves queries filtering on a, or on a then b, but not on b alone. |
| 29 | [Unique Index, Second Opinion](029-unique-index-vs-constraint/README.md) | CREATE UNIQUE INDEX enforces uniqueness like a UNIQUE constraint and can cover expressions or column combinations. |
| 30 | [Index Only the Rows You Care About](030-partial-index/README.md) | A partial index (CREATE INDEX ... WHERE) indexes only rows matching a predicate, staying small and fast. |
| 31 | [Index by Expression, Not by Hope](031-expression-index/README.md) | CREATE INDEX on an expression like lower(title) lets case-insensitive searches use an index. |
| 32 | [Reading the Planner's Mind](032-explain-query-plan/README.md) | EXPLAIN QUERY PLAN shows whether SQLite scans a table or searches an index, and what it sorts. |
| 33 | [Teach the Planner Some Statistics](033-analyze-and-planner-stats/README.md) | ANALYZE collects table statistics into sqlite_stat1 so the query planner can choose better indexes. |
| 34 | [A View Is a Query with a Name](034-views-basics/README.md) | CREATE VIEW stores a named query that behaves like a read-only table. |
| 35 | [Hide the Four-Table Join](035-view-hides-a-join/README.md) | A view can hide a multi-table JOIN behind one simple name for consumers. |
| 36 | [Different Windows for Different Audiences](036-views-for-audiences/README.md) | CREATE VIEW with a WHERE that filters rows gives different audiences different slices of one table (row-level filtering by convention). |
| 37 | [The Audit Trigger That Never Sleeps](037-trigger-after-insert-audit/README.md) | An AFTER INSERT trigger runs automatically after each insert, perfect for writing an audit log. |
| 38 | [updated_at, Stamped Automatically](038-trigger-before-update-timestamp/README.md) | A BEFORE UPDATE trigger can maintain a column, e.g. stamping updated_at on every change. |
| 39 | [No Deleting the Locked Folder](039-trigger-guard-raise-abort/README.md) | RAISE(ABORT, 'message') inside a trigger vetoes the statement that fired the trigger. |
| 40 | [Make the View Writable](040-instead-of-triggers-on-views/README.md) | INSTEAD OF triggers make a view insertable/updatable/deletable by translating view operations into base-table writes. |
| 41 | [Savepoints: Undo, But Only a Bit](041-savepoints/README.md) | SAVEPOINT and RELEASE / ROLLBACK TO create named partial-rollback points inside one transaction. |
| 42 | [Two Wallets, One Transaction](042-transaction-atomic-transfer/README.md) | A transaction makes a multi-statement change atomic: every statement commits or none do. |
| 43 | [Locked Out, Politely Waiting](043-begin-immediate-busy-timeout/README.md) | BEGIN IMMEDIATE takes the write lock up front, and PRAGMA busy_timeout makes a blocked writer wait instead of failing instantly. |
| 44 | [The Lock Upgrade Trap](044-deferred-vs-immediate-read-then-write/README.md) | A deferred transaction that reads then writes can hit SQLITE_BUSY at upgrade time; choosing the transaction mode deliberately avoids it. |
| 45 | [Import It Twice, Keep It Once](045-upsert-do-nothing/README.md) | INSERT ... ON CONFLICT DO NOTHING silently skips rows that would violate a unique constraint. |
| 46 | [Refresh the Title, Keep the Count](046-upsert-excluded-conditional/README.md) | ON CONFLICT(col) DO UPDATE SET col = excluded.col refreshes specified columns from the would-be-inserted row. |
| 47 | [REPLACE the Row, Lose the Counters](047-insert-or-replace-vs-ignore/README.md) | INSERT OR REPLACE deletes the conflicting row and inserts a fresh one, while INSERT OR IGNORE skips it — with very different side effects. |
| 48 | [Top Three per Folder](048-window-row-number/README.md) | ROW_NUMBER() OVER (PARTITION BY ... ORDER BY ...) numbers rows within each group in a chosen order. |
| 49 | [Gold, Gold, Silver — or Bronze?](049-window-rank-dense-rank/README.md) | RANK() leaves gaps after ties while DENSE_RANK() does not; both rank rows within partitions. |
| 50 | [The Running Total](050-window-running-total/README.md) | SUM(x) OVER (PARTITION BY ... ORDER BY ...) computes a running total that resets per partition. |
| 51 | [Yesterday Versus Today](051-window-lag-lead/README.md) | LAG() and LEAD() OVER read a column from the previous or next row in the window order. |
| 52 | [Seven-Day Moving Average](052-window-frames-moving-average/README.md) | A window frame (ROWS BETWEEN ... AND ...) controls exactly which rows an OVER aggregate can see. |
| 53 | [CTEs: Subqueries with Names](053-cte-basics/README.md) | WITH name AS (SELECT ...) names a subquery so the main query reads top-down like a story. |
| 54 | [Recursion, Warmed Up with Numbers](054-recursive-cte-numbers/README.md) | WITH RECURSIVE generates rows by repeatedly applying a step query until it produces nothing new. |
| 55 | [HAVING: Filter After the Party](055-group-by-having/README.md) | GROUP BY with HAVING filters groups after aggregation, unlike WHERE which filters rows before it. |
| 56 | [Subqueries and the Empty Folder](056-subqueries-and-exists/README.md) | A scalar subquery returns one value usable anywhere a value goes; EXISTS tests for any matching row. |
| 57 | [CASE: Labels Computed in SQL](057-case-expressions/README.md) | CASE WHEN ... THEN ... ELSE ... END computes a value per row inside any SELECT. |
| 58 | [COALESCE and the Vanishing NULLs](058-coalesce-nullif-null-handling/README.md) | COALESCE returns the first non-NULL argument; NULLIF(a, b) returns NULL when a equals b. |
| 59 | [String Surgery on URLs](059-string-functions/README.md) | SQLite string functions: substr, instr, length, replace, trim, upper/lower and || concatenation. |
| 60 | [Dates, Windows and Buckets](060-date-time-functions/README.md) | SQLite date functions: date(), datetime(), julianday(), strftime() and date modifiers like '-7 days'. |
| 61 | [When '10' Sorts Before '9'](061-cast-and-affinity-pitfalls/README.md) | CAST(x AS type) converts storage class explicitly; comparing across types without it follows affinity rules that surprise. |
| 62 | [LIKE It or GLOB It](062-like-vs-glob/README.md) | LIKE is case-insensitive for ASCII and uses % and _ wildcards; GLOB is case-sensitive and uses * and ?. |
| 63 | [Paging Without the Déjà Vu](063-keyset-pagination/README.md) | Keyset pagination (WHERE id > last_seen ORDER BY id LIMIT n) pages stably without OFFSET's drift and cost. |
| 64 | [Your First FTS5 Table](064-fts5-create-virtual-table/README.md) | CREATE VIRTUAL TABLE ... USING fts5(columns) builds a full-text index over text columns. |
| 65 | [MATCH Me If You Can](065-fts5-match-syntax/README.md) | FTS5 MATCH supports phrases in quotes, prefix terms with *, boolean AND/OR/NOT and column filters. |
| 66 | [bm25: Ranking That Respects Obsession](066-fts5-bm25-ranking/README.md) | bm25(fts_table) ranks FTS5 matches by relevance, best (most negative in SQLite's convention aside) matches first when ordered ascending. |
| 67 | [FTS Without the Double Entry](067-fts5-external-content-sync/README.md) | An external-content FTS5 table (content='bookmarks') plus sync triggers keeps search in step with a normal table without duplicating text. |
| 68 | [Snippets with the Good Bit Bolded](068-fts5-highlight-snippet/README.md) | highlight() and snippet() mark up matched terms and extract the surrounding passage from FTS5 results. |
| 69 | [Digging Values out of JSON](069-json1-extract/README.md) | json_extract(data, '$.path') reads values out of a JSON document stored in a TEXT column. |
| 70 | [Editing JSON in Place](070-json1-modify-and-build/README.md) | json_set, json_insert and json_remove modify JSON documents in place; json_object and json_array build them. |
| 71 | [Explode JSON into Rows](071-json1-each-tree/README.md) | json_each() and json_tree() are table-valued functions that explode JSON arrays/objects into rows you can JOIN and aggregate. |
| 72 | [Promote a JSON Field to a Real Column](072-json-generated-column-index/README.md) | A generated column can extract a JSON field (json_extract) and be indexed, turning blob data into a fast queryable column. |
| 73 | [WAL: Readers and Writers, Coexisting](073-wal-mode-enable/README.md) | PRAGMA journal_mode = WAL lets readers and one writer proceed concurrently, storing changes in a -wal sidecar file. |
| 74 | [Checkpoint: Fold the WAL Away](074-wal-checkpoint/README.md) | PRAGMA wal_checkpoint(TRUNCATE) folds the -wal file back into the main database and shrinks it. |
| 75 | [Stamp the Schema Version](075-pragmas-user-version/README.md) | PRAGMA user_version stores an integer schema version in the database header for your own migration logic. |
| 76 | [Back Up Like You Mean It](076-cli-backup-dot-backup/README.md) | The sqlite3 CLI .backup command copies a live database safely, respecting WAL and open transactions. |
| 77 | [Dump It, Restore It, Diff It](077-cli-dump-and-restore/README.md) | .dump writes the whole database as SQL text; feeding that file to a fresh database restores it. |
| 78 | [Dot Commands and CSV Round Trips](078-cli-dot-commands-csv/README.md) | CLI dot-commands (.mode, .headers, .import, .output) control formatting and move CSV data in and out. |
| 79 | [rust, Rust, RUST — One Tag](079-collate-nocase/README.md) | COLLATE NOCASE makes comparisons and UNIQUE checks case-insensitive for a column or a single expression. |
| 80 | [RETURNING: No Second Query Needed](080-returning-clause/README.md) | RETURNING returns rows affected by INSERT/UPDATE/DELETE in the same statement, e.g. the new row's id. |
| 81 | [STRICT Tables, Strict Types](081-strict-tables/README.md) | STRICT tables enforce real column types (INT, TEXT, REAL, BLOB, ANY) instead of affinity's anything-goes. |
| 82 | [Columns That Compute Themselves](082-generated-columns/README.md) | Generated columns (GENERATED ALWAYS AS (expr) VIRTUAL or STORED) derive values from other columns automatically. |
| 83 | [One Table to Hold the Whole Tree](083-bookmark-tree-schema/README.md) | Modeling a bookmark tree in SQL: one nodes table with id, parent_id (self-FK), kind (folder/link), title, url, sort_order. |
| 84 | [Print the Tree, Indented](084-recursive-cte-tree-listing/README.md) | A recursive CTE over parent_id walks a tree top-down, computing depth for indentation. |
| 85 | [Breadcrumb: You Are Here](085-recursive-cte-breadcrumb/README.md) | A recursive CTE walking parent pointers upward builds a node's breadcrumb path (root / ... / node). |
| 86 | [Count Everything in the Subtree](086-recursive-cte-subtree-counts/README.md) | A recursive CTE collecting a subtree lets you count or aggregate all descendants of a folder. |
| 87 | [Move a Folder Without Eating Itself](087-move-subtree-cycle-check/README.md) | Moving a subtree means updating one parent_id — but first proving the target is not inside the moving subtree (cycle check). |
| 88 | [Stage the JSON, Shred the JSON](088-import-json-staging-shred/README.md) | Importing a JSON file into SQLite starts by staging the raw text, then shredding it with json_each/json_tree into rows. |
| 89 | [The Migration, in One Transaction](089-import-json-normalise-transaction/README.md) | A migration transaction shreds staged JSON into normalized tables (nodes + tags + junction) atomically, reusing upserts for idempotency. |
| 90 | [Verify Before You Trust](090-verify-the-migration/README.md) | Migration verification compares counts and spot-checks between source JSON and target tables before the staging data is dropped. |
| 91 | [Health Checks for a Database File](091-integrity-and-fk-check/README.md) | PRAGMA integrity_check and foreign_key_check audit a database file for corruption and orphan rows. |
| 92 | [VACUUM INTO a Tidy Copy](092-vacuum-into/README.md) | VACUUM INTO 'file.db' writes a clean, defragmented copy of the database in one command. |
| 93 | [Migrations That Know Their Place](093-migration-runner-user-version/README.md) | A user_version-driven migration runner applies numbered schema changes in order, each in its own transaction. |
| 94 | [Slow Query Detective](094-slow-query-detective/README.md) | Optimization workflow: reproduce a slow query, read EXPLAIN QUERY PLAN, add the index the plan asks for, re-measure. |
| 95 | [Delete Nothing (Softly)](095-soft-delete-pattern/README.md) | Soft delete via a deleted_at timestamp plus a partial index and a view keeps deleted rows recoverable but invisible. |
| 96 | [A Settings Table for Site Config](096-settings-table-pattern/README.md) | A settings/key-value table with typed access via json_extract or per-key rows is SQLite's standard config store pattern. |
| 97 | [Capstone: The Whole Bookmark Store Schema](097-capstone-bookmark-schema/README.md) | Capstone schema design: combine folders tree, bookmarks, tags, settings and FTS into one coherent database file. |
| 98 | [Capstone: Search with Rank, Tags and Scope](098-capstone-bookmark-search/README.md) | Capstone search: one query surface combining FTS5 ranking, tag filtering and folder scoping over the bookmark tree. |
| 99 | [Capstone: The Nested Import](099-capstone-nested-json-import/README.md) | Capstone migration: import a nested JSON bookmark export (folders containing folders containing links) into the tree schema. |
| 100 | [Capstone: The Backup Drill](100-capstone-backup-restore-drill/README.md) | Capstone operations: a documented backup, restore and health-check routine for a production SQLite bookmark database. |


