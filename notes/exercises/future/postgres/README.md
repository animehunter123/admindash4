
# PostgreSQL — Future Extra (Continued)

Ninety more hint-only PostgreSQL exercises: rich types (JSONB, arrays, enums, timestamptz), constraints and indexes, upserts, CTEs and recursive tree queries, window functions, transactions and roles, psql and backup workflows, full-text search, LISTEN/NOTIFY, and modeling admindash's own data in Postgres.

Hint-only exercises — no solutions are included. Work in learning order.

| # | Exercise | Concept |
|---|----------|---------|
| 1 | [Connect and Roles (PostgreSQL)](001-connect-and-roles/README.md) | psql connects as a role; least-privilege roles per app are the norm. |
| 2 | [Create a Table (Postgres) (PostgreSQL)](002-create-table-pg/README.md) | SERIAL/IDENTITY, timestamptz and defaults are Postgres staples. |
| 3 | [Insert with RETURNING (PostgreSQL)](003-insert-returning-pg/README.md) | RETURNING returns inserted/updated rows without a second query. |
| 4 | [Joins (Postgres) (PostgreSQL)](004-joins-pg/README.md) | INNER vs LEFT JOIN decides whether unmatched rows appear. |
| 5 | [Indexes (Postgres) (PostgreSQL)](005-indexes-pg/README.md) | B-tree is default; GIN suits JSONB/arrays/full-text. |
| 6 | [JSONB Intro (PostgreSQL)](006-jsonb-intro/README.md) | JSONB stores queryable JSON; ->, ->> and @> are the core operators. |
| 7 | [Transactions and Isolation (PostgreSQL)](007-transactions-pg/README.md) | Postgres defaults to Read Committed; anomalies depend on isolation level. |
| 8 | [Upsert (Postgres) (PostgreSQL)](008-upsert-pg/README.md) | INSERT ... ON CONFLICT mirrors SQLite's but with Postgres syntax details. |
| 9 | [Window Functions Intro (PostgreSQL)](009-window-functions-intro/README.md) | row_number()/rank() OVER (PARTITION BY ...) compute per-group rankings. |
| 10 | [EXPLAIN ANALYZE (PostgreSQL)](010-explain-analyze/README.md) | EXPLAIN ANALYZE runs the query and shows the real plan and timings. |
| 11 | [Building JSONB Souvenirs](011-jsonb-build-objects/README.md) | jsonb_build_object() and jsonb_build_array() construct JSONB values from SQL expressions. |
| 12 | [Treasure Hunt with #>](012-jsonb-extract-paths/README.md) | The #> and #>> operators extract a nested JSONB value (as jsonb or text) by an array path. |
| 13 | [Does the Dragon Contain It?](013-jsonb-containment-queries/README.md) | The @> containment operator tests whether one JSONB value contains another, and is GIN-indexable. |
| 14 | [jsonb_set: Renaming the Potion](014-jsonb-set-update/README.md) | jsonb_set(target, path, new_value) returns a copy of a JSONB value with one path replaced or created. |
| 15 | [Arrays in a Lunchbox](015-arrays-basics-pg/README.md) | Postgres arrays are typed columns like text[]; elements are read with 1-based subscripts and array literals. |
| 16 | [ANY Snack Will Do](016-array-operators-any-all/README.md) | = ANY(array) tests membership; @> and && test array containment and overlap. |
| 17 | [Unnest the Picnic](017-array-agg-unnest/README.md) | unnest() explodes an array into rows; array_agg() folds rows back into an array. |
| 18 | [Ticket Status, Enum Style](018-enums-create-type/README.md) | CREATE TYPE ... AS ENUM defines an ordered set of allowed labels stored efficiently as a custom type. |
| 19 | [Adding 'Reopened' Without Tears](019-enums-alter-add-value/README.md) | ALTER TYPE ... ADD VALUE appends an enum label; historically it could not run inside a transaction block. |
| 20 | [now() and the Timezone Tango](020-timestamptz-now-defaults/README.md) | timestamptz stores an instant and displays it per session timezone; now() is the transaction start time. |
| 21 | [Deadline Maths with Intervals](021-intervals-date-arithmetic/README.md) | Adding an interval to a timestamptz does calendar-aware date arithmetic; age() measures the gap between two instants. |
| 22 | [Bucketing Signups by Month](022-date-trunc-buckets/README.md) | date_trunc('month', ts) floors a timestamp to the start of its bucket for grouping time series. |
| 23 | [UUIDs for the Invite List](023-uuid-primary-keys/README.md) | gen_random_uuid() (built in since PG13) generates UUID primary keys that are safe to mint anywhere. |
| 24 | [Money Without Float Regret](024-numeric-money-rounding/README.md) | numeric(p,s) stores exact decimals; float types accumulate rounding error and are wrong for money. |
| 25 | [CHECK: No Negative Cookies](025-constraints-check-domain/README.md) | CHECK constraints reject rows violating a boolean expression, at insert and update time. |
| 26 | [Cascade: The Vanishing Shelf](026-foreign-keys-cascade/README.md) | FOREIGN KEY ... ON DELETE CASCADE removes child rows automatically when their parent is deleted. |
| 27 | [Unique Emails and the NULL Loophole](027-unique-constraints-nulls/README.md) | UNIQUE treats NULLs as distinct by default, so multiple NULLs pass; NULLS NOT DISTINCT (PG15+) closes the loophole. |
| 28 | [Two Keys Are Better Than One](028-composite-primary-key/README.md) | A composite primary key enforces uniqueness over a column combination, classic for join tables. |
| 29 | [Generated: Full Name, Free Maths](029-generated-columns-pg/README.md) | GENERATED ALWAYS AS (...) STORED computes a column from other columns and keeps it updated automatically. |
| 30 | [Only One Featured Post](030-partial-unique-index/README.md) | A partial unique index enforces uniqueness only over rows matching its WHERE predicate. |
| 31 | [Two-Column Treasure Map](031-btree-multicolumn-index/README.md) | A multicolumn B-tree index serves queries filtering on its leftmost prefix, in declared column order. |
| 32 | [Indexing lower(email)](032-expression-index-lower/README.md) | An expression index indexes a computed value, so queries must use the same expression to match it. |
| 33 | [GIN for the Hoard](033-gin-index-jsonb/README.md) | A GIN index on a JSONB column accelerates @> containment and key-existence queries. |
| 34 | [GIN Meets the Tag Array](034-gin-index-arrays-tags/README.md) | GIN also indexes array columns, accelerating @>, && and ANY-style membership lookups. |
| 35 | [INCLUDE: The Covering Trick](035-covering-index-include/README.md) | INCLUDE adds payload columns to an index so queries can be answered index-only without heap visits. |
| 36 | [REINDEX Spring Cleaning](036-index-maintenance-reindex/README.md) | REINDEX rebuilds a bloated or corrupted index; CREATE INDEX CONCURRENTLY builds without locking writes. |
| 37 | [ON CONFLICT DO NOTHING](037-upsert-do-nothing/README.md) | INSERT ... ON CONFLICT DO NOTHING skips rows that would violate a unique constraint instead of erroring. |
| 38 | [EXCLUDED: The Newcomer's Values](038-upsert-do-update-excluded/README.md) | ON CONFLICT DO UPDATE SET uses the special EXCLUDED pseudo-row to reference the would-be-inserted values. |
| 39 | [Inserted or Updated? Ask xmax](039-upsert-returning-xmax/README.md) | RETURNING with (xmax = 0) distinguishes freshly inserted rows from upsert-updated rows. |
| 40 | [Bulk Upsert from Another Table](040-upsert-bulk-from-select/README.md) | INSERT INTO ... SELECT ... ON CONFLICT merges a whole staging table in one set-based statement. |
| 41 | [WITH: Name It, Reuse It](041-cte-basics-refactor/README.md) | A common table expression names a subquery so the main query reads top-down and can reference it once, clearly. |
| 42 | [The CTE That Moves Rows](042-cte-data-modifying/README.md) | Data-modifying CTEs run INSERT/UPDATE/DELETE inside WITH and can RETURNING rows into the main query. |
| 43 | [Walking the Bookmark Tree](043-recursive-cte-tree-depth/README.md) | A recursive CTE has an anchor member and a recursive member joined by UNION ALL, walking parent_id links level by level. |
| 44 | [Breadcrumbs Down the Tree](044-recursive-cte-breadcrumb/README.md) | Recursive CTEs can accumulate a path string (or array) as they descend, producing breadcrumbs per node. |
| 45 | [How Big Is This Subtree?](045-recursive-cte-subtree-rollup/README.md) | Walking a tree downward from one node, then aggregating, gives subtree sizes and rollups. |
| 46 | [Loop Insurance for Trees](046-recursive-cte-cycle-guard/README.md) | Recursive CTEs loop forever on cyclic data unless guarded with a path check or the built-in CYCLE clause (PG14+). |
| 47 | [The Org Chart Ladder](047-recursive-cte-org-chart/README.md) | The same recursive pattern walks any self-referencing hierarchy, e.g. employees and managers. |
| 48 | [MATERIALIZED: Pinning the Plan](048-cte-materialized-hint/README.md) | AS MATERIALIZED / AS NOT MATERIALIZED hint whether a CTE is computed once and stored, or inlined into the main query. |
| 49 | [Top Two per Category](049-window-row-number-top-n/README.md) | row_number() OVER (PARTITION BY x ORDER BY y) numbers rows within each group, enabling top-N-per-group. |
| 50 | [Rank, Dense Rank, Photo Finish](050-window-rank-ties/README.md) | rank() skips numbers after ties; dense_rank() does not; row_number() never ties. |
| 51 | [Yesterday's Weather, Tomorrow's Too](051-window-lag-lead/README.md) | lag()/lead() read a value from the previous/next row in the window without a self-join. |
| 52 | [The Running Total Piggy Bank](052-window-running-total/README.md) | SUM(x) OVER (ORDER BY ...) with the default frame gives a cumulative running total. |
| 53 | [Quartiles for the Class](053-window-ntile-quartiles/README.md) | ntile(n) splits ordered rows into n near-equal buckets numbered 1..n. |
| 54 | [First and Last in Frame](054-window-first-value-frame/README.md) | first_value()/last_value() read frame edges; last_value needs an explicit frame to mean 'last of the partition'. |
| 55 | [Savepoints: Undo Pockets](055-transactions-savepoints/README.md) | SAVEPOINT marks a spot inside a transaction; ROLLBACK TO SAVEPOINT undoes later work without aborting everything. |
| 56 | [Read Committed Surprises](056-isolation-read-committed/README.md) | Under Read Committed each statement sees a fresh snapshot, so non-repeatable reads can happen mid-transaction. |
| 57 | [Repeatable Read Time Capsule](057-isolation-repeatable-read/README.md) | REPEATABLE READ pins one snapshot for the whole transaction; conflicting concurrent updates raise a serialization error. |
| 58 | [FOR UPDATE: One Cashier Only](058-select-for-update-locking/README.md) | SELECT ... FOR UPDATE locks selected rows until the transaction ends, serializing competing updaters. |
| 59 | [Advisory Locks: The Polite Queue](059-advisory-locks-intro/README.md) | pg_advisory_lock(key) takes a cooperative application-defined lock unrelated to any table row. |
| 60 | [Roles for the Whole Crew](060-roles-create-login/README.md) | CREATE ROLE ... LOGIN defines who can connect; roles can also be groups that other roles inherit from. |
| 61 | [GRANT Only What's Needed](061-grants-least-privilege/README.md) | GRANT/REVOKE control table, schema and database privileges per role; USAGE on a schema gates everything inside it. |
| 62 | [Row-Level Security: My Bookmarks Only](062-row-level-security-intro/README.md) | RLS policies filter rows per role/user automatically once ALTER TABLE ... ENABLE ROW LEVEL SECURITY is set. |
| 63 | [Future Tables, Pre-Granted](063-default-privileges/README.md) | ALTER DEFAULT PRIVILEGES sets grants applied automatically to objects created later in a schema. |
| 64 | [psql Detective Kit](064-psql-meta-commands/README.md) | Backslash meta-commands (\d, \dt, \l, \du, \timing) inspect the server without writing SQL. |
| 65 | [\copy: CSV In, CSV Out](065-psql-copy-csv/README.md) | \copy moves CSV between local files and tables client-side, unlike server-side COPY which uses server paths. |
| 66 | [\set: psql's Own Variables](066-psql-variables-set/README.md) | psql variables set with \set are substituted as :'name' (quoted) or :name (raw) into later commands. |
| 67 | [pg_dump: The Plain Escape Pod](067-pg-dump-plain-restore/README.md) | pg_dump exports a database as SQL text; psql replays it to restore, giving a portable, readable backup. |
| 68 | [Custom Format and pg_restore](068-pg-dump-custom-pgrestore/README.md) | pg_dump -Fc writes a compressed archive that pg_restore can selectively restore from, including single tables. |
| 69 | [Prove the Index Earns Its Keep](069-explain-analyze-index-proof/README.md) | EXPLAIN ANALYZE with BUFFERS shows real row counts, timings and buffer hits so index claims can be verified. |
| 70 | [VACUUM, ANALYZE, Happy Planner](070-vacuum-analyze-stats/README.md) | VACUUM reclaims dead tuples; ANALYZE refreshes planner statistics; autovacuum normally handles both. |
| 71 | [Full-Text: tsvector Meets tsquery](071-fts-tsvector-tsquery/README.md) | to_tsvector() lexes text into a searchable vector; to_tsquery() builds the query; @@ tests the match. |
| 72 | [websearch and ts_rank](072-fts-websearch-rank/README.md) | websearch_to_tsquery() parses Google-style user input safely; ts_rank() orders matches by relevance. |
| 73 | [Indexed Search with Headlines](073-fts-gin-index-headline/README.md) | A GIN index on a stored tsvector column makes FTS fast; ts_headline() returns highlighted matching fragments. |
| 74 | [LISTEN/NOTIFY: Postgres Shouts](074-listen-notify-basics/README.md) | NOTIFY sends a lightweight event on a channel at commit; sessions LISTENing on that channel receive it asynchronously. |
| 75 | [Notify with a Payload, via Trigger](075-listen-notify-payload-trigger/README.md) | NOTIFY channel, 'payload' carries a short string; a trigger with pg_notify() can emit events on row changes automatically. |
| 76 | [Modeling admindash Trees](076-model-trees-adjacency/README.md) | An adjacency-list table (id, parent_id, kind, title, url, position) models both admindash link trees in one table with a tree discriminator. |
| 77 | [Rendering a Tree from Postgres](077-model-trees-recursive-query/README.md) | A recursive CTE over the nodes table returns a whole admindash tree flattened with depth and path, ready to render nested HTML. |
| 78 | [Message Board, Postgres Edition](078-model-posts-board/README.md) | A posts table with author FK, timestamptz timestamps, soft-delete flag and a position column models admindash's board. |
| 79 | [Kanban Boards and Cards](079-model-kanban-boards-cards/README.md) | Multi-board Kanban needs boards, columns and cards tables with fractional or integer ordering per container. |
| 80 | [Users, Roles and Sessions](080-model-users-sessions/README.md) | Application users belong in a table (not Postgres roles); sessions store a token hash with an expiry for login state. |
| 81 | [A Search Index Table for Bookmarks](081-model-search-index-table/README.md) | A denormalized search table (node_id, breadcrumb, tags, tsvector) precomputes what admindash's search needs per bookmark. |
| 82 | [Tags as a Join Table](082-model-tags-many-to-many/README.md) | Many-to-many tags normalize into tags + node_tags tables instead of comma-strings, enabling exact tag queries and renames. |
| 83 | [Idempotent Seed Imports](083-seed-import-idempotent/README.md) | Seeds built from INSERT ... ON CONFLICT DO NOTHING/UPDATE can be re-run safely any number of times. |
| 84 | [An Undo Log in Postgres](084-transactions-undo-log/README.md) | Storing inverse operations (or before-images) in an audit table inside the same transaction makes undo transactional. |
| 85 | [Views: The Dashboard Summary](085-views-dashboard-summary/README.md) | A VIEW stores a query as a virtual table, giving every consumer one agreed definition of a report. |
| 86 | [Materialized Views and REFRESH](086-materialized-view-refresh/README.md) | A MATERIALIZED VIEW caches a query's result; REFRESH (optionally CONCURRENTLY) recomputes it on demand. |
| 87 | [Importing admindash4.json Wholesale](087-jsonb-import-admindash-data/README.md) | A whole JSON document can land in one jsonb row, then be shredded into relational tables with jsonb functions. |
| 88 | [Index Only the Living](088-partial-index-soft-delete/README.md) | A partial index WHERE deleted_at IS NULL keeps indexes small when most queries only touch live rows. |
| 89 | [No Overlapping Bookings](089-check-exclusion-intro/README.md) | An EXCLUDE constraint with range types rejects rows whose ranges overlap for the same resource — beyond what UNIQUE can say. |
| 90 | [Serializable with a Retry Loop](090-serializable-retry-pattern/README.md) | SERIALIZABLE gives the strongest guarantees but aborts some transactions with SQLSTATE 40001, which clients must retry. |
| 91 | [Hash, Merge, Nested Loop](091-explain-join-strategies/README.md) | The planner picks join strategies by table sizes and indexes; EXPLAIN reveals which and why. |
| 92 | [string_agg: Tags on One Line](092-string-agg-grouping/README.md) | string_agg(expr, sep ORDER BY ...) concatenates grouped values into display strings, the text cousin of array_agg. |
| 93 | [DISTINCT ON: Latest per Group](093-distinct-on-latest/README.md) | SELECT DISTINCT ON (key) ... ORDER BY key, time DESC returns the first row per key — Postgres's idiom for latest-per-group. |
| 94 | [Deduping with a Self-Join Delete](094-insert-select-dedupe/README.md) | Duplicates can be removed by keeping one row per natural key (MIN(id)) and deleting the rest via a join or IN subquery. |
| 95 | [Moving a Subtree Safely](095-cte-upsert-tree-move/README.md) | Reparenting a folder is one UPDATE of its parent_id — descendants follow automatically in an adjacency model; a recursive check prevents cycles. |
| 96 | [Board Leaderboard Windows](096-window-board-leaderboard/README.md) | Combining window aggregates with plain aggregates produces per-group leaderboards with share-of-total stats. |
| 97 | [The admindash Search Page Query](097-fts-admindash-search-page/README.md) | Combining websearch FTS over a precomputed index table with tree filters reproduces admindash's scoped search in SQL. |
| 98 | [The Full Restore Drill](098-backup-restore-drill/README.md) | A backup is only real once restored: drill = dump, destroy (a scratch copy!), restore, verify with checksums/counts. |
| 99 | [Deployment Roles, Final Wiring](099-roles-admindash-deployment/README.md) | Production wiring = a migrator role owning DDL, an app role with runtime-only privileges, and default privileges bridging them. |
| 100 | [Capstone: admindash on Postgres](100-capstone-postgres-admindash/README.md) | A complete small schema composes types, constraints, indexes, CTEs, FTS and roles into one coherent design. |


