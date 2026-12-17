
# MongoDB

When admindash grows a real database, MongoDB is the document-shaped candidate: instead of SQL tables with rows and strict columns, you get collections of JSON-like documents that can nest whole bookmark trees inside themselves. For an app whose entire life is currently one big JSON file, that is a seductively small step — this track explores CRUD, filters, update operators, indexes, the aggregation pipeline, and when nesting beats referencing (and when it bites back). Driven from Node with the official mongodb driver. Hint-only, as always.

Hint-only exercises — no solutions are included. Work in learning order.

| # | Exercise | Concept |
|---|----------|---------|
| 1 | [Knocking on Mongo's Door](001-connect-mongoclient/README.md) | MongoClient.connect() opens a connection to a MongoDB server; client.close() releases it when the program ends. |
| 2 | [Collections Appear When Needed](002-databases-and-collections/README.md) | client.db(name) and db.collection(name) are lazy handles — databases and collections are created implicitly on first write. |
| 3 | [One Bookmark, Freshly Minted](003-insert-one-bookmark/README.md) | collection.insertOne(doc) stores a document and returns a result containing the generated insertedId. |
| 4 | [Batch In, and the Ordered Trap](004-insert-many-ordered/README.md) | insertMany(docs, { ordered }) inserts a batch; ordered:true (the default) stops at the first failure, ordered:false keeps going. |
| 5 | [ObjectId: A Tiny Time Machine](005-objectid-anatomy/README.md) | An ObjectId is a 12-byte id whose first 4 bytes are a creation timestamp, so ids roughly sort by creation time. |
| 6 | [findOne: First Come, Only Served](006-find-one-first-match/README.md) | collection.findOne(filter) returns the first matching document, or null when nothing matches. |
| 7 | [Cursors: Documents on a Conveyor Belt](007-find-cursor-toarray/README.md) | collection.find(filter) returns a cursor; toArray() collects it, and for await...of streams it document by document. |
| 8 | [Counting Without Collecting](008-count-documents/README.md) | countDocuments(filter) counts matches exactly; estimatedDocumentCount() uses metadata and is fast but approximate. |
| 9 | [Dot Notation Treasure Hunt](009-filter-nested-dot-notation/README.md) | Filters reach into nested subdocuments with dot-notation keys like 'meta.source'. |
| 10 | [Greater, Lesser, In, Out](010-comparison-operators/README.md) | Comparison operators $gt, $gte, $lt, $lte, $in and $nin build range and set-membership filters. |
| 11 | [And, Or, and the Awkward Nor](011-logical-operators/README.md) | $and, $or, $nor and $not combine filter conditions explicitly. |
| 12 | [Exists? And Is It a String?](012-exists-and-type/README.md) | $exists tests whether a field is present at all; $type tests its BSON type. |
| 13 | [Arrays Match by Containment](013-array-field-matching/README.md) | Equality against an array field matches when the array CONTAINS the value; $all requires several values, $size matches array length. |
| 14 | [$elemMatch: Same Element, Both Conditions](014-elemmatch-one-element/README.md) | $elemMatch requires ONE array element to satisfy all the given conditions together. |
| 15 | [Regex Search, Handle With Care](015-regex-title-search/README.md) | $regex (or a JS RegExp) filters string fields by pattern, with $options for flags like case-insensitivity. |
| 16 | [The Null Family Reunion](016-null-missing-and-undefined/README.md) | Filtering { field: null } matches documents where the field is null OR missing entirely; $exists disambiguates. |
| 17 | [Projections: Packing Light](017-projection-include-fields/README.md) | A projection selects which fields come back: inclusion mode { title: 1 } returns only those fields (plus _id unless excluded). |
| 18 | [Just a Slice of the Tags](018-projection-slice-array/README.md) | The $slice projection operator limits how many elements of an array field are returned. |
| 19 | [Sorting With Tiebreakers](019-sort-multi-key/README.md) | cursor.sort({ field: 1 | -1 }) orders results; multiple keys break ties in order. |
| 20 | [Page Two, Please](020-skip-limit-pagination/README.md) | skip(n).limit(m) implements offset pagination over a sorted cursor. |
| 21 | [Seek Pagination: No Skipping](021-cursor-pagination-seek/README.md) | Filtering on the last seen sort key (_id or a unique field) with $gt pages forward without skip's growing cost. |
| 22 | [Distinct: The Tag Census](022-distinct-values/README.md) | collection.distinct(field, filter) returns the unique values of a field, unwinding arrays into their elements. |
| 23 | [$set: The Surgical Update](023-update-one-set/README.md) | updateOne(filter, { $set: {...} }) changes only the named fields of the first matching document. |
| 24 | [updateMany: The Great Tree Rename](024-update-many-rename-tree/README.md) | updateMany(filter, update) applies the same update to every matching document and reports the totals. |
| 25 | [Deep $set and $setOnInsert](025-set-nested-and-setoninsert/README.md) | $set with dot paths writes nested fields; $setOnInsert applies values only when an upsert inserts a new document. |
| 26 | [$push and $pull: Tag Tug of War](026-push-pull-tags/README.md) | $push appends to an array field; $pull removes elements matching a value or condition. |
| 27 | [$addToSet and $inc: No Duplicates, Just Counts](027-addtoset-and-inc/README.md) | $addToSet appends only if the value is absent; $inc atomically increments a numeric field. |
| 28 | [$unset and $rename: Spring Cleaning](028-unset-and-rename-fields/README.md) | $unset deletes a field from a document; $rename moves a field's value to a new name. |
| 29 | [replaceOne: Total Makeover](029-replace-one-whole-document/README.md) | replaceOne swaps the entire matched document for a new one, preserving only _id. |
| 30 | [Upsert: Insert If Absent, Update If Present](030-upsert-bookmark/README.md) | updateOne(filter, update, { upsert: true }) inserts a document built from filter equalities plus the update when nothing matches. |
| 31 | [findOneAndUpdate: The Receipt](031-findoneandupdate-return/README.md) | findOneAndUpdate applies an update atomically and returns the document before or after, per returnDocument. |
| 32 | [deleteOne, deleteMany, and Regret Management](032-delete-one-and-many/README.md) | deleteOne removes the first match; deleteMany removes all matches; both report deletedCount. |
| 33 | [A Unique Index Stands Guard](033-unique-index-on-url/README.md) | createIndex({ url: 1 }, { unique: true }) makes the database reject duplicate urls with a duplicate-key error. |
| 34 | [Compound and Text Indexes](034-compound-and-text-index/README.md) | A compound index covers ordered field prefixes; a text index enables $text $search full-text queries over string fields. |
| 35 | [explain: Confessions of the Query Planner](035-explain-collscan-vs-ixscan/README.md) | explain('executionStats') reveals whether a query used an index (IXSCAN) or read every document (COLLSCAN), and how many documents it examined. |
| 36 | [TTL Index: Documents That Self-Destruct](036-ttl-index-expiry/README.md) | A TTL index on a date field with expireAfterSeconds deletes documents automatically once they age out. |
| 37 | [An Index That Also Sorts](037-index-for-sorted-query/README.md) | A query whose sort matches an index's field order can read results in order, avoiding an in-memory sort stage. |
| 38 | [Aggregation, Act One: $match and $project](038-pipeline-match-project/README.md) | aggregate() runs a pipeline of stages; $match filters like find, $project reshapes fields like a projection — in sequence. |
| 39 | [$group: Counting by Category](039-group-count-by-tree/README.md) | $group buckets documents by an _id expression and accumulates per-bucket values with operators like $sum. |
| 40 | [$unwind: Exploding the Tag Array](040-unwind-then-group-tags/README.md) | $unwind emits one document per array element, letting $group then count per element. |
| 41 | [$avg, $max, $min: Tree Vital Signs](041-group-accumulators-stats/README.md) | $group accumulators compute statistics per bucket in a single pass. |
| 42 | [$lookup: The Join Arrives](042-lookup-join-collections/README.md) | $lookup performs a left outer join: it embeds matching documents from another collection into an array field. |
| 43 | [$addFields and $bucket: Enrich and Sort Into Bins](043-addfields-and-bucket/README.md) | $addFields adds computed fields without dropping existing ones; $bucket groups values into numeric ranges with counts. |
| 44 | [$facet: Many Pipelines, One Trip](044-facet-dashboard/README.md) | $facet runs several sub-pipelines over the same input and returns all their results in one document. |
| 45 | [Top Clicked, Pipeline Style](045-pipeline-sort-limit-top-clicked/README.md) | Combining $match, $sort and $limit in a pipeline reproduces (and extends) cursor sorting with stage-level control. |
| 46 | [Design One: The Whole Tree in One Document](046-nested-tree-one-document/README.md) | Embedding stores a bookmark tree as one document with nested folder/link arrays — one fetch renders the whole navbar. |
| 47 | [Design Two: References and Consequences](047-references-two-collections/README.md) | Normalizing into trees + nodes collections with parentId references trades single-fetch reads for flexible, unbounded growth. |
| 48 | [The Great Bookmark Tree Verdict](048-nested-vs-references-verdict/README.md) | Choosing embed vs reference depends on access patterns: read shape, growth bounds, update granularity and duplication tolerance. |
| 49 | [Transactions: Two Documents, One Promise](049-transactions-multi-document/README.md) | Multi-document transactions run through a ClientSession: startSession, session.withTransaction, passing { session } to each operation. |
| 50 | [Capstone: admindash's JSON, Mongo-Shaped](050-capstone-json-store-to-mongo/README.md) | The full arc: import the JSON bookmark store into MongoDB with a chosen schema design, indexes and a verification pass. |
| 51 | [One Aggregation, Three Answers](051-aggregation-facet/README.md) | $facet runs several independent aggregation sub-pipelines over the same input documents in one stage. |
| 52 | [Every Descendant, One Query](052-graphlookup-descendants/README.md) | $graphLookup recursively follows a pointer field (parentId) to collect a document's descendants in a tree. |
| 53 | [Breadcrumb from the Ancestors](053-graphlookup-ancestors-breadcrumb/README.md) | $graphLookup with the pointer direction reversed (start at parentId, connect _id to parentId) collects a document's ancestors. |
| 54 | [Prune the Walk](054-graphlookup-prune-and-depth/README.md) | $graphLookup options maxDepth and restrictSearchWithMatch prune the recursive walk as it goes. |
| 55 | [Top Three per Folder, Joined](055-lookup-pipeline-top-n/README.md) | $lookup with let and a sub-pipeline performs correlated joins with conditions beyond simple equality. |
| 56 | [Unwind the Tag Cloud](056-unwind-group-tag-cloud/README.md) | $unwind explodes an array field into one document per element; grouping afterwards rebuilds summaries. |
| 57 | [Buckets of Visits](057-bucket-histograms/README.md) | $bucket groups documents into fixed numeric ranges; $bucketAuto lets Mongo choose the boundaries. |
| 58 | [Window Functions, Mongo Style](058-set-window-fields/README.md) | $setWindowFields computes ranking and running values over partitions without collapsing documents (Mongo's window functions). |
| 59 | [Rollups That Refresh Themselves](059-merge-and-out-rollups/README.md) | $merge writes aggregation results into a collection, updating matching documents or inserting new ones; $out replaces a collection wholesale. |
| 60 | [The Collection That Talks Back](060-change-streams-watch/README.md) | collection.watch() (change streams) emits events for inserts, updates and deletes on a collection. |
| 61 | [Resume Where You Left Off](061-change-streams-filter-resume/README.md) | Change stream options filter events (pipeline as first watch argument) and resumeToken lets a stream resume after a disconnect. |
| 62 | [Updates with the Full Picture](062-change-streams-update-lookup/README.md) | The fullDocument: 'updateLookup' option makes update events carry the document's post-update state. |
| 63 | [One Node Is a Replica Set Too](063-replica-set-intro/README.md) | A replica set is a group of mongod nodes sharing an oplog; one primary takes writes, secondaries replicate and can serve reads. |
| 64 | [Let the Secondaries Help](064-read-preference/README.md) | Read preference (primary, secondary, nearest, …) chooses which replica set members serve a query. |
| 65 | [Majority Rules](065-write-and-read-concern/README.md) | Write concern { w: 'majority', j: true } waits until most nodes have the write (journaled) before acknowledging it. |
| 66 | [Pick a Shard Key, Defend It](066-sharding-shard-key-choice/README.md) | Sharding partitions a collection across shards by a shard key; the choice of key decides distribution and query routing. |
| 67 | [Hashed Versus Ranged](067-sharding-hashed-vs-ranged/README.md) | Ranged shard keys split data into chunks by value ranges; hashed shard keys hash the key first for even spread at the cost of range queries. |
| 68 | [The $jsonSchema Bouncer](068-schema-validation-jsonschema/README.md) | $jsonSchema validation in a validator rejects documents that violate required fields, types or patterns on insert/update. |
| 69 | [Validation, Rolled Out Gently](069-validation-levels-and-actions/README.md) | validationLevel and validationAction control which operations get checked and whether violations error or just warn. |
| 70 | [Links That Self-Destruct](070-ttl-indexes-expiring-docs/README.md) | A TTL index (expireAfterSeconds) automatically deletes documents whose date field ages past the limit. |
| 71 | [Only the Temporary Ones Expire](071-ttl-partial-expiry/README.md) | A partial TTL or filtered expiry: expireAfterSeconds on a date field combined with a partialFilterExpression limits TTL to matching documents. |
| 72 | [Text Search, Mongo Style](072-text-index-search/README.md) | A text index plus the $text query operator performs stemmed, language-aware full-text search over string fields. |
| 73 | [Rank by textScore](073-text-search-scoring/README.md) | The textScore projection exposes a text search's relevance score so results can be sorted best-first. |
| 74 | [explain(): The Truth Serum](074-explain-execution-stats/README.md) | explain('executionStats') reveals the winning plan, indexes used, documents examined versus returned — the performance truth serum. |
| 75 | [Covered Queries and Forced Plans](075-explain-covered-and-hint/README.md) | Covered queries, index intersection aside, the planner picks a winning plan and caches it; hint() can force an index for comparison. |
| 76 | [GridFS: Files Bigger Than Documents](076-gridfs-concepts/README.md) | GridFS stores large files as two collections — fs.files (metadata) and fs.chunks (~255KB binary chunks) — for files over the 16MB document limit. |
| 77 | [Stream It, Tag It, Find It](077-gridfs-streams-and-metadata/README.md) | GridFSBucket streams (openUploadStream/openDownloadStream) move file data without buffering whole files in memory. |
| 78 | [Cursors, Not Arrays](078-node-cursors-async-iteration/README.md) | Node driver cursors stream results batch by batch; async iteration (for await) is the idiomatic consumption pattern. |
| 79 | [Five Hundred Operations, One Trip](079-node-bulk-writes/README.md) | bulkWrite executes mixed insert/update/delete operations in one round trip, ordered or unordered. |
| 80 | [Bulk Errors, Mapped Back](080-node-bulk-write-errors/README.md) | Bulk write errors come back as a BulkWriteError carrying writeErrors with per-operation indexes, so partial success is inspectable. |
| 81 | [Both Writes or Neither](081-node-driver-transactions/README.md) | Multi-document transactions in the Node driver run inside session.withTransaction, requiring a replica set. |
| 82 | [One Client to Rule the Pool](082-node-connection-pooling/README.md) | Node driver connection pooling: one MongoClient per app, maxPoolSize tuned, with connection lifecycle events for observability. |
| 83 | [Shape the JSON Before It Lands](083-migrate-json-read-and-shape/README.md) | Migration step one: read a JSON bookmarks file in Node, parse and normalize it (defaults, trimmed strings, Date objects) before any insert. |
| 84 | [Folder Paths Become Parent Pointers](084-migrate-json-tree-parent-refs/README.md) | Migration step two: insert the tree as flat documents with parentId references, resolving folder paths level by level. |
| 85 | [The Whole Tree in One Document](085-migrate-json-tree-embedded/README.md) | Alternative tree model: embed a folder's whole subtree as nested subdocuments in one root document — great reads, sharp limits. |
| 86 | [Run the Migration Twice](086-migrate-idempotent-upserts/README.md) | Idempotent migration: updateOne with upsert keyed by a natural key (url) makes re-running the import a no-op. |
| 87 | [Audit the Migration](087-migrate-verify-counts/README.md) | Migration verification in Mongo: counts, distinct checks and aggregation spot-audits against the source JSON. |
| 88 | [Mini-Project: Faceted Explorer](088-project-faceted-explorer/README.md) | Mini-project: faceted bookmark explorer — $facet over a text search returning page, total and per-tag/per-folder counts. |
| 89 | [Mini-Project: Tag Analytics](089-project-tag-analytics/README.md) | Mini-project: tag analytics dashboard — aggregation computing per-tag totals, recent growth and co-occurrence. |
| 90 | [Mini-Project: The Live Feed](090-project-live-feed/README.md) | Mini-project: live bookmark feed — a change stream pushing new/changed bookmarks to a simple in-memory view with resume support. |
| 91 | [Mini-Project: Share Links That Expire](091-project-expiring-share-links/README.md) | Mini-project: expiring share links service — TTL index plus token lookup, built on exercises 70–71. |
| 92 | [Mini-Project: Tree Explorer API](092-project-tree-explorer/README.md) | Mini-project: tree explorer API — functions for subtree, breadcrumb and subtree counts via $graphLookup. |
| 93 | [Mini-Project: The Validated Import](093-project-validated-import/README.md) | Mini-project: validated import — a $jsonSchema-guarded collection as the migration target, with rejects routed to a dead-letter collection. |
| 94 | [Performance Lab: Prove the Index](094-project-performance-lab/README.md) | Performance lab: find a slow bookmark query with explain, fix it with the right index, prove the improvement in numbers. |
| 95 | [References Versus Embedding: The Decision](095-project-modelling-decision/README.md) | Data modeling capstone: document the reference-vs-embed decision for the bookmark tree with evidence from both builds. |
| 96 | [Dump, Restore, Verify](096-backup-mongodump-restore/README.md) | Backup concepts: mongodump archives a database (BSON + metadata); mongorestore replays it, indexes and validators included or not, your flags decide. |
| 97 | [Capstone: Seed the Whole App](097-capstone-seed-dataset/README.md) | Capstone data build: seed a realistic admindash-shaped dataset — users, folders tree, bookmarks, tags — with relationships intact. |
| 98 | [Capstone: The Five Questions](098-capstone-five-questions/README.md) | Capstone queries: answer the app's five real questions (tree listing, breadcrumb, tag cloud, search, per-folder top 3) in one script. |
| 99 | [Capstone: Migration Rehearsal](099-capstone-migration-rehearsal/README.md) | Capstone migration rehearsal: full JSON-to-Mongo import of a nested admindash export with validation, upserts and audit — the production run, practiced. |
| 100 | [Capstone: The Complete Bookmark Store](100-capstone-mongo-bookmark-store/README.md) | Capstone: the complete Mongo bookmark store — CRUD, tree, search, live feed and expiry in one small Node program. |


