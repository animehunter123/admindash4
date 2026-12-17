
# SQLx (Rust) — Future Extra

When admindash grows a real database, SQLx is the Rust way in: compile-time-checked queries, connection pools, migrations and transactions for Postgres or SQLite. Exercises 1-10 covered connecting, basic queries, transactions, migrations and in-memory testing; this set goes deeper — the query! family of macros, FromRow mapping, sqlx-cli, pool tuning, error mapping, fixture-based tests, and finally a step-by-step migration of the JSON bookmark store onto sqlx. Hint-only, as always.

Hint-only exercises — no solutions are included. Work in learning order.

| # | Exercise | Concept |
|---|----------|---------|
| 1 | [Connect with a Pool (SQLx (Rust))](001-connect-pool/README.md) | A PgPool/SqlitePool is created once and shared across handlers. |
| 2 | [Query One Row (SQLx (Rust))](002-query-row/README.md) | query_as / query! map a row onto a struct deriving FromRow. |
| 3 | [Query Many Rows (SQLx (Rust))](003-query-many/README.md) | fetch_all collects rows; fetch is a stream for large results. |
| 4 | [Insert and Return the Row (SQLx (Rust))](004-insert-returning/README.md) | INSERT ... RETURNING (Postgres) gives the created row in one round trip. |
| 5 | [Update and Delete (SQLx (Rust))](005-update-delete/README.md) | execute() reports rows_affected — check it instead of assuming success. |
| 6 | [Transactions (SQLx (Rust))](006-transactions/README.md) | begin/commit/rollback make multi-statement changes atomic. |
| 7 | [Migrations (SQLx (Rust))](007-migrations/README.md) | sqlx migrate keeps versioned schema changes in the repo. |
| 8 | [Compile-Time Checked Queries (SQLx (Rust))](008-compile-time-checks/README.md) | query! checks SQL against a live DB or .sqlx offline cache at build time. |
| 9 | [NULL and Option<T> (SQLx (Rust))](009-optional-and-null/README.md) | Nullable columns map to Option<T>; forgetting this fails at decode time. |
| 10 | [Testing with an In-Memory DB (SQLx (Rust))](010-testing-with-sqlite/README.md) | A SQLite in-memory pool makes repository tests fast and isolated. |
| 11 | [Your First query!](011-query-macro-first-steps/README.md) | sqlx::query! runs a literal SQL string and generates an anonymous record struct checked against the database at compile time. |
| 12 | [query_as! Dresses Up](012-query-as-macro-struct/README.md) | sqlx::query_as!(Struct, ...) maps macro-checked query results onto your own named struct. |
| 13 | [One Number to Rule the Count](013-query-scalar-macro/README.md) | sqlx::query_scalar! returns a single column of a single type, checked at compile time. |
| 14 | [Placeholder Ping-Pong](014-macro-bind-placeholders/README.md) | Macro queries bind arguments positionally: $1, $2 in Postgres and ? in SQLite, in argument order. |
| 15 | [The Confident Bang](015-macro-nullable-bang-override/README.md) | In query! output expressions, appending ! to a column expression (col!) tells the macro the value is never NULL, overriding its inference. |
| 16 | [The Humble Question Mark](016-macro-optional-question-override/README.md) | Appending ? to a column expression in a macro query forces the generated field to Option<T> even when the macro infers non-NULL. |
| 17 | [Packing Queries for Offline](017-offline-mode-prepare/README.md) | cargo sqlx prepare records macro query metadata into a .sqlx cache so the crate compiles without a live database (SQLX_OFFLINE=true). |
| 18 | [Two Ways to Convince the Compiler](018-database-url-vs-offline/README.md) | Macro checking uses DATABASE_URL at compile time, or the .sqlx offline cache when SQLX_OFFLINE is set — never the runtime connection string. |
| 19 | [SQL Gets Its Own Room](019-query-file-macro/README.md) | sqlx::query_file! loads the SQL from a separate .sql file at compile time, keeping long queries out of Rust strings. |
| 20 | [The QueryBuilder Buffet](020-query-builder-dynamic-filters/README.md) | sqlx::QueryBuilder assembles SQL at runtime with push, push_bind and build_query_as for conditions you cannot know at compile time. |
| 21 | [When Macros Sit This One Out](021-runtime-query-when-macros-cant/README.md) | sqlx::query / query_as (the non-macro functions) check nothing at compile time and suit dynamic table names or generated SQL. |
| 22 | [Casting to Keep the Macro Happy](022-macro-cast-for-inference/README.md) | Casting expressions in SQL (::type or CAST) steers the type the macro infers for computed columns. |
| 23 | [Teaching sqlx a New Type](023-type-derive-custom-column/README.md) | #[derive(sqlx::Type)] with #[sqlx(type_name = ...)] maps a Rust enum onto a Postgres enum type. |
| 24 | [JSON in a Typed World](024-macro-json-column/README.md) | A JSON/JSONB column maps to serde_json::Value, or to a struct via sqlx's JSON wrapper when the feature is enabled. |
| 25 | [Compiler Error Archaeology](025-reading-macro-errors/README.md) | query! compile errors report the database's own complaint (unknown column, type mismatch) at the macro call site. |
| 26 | [FromRow, At Your Service](026-fromrow-derive-basics/README.md) | #[derive(FromRow)] maps query columns onto struct fields by name for the runtime query_as function. |
| 27 | [The Column With Two Names](027-fromrow-rename-column/README.md) | #[sqlx(rename = "...")] maps one struct field to a differently-named database column. |
| 28 | [rename_all: Diplomatic Relations](028-fromrow-rename-all/README.md) | #[sqlx(rename_all = "camelCase")] on the struct converts all field names to the columns' naming convention at once. |
| 29 | [Flattening the Family Tree](029-fromrow-flatten-nested/README.md) | #[sqlx(flatten)] embeds one FromRow struct inside another, filling its fields from the same row. |
| 30 | [try_from: The Bouncer](030-fromrow-try-from-conversion/README.md) | #[sqlx(try_from = "DbType")] converts a database type into your field type with TryFrom, failing the row on bad values. |
| 31 | [The Skipped Guest](031-fromrow-skip-field/README.md) | #[sqlx(skip)] excludes a field from row mapping and fills it with Default::default(). |
| 32 | [Default: Arriving Fashionably Absent](032-fromrow-default-missing-column/README.md) | #[sqlx(default)] on a field (or struct) substitutes Default::default() when the column is missing from the result. |
| 33 | [Newtypes With Database Manners](033-fromrow-newtype-wrapper/README.md) | A tuple struct wrapping a primitive can derive sqlx::Type (transparent) to act as a distinct column type. |
| 34 | [Reading Rows By Hand](034-fromrow-manual-row-get/README.md) | sqlx::Row's get/try_get read columns by name or index from an untyped row when no struct fits. |
| 35 | [Macro or Derive: Pick Your Fighter](035-fromrow-vs-macro-tradeoff/README.md) | query_as! checks fields at compile time; query_as + FromRow defers checks to runtime but allows dynamic SQL. |
| 36 | [Moving House Atomically](036-tx-move-bookmark-atomic/README.md) | A transaction begun from the pool runs several statements on one connection; commit persists all, rollback discards all. |
| 37 | [The ? Escape Hatch](037-tx-rollback-on-question-mark/README.md) | Returning early with ? from a function holding a transaction rolls it back automatically when the transaction value is dropped. |
| 38 | [Savepoints: Transactions All the Way Down](038-tx-savepoint-nested/README.md) | begin() on an existing transaction creates a savepoint, letting an inner unit roll back without dooming the outer one. |
| 39 | [Isolation: Choosing Your Bubble](039-tx-isolation-levels/README.md) | Transaction isolation levels (Read Committed, Repeatable Read, Serializable) trade concurrency for stronger consistency guarantees. |
| 40 | [Three Tables, One Promise](040-tx-multi-table-bookmark-tags/README.md) | A transaction spanning bookmarks, tags and a join table keeps a many-to-many write consistent. |
| 41 | [The Counter Race](041-tx-counter-race/README.md) | UPDATE ... SET n = n + 1 inside a transaction is atomic per statement, unlike a separate SELECT then UPDATE. |
| 42 | [Retry, But Politely](042-tx-retry-serialization/README.md) | Transient transaction failures (serialization errors, deadlocks) are safe to retry as a whole unit of work. |
| 43 | [Passing the Transaction Baton](043-tx-across-functions/README.md) | Functions can borrow &mut Transaction to compose one atomic operation out of reusable pieces. |
| 44 | [Don't Hold the Door Open](044-tx-long-await-pitfall/README.md) | An open transaction holds a pooled connection (and locks) for its whole lifetime, including across slow awaits. |
| 45 | [The Read-Only Tourist](045-tx-read-only-report/README.md) | A read-only transaction gives several SELECTs one consistent snapshot without taking write locks. |
| 46 | [sqlx-cli Moves In](046-sqlx-cli-first-migration/README.md) | sqlx database create and sqlx migrate add/run drive schema changes from the command line, recorded in a _sqlx_migrations table. |
| 47 | [Migrations While the Kettle Boils](047-migrate-macro-at-startup/README.md) | sqlx::migrate!() embeds migrations into the binary and runs pending ones at startup. |
| 48 | [Up, Down, Up Again](048-migration-reversible-pair/README.md) | Reversible migrations (sqlx migrate add -r) come in up/down pairs so a change can be undone cleanly. |
| 49 | [The Checksum Mystery](049-migration-checksum-mystery/README.md) | Editing an already-applied migration changes its checksum and sqlx refuses to run until the drift is resolved. |
| 50 | [Backfilling Without Tears](050-migration-data-backfill/README.md) | A data migration updates existing rows (separate from pure schema DDL), often batched to avoid one giant lock. |
| 51 | [Migrations Report for Test Duty](051-migration-in-test-setup/README.md) | Tests can run the same embedded migrations against a throwaway database so the schema under test is the real one. |
| 52 | [One Schema, Two Dialects](052-migration-two-backends/README.md) | SQLite and Postgres differ in types and syntax, so multi-backend apps keep separate migration folders per backend. |
| 53 | [The Index That Arrived Late](053-migration-add-index-later/README.md) | Indexes are added by later migrations as access patterns emerge; CREATE INDEX has backend-specific concurrency options. |
| 54 | [Reading the Migration Tea Leaves](054-migration-info-and-status/README.md) | sqlx migrate info reports applied vs pending migrations and surfaces checksum or missing-file problems. |
| 55 | [Seeds Are Not Migrations (But Live Nearby)](055-migration-seed-data/README.md) | Seed data (default users, example bookmarks) belongs in idempotent seed code or a seed migration guarded to run once. |
| 56 | [Pool Options, Knobs and Dials](056-pool-options-tuning/README.md) | PgPoolOptions/SqlitePoolOptions set max_connections, min_connections and timeouts before connecting. |
| 57 | [The Pool Is Full, Please Hold](057-pool-acquire-timeout-error/README.md) | When all connections are busy past acquire_timeout, acquiring fails with sqlx::Error::PoolTimedOut. |
| 58 | [The Lazy Pool](058-pool-lazy-connect/README.md) | connect_lazy builds a pool without opening any connection until the first query actually needs one. |
| 59 | [One Pool for the Whole Tavern](059-pool-in-axum-state/README.md) | An Axum AppState holding a single pool shares it across all handlers via State extraction. |
| 60 | [SQLite Pool, Grown-Up Settings](060-pool-sqlite-options-wal/README.md) | SqliteConnectOptions controls create_if_missing, journal_mode (WAL) and busy_timeout for file databases. |
| 61 | [House Rules on Every Connection](061-pool-after-connect-hook/README.md) | PoolOptions::after_connect runs a callback on each new physical connection to apply per-connection setup. |
| 62 | [Connection Retirement Plan](062-pool-lifetimes-recycling/README.md) | max_lifetime and idle_timeout recycle pooled connections so stale or leaked ones do not accumulate. |
| 63 | [Closing Time at the Pool](063-pool-graceful-close/README.md) | pool.close() stops new acquisitions and waits for outstanding connections to return before shutdown completes. |
| 64 | [Every Test Gets Its Own Pool Party](064-pool-per-test-database/README.md) | #[sqlx::test] creates a dedicated test database per test and runs migrations automatically (Postgres/MySQL). |
| 65 | [Pool Sizing Arithmetic](065-pool-sizing-arithmetic/README.md) | Total database load is instances x pool max_connections, and must stay under the database's own connection limit. |
| 66 | [One Error to Represent Them All](066-error-enum-thiserror/README.md) | A thiserror enum with #[from] sqlx::Error converts repository failures into the app's own error type automatically. |
| 67 | [RowNotFound Walks Into a 404](067-error-row-not-found-404/README.md) | fetch_one on zero rows yields sqlx::Error::RowNotFound, which the app maps to its NotFound/404 outcome. |
| 68 | [Unique Violation, Politely Declined](068-error-unique-violation-409/README.md) | Database errors expose kind() (e.g. ErrorKind::UniqueViolation) via the DatabaseError trait for portable mapping. |
| 69 | [The Orphan Prevention Society](069-error-foreign-key-violation/README.md) | ErrorKind::ForeignKeyViolation signals an insert/update referencing a parent row that does not exist (or a delete that would orphan children). |
| 70 | [anyhow, With Context Breadcrumbs](070-error-anyhow-context/README.md) | anyhow::Context attaches human-readable context to errors as they bubble through application layers. |
| 71 | [Errors That Answer the Phone](071-error-into-response-axum/README.md) | Implementing IntoResponse for AppError turns repository failures into correct HTTP statuses in Axum handlers. |
| 72 | [Decode Errors: The Type Was a Lie](072-error-decode-mismatch/README.md) | Reading a column into the wrong Rust type (or NULL into non-Option) fails at decode time with a ColumnDecode error. |
| 73 | [Transient Errors Get One More Chance](073-error-retry-transient-pool/README.md) | PoolTimedOut and IO errors are often transient; a bounded retry with backoff suits them, unlike constraint violations. |
| 74 | [Named Constraints, Named Errors](074-error-check-constraint-named/README.md) | DatabaseError::constraint() names the violated constraint, letting you map specific rules to specific messages. |
| 75 | [A Tidy Error Module](075-error-result-alias-module/README.md) | A crate-level type alias (pub type Result<T> = Result<T, AppError>) plus conversion impls keeps signatures short and consistent. |
| 76 | [Fixtures: Pre-Cooked Rows](076-test-fixture-sql-files/README.md) | #[sqlx::test(fixtures("..."))] runs named .sql fixture files against the test database before the test body. |
| 77 | [Tests That Clean Up After Themselves](077-test-rollback-isolation/README.md) | Wrapping each test's work in a transaction that is rolled back at the end isolates tests without deletes. |
| 78 | [Bookmark Factories](078-test-builder-helpers/README.md) | Test data builders (functions with sensible defaults and override knobs) keep tests focused on the one field they care about. |
| 79 | [Testing the Database Says No](079-test-constraint-behaviour/README.md) | Repository tests should assert on mapped error kinds, not just happy paths, to lock in constraint behavior. |
| 80 | [Migration Dress Rehearsal](080-test-migrations-from-scratch/README.md) | A test that migrates an empty database and then exercises the schema catches broken migrations before production does. |
| 81 | [The Fast Lane: SQLite Repository Tests](081-test-repository-sqlite-fast/README.md) | Repository functions generic over the backend (or written per-backend) can be tested against in-memory SQLite while production runs Postgres. |
| 82 | [The Fixture Admin](082-test-seed-fixture-admin/README.md) | A shared fixture can seed relational graphs (user -> trees -> bookmarks) in dependency order for handler-level tests. |
| 83 | [Concurrency, Tested Not Hoped](083-test-concurrent-writers/README.md) | Spawning concurrent tasks against one pool in a test verifies transaction and counter logic under real contention. |
| 84 | [Pagination Edge Patrol](084-test-pagination-edges/README.md) | LIMIT/OFFSET repository functions need tests at the boundaries: empty page, partial page, page past the end. |
| 85 | [A Fixture Worth Searching](085-test-search-ranking-fixture/README.md) | Search behavior (matching, ordering) is testable with a small, deliberately adversarial fixture set. |
| 86 | [Designing the Landing Zone](086-json-to-sql-schema-design/README.md) | A JSON tree (trees -> folders -> links, with tag lists) maps to relational tables: trees, nodes with parent_id, tags and a join table. |
| 87 | [Reading the Old World](087-json-read-the-old-world/README.md) | serde structs mirroring the existing JSON file let the importer parse admindash4.json with full type safety. |
| 88 | [Importer, Step One: Trees](088-importer-insert-trees/README.md) | An importer inserts parent entities first and records a mapping from old identifiers to new database ids. |
| 89 | [Importer, Step Two: The Recursive Walk](089-importer-recursive-nodes/README.md) | Inserting a tree of nodes is a recursive (or explicit-stack) walk that inserts a parent before its children to obtain parent ids. |
| 90 | [Importer, Step Three: Tags Without Duplicates](090-importer-tags-dedup/README.md) | Tags are inserted once per distinct name (INSERT ... ON CONFLICT DO NOTHING / select-then-insert) and linked via the join table. |
| 91 | [Importer, Step Four: All or Nothing](091-importer-one-transaction/README.md) | Wrapping the entire import in one transaction makes the migration atomic: the database holds the old world or the new one, never a blend. |
| 92 | [Importer, Step Five: Safe to Run Twice](092-importer-idempotent-rerun/README.md) | Idempotent imports use natural keys with upserts so a re-run converges instead of duplicating. |
| 93 | [Importer, Step Six: Trust, But Count](093-importer-verify-reconciliation/README.md) | A verification pass compares aggregate counts and spot-checks between source JSON and target database. |
| 94 | [The store.rs Seam, Revisited](094-repository-behind-a-trait/README.md) | Defining a Store trait with JSON-file and sqlx implementations lets handlers stay unchanged while the backend swaps. |
| 95 | [The Cutover Switch](095-cutover-config-flag/README.md) | A configuration flag selecting the storage backend at startup enables gradual, reversible cutover. |
| 96 | [Shadow Writes](096-dual-write-shadow/README.md) | During transition, writing to both stores (new writes mirrored) keeps the fallback fresh without trusting the new backend yet. |
| 97 | [The Way Back Machine](097-export-back-to-json/README.md) | Exporting the database back to the original JSON shape proves the new store is a faithful superset and keeps backups portable. |
| 98 | [Handlers Meet the Pool](098-handlers-on-sqlx/README.md) | Axum handlers using State<PgPool> (or the Store trait) replace file reads with queries, keeping response shapes identical. |
| 99 | [Retiring the JSON File](099-retire-the-json-file/README.md) | Final cutover removes the file backend, archives a last export, and leaves the sqlx store as the single source of truth. |
| 100 | [Capstone: admindash Grows a Database](100-capstone-full-migration/README.md) | The full arc: schema, migrations, importer, verification, trait seam, cutover and tests, composed into one deliverable. |


