
# Rust

Deep-dive Rust from the middle of The Rust Book onward: lifetimes, smart pointers, concurrency, serde, testing, macros, a taste of unsafe, and mini-projects echoing admindash4's JSON-backed web app. Hint-only, no solutions.

Hint-only exercises — no solutions are included. Work in learning order.

| # | Exercise | Concept |
|---|----------|---------|
| 26 | [Slice and Dice](026-slices-and-str-windows/README.md) | Slices (&[T] and &str) borrow a contiguous run of someone else's data without owning it. |
| 27 | [String, &str, and the Border Crossings](027-string-vs-str-conversions/README.md) | to_string(), .to_owned(), .clone(), as_str(), &String deref coercion, and format! each cross the owned/borrowed border differently. |
| 28 | [The Entry API Bouncer](028-hashmap-entry-api/README.md) | HashMap's entry(key).or_insert_with / and_modify API checks a key once instead of the contains-then-insert double lookup. |
| 29 | [Sorted Shelves and Guest Lists](029-btreemap-and-sets/README.md) | BTreeMap/BTreeSet keep keys sorted on iteration; HashSet gives O(1) membership and set operations like union, intersection, and difference. |
| 30 | [Queues, Drains, and Retains](030-vecdeque-and-vec-tricks/README.md) | VecDeque is a ring-buffer queue with cheap push_front/pop_front; Vec::retain, drain, and dedup reshape a Vec in place. |
| 31 | [Three Flavors of self](031-self-receivers/README.md) | &self borrows, &mut self borrows mutably, and self consumes — the receiver type is a method's ownership contract. |
| 32 | [Clone Is a Confession](032-clone-vs-copy/README.md) | Deriving Clone makes .clone() explicit and potentially expensive; Copy is only for small, plain-data types where duplication is free. |
| 33 | [Deref: The Polite Fiction](033-deref-coercion/README.md) | Implementing Deref lets a wrapper act like its inner type, and deref coercion turns &Box<T>, &String, and &Vec<T> into &T, &str, and &[T] automatically. |
| 34 | [Drop It Like It's Scoped](034-drop-and-raii/README.md) | The Drop trait runs cleanup when a value leaves scope — RAII guards, temp files, and lock releases all hang off it. |
| 35 | [Structs That Borrow](035-lifetimes-in-structs/README.md) | A struct holding references needs lifetime parameters: struct Excerpt<'a> { text: &'a str } promises the excerpt never outlives its source. |
| 36 | [Elision and the 'static Mirage](036-lifetime-elision-and-static/README.md) | Lifetime elision rules cover most function signatures; 'static means owned-or-forever, and T: 'static bounds are about not borrowing short-lived data. |
| 37 | [dyn and the Animal Orchestra](037-trait-objects-dyn/README.md) | Trait objects (Box<dyn Trait>) trade static dispatch for runtime flexibility: one Vec can hold many concrete types behind one trait. |
| 38 | [Where the Bounds Live](038-where-clauses-and-bounds/README.md) | where clauses move heavy trait bounds out of the angle brackets so signatures with several generics stay readable. |
| 39 | [Associated Types: One Right Answer](039-associated-types/README.md) | An associated type (type Item in Iterator) lets each implementor pick exactly one concrete type, unlike a generic parameter which allows many. |
| 40 | [From, Into, and a Pinch of Add](040-from-into-and-operators/README.md) | Implementing From gives you Into for free, and std::ops traits (Add, Mul) let your types use +, *, and friends. |
| 41 | [Display Is for Humans](041-display-vs-debug/README.md) | Display is the user-facing format you implement by hand; Debug is the developer format you usually derive, with {:#?} for pretty-printing. |
| 42 | [Adapter Buffet](042-iterator-adapters-advanced/README.md) | enumerate, zip, chain, windows, chunks, step_by, take_while, and scan transform iterator shapes without collecting intermediate Vecs. |
| 43 | [Build Your Own Iterator](043-implementing-iterator/README.md) | Implementing Iterator means writing one method — next(&mut self) -> Option<Self::Item> — and every adapter comes free. |
| 44 | [Closures in Boxes](044-returning-closures/README.md) | Returning a closure needs impl Fn(...) -> ... in return position or Box<dyn Fn(...)>; each call site gets one concrete hidden type. |
| 45 | [Box Thinks Inside the Box](045-box-recursive-types/README.md) | Box<T> gives a recursive type a known size: enum List { Cons(i32, Box<List>), Nil } compiles where the unboxed version cannot. |
| 46 | [Rc: Many Owners, One Value](046-rc-shared-ownership/README.md) | Rc<T> is a reference-counted pointer for single-threaded shared ownership; the value dies when the last Rc drops. |
| 47 | [RefCell: Borrow Rules at Runtime](047-refcell-interior-mutability/README.md) | RefCell<T> moves borrow checking to runtime via borrow()/borrow_mut() guards, enabling mutation through a shared reference — and panics on rule-breaking instead of not compiling. |
| 48 | [Rc<RefCell<T>>: The Dynamic Duo](048-rc-refcell-combo/README.md) | Rc<RefCell<T>> combines shared ownership with shared mutability — the classic single-threaded graph and tree-with-observers pattern. |
| 49 | [Weak Links Break Cycles](049-weak-refs-and-cycles/README.md) | Rc cycles leak memory because the count never reaches zero; Weak<T> references don't keep values alive and must be upgrade()d, returning Option<Rc<T>>. |
| 50 | [Threads: Spawn, Move, Join](050-threads-spawn-join/README.md) | thread::spawn takes a move closure, returns a JoinHandle, and join() both waits and retrieves the thread's return value (or its panic). |
| 51 | [Channels: Don't Share, Send](051-channels-mpsc/README.md) | std::sync::mpsc channels transfer ownership through messages: multiple producers (clone the Sender), one receiver, iteration ends when all senders drop. |
| 52 | [Arc<Mutex<T>>: The Sequel](052-arc-mutex-shared-state/README.md) | Arc is Rc for threads (atomic counts), Mutex is RefCell for threads (runtime locking) — together they share mutable state safely across threads. |
| 53 | [RwLock and the Deadlock Detective](053-rwlock-and-deadlock/README.md) | RwLock allows many readers or one writer; deadlock happens when locks are taken in inconsistent order or a thread re-locks what it holds. |
| 54 | [Scoped Threads Borrow Politely](054-scoped-threads-send-sync/README.md) | thread::scope lets spawned threads borrow stack data safely because the scope joins them all before it ends; Send/Sync marker traits govern what may cross or be shared. |
| 55 | [Errors with Names](055-custom-error-enum/README.md) | A custom error enum with one variant per failure mode, implementing Display and std::error::Error by hand, beats Stringly-typed errors. |
| 56 | [thiserror Thinking, By Hand](056-error-source-chaining/README.md) | Error::source() chains causes (io error inside parse error inside load error), and #[from]-style From impls let ? convert automatically — thiserror just derives what you can write manually. |
| 57 | [Box<dyn Error> and Context Clues](057-boxed-errors-and-context/README.md) | Box<dyn Error> erases error types for quick prototyping, while attaching context strings ('while loading bookmarks') preserves the story that type-erasure throws away. |
| 58 | [Serde Attributes: Defaults and Aliases](058-serde-field-attributes/README.md) | #[serde(default)], rename, alias, and skip give old JSON files forward compatibility: missing fields fall back, renamed fields still load. |
| 59 | [Tagged, Untagged, Adjacent](059-serde-enum-representations/README.md) | Serde's enum representations (externally tagged by default, internally/adjacently tagged, untagged) decide the exact JSON shape of each variant. |
| 60 | [serde_json::Value: JSON Without a Map](060-serde-json-value/README.md) | Value is serde_json's dynamic type (Null/Bool/Number/String/Array/Object) for JSON whose shape you don't know at compile time, accessed with indexing and as_* conversions. |
| 61 | [Files, Buffers, and Lines](061-file-io-buffered/README.md) | File::open/create plus BufReader::lines and BufWriter beat read_to_string for large files: streaming, one line at a time, with flush discipline. |
| 62 | [PathBuf Surgery](062-pathbuf-surgery/README.md) | Path/PathBuf methods (join, extension, file_stem, with_extension, components) manipulate paths as structured data, never string concatenation. |
| 63 | [Args and Env: The Outside World](063-env-and-args/README.md) | std::env::args yields program arguments (first is the binary name) and env::var reads configuration from the environment, returning Result for missing keys. |
| 64 | [Tests That Actually Test](064-unit-tests-and-assertions/README.md) | #[cfg(test)] modules with #[test] functions, assert_eq!/assert!/panic expectations, and Result-returning tests keep test code beside the code it guards. |
| 65 | [Doc Tests Pull Double Duty](065-doc-tests-and-integration/README.md) | Code fences in /// doc comments compile and run as tests (keeping docs honest), while tests/ folder integration tests exercise only the crate's public API. |
| 66 | [pub use and Tidy Crates](066-crates-reexports-workspaces/README.md) | pub use re-exports items at a shorter path, lib.rs curates the public API, and a Cargo workspace lets several crates share one lockfile and target dir. |
| 67 | [Features: Optional Superpowers](067-cargo-features/README.md) | Cargo features gate optional dependencies and code with #[cfg(feature = "...")], letting consumers pay compile-time only for what they enable. |
| 68 | [macro_rules!: Say It Once](068-macro-rules-basics/README.md) | Declarative macros match syntax patterns ($name:ident, $expr:expr) and expand to code, removing boilerplate that functions can't (varied argument counts and shapes). |
| 69 | [Macros: Repetition and Recursion](069-macro-rules-repetition/README.md) | macro_rules! handles repetition with $(...)* / $(...),+ and can call itself recursively to process inputs one piece at a time, like a tiny syntax compiler. |
| 70 | [unsafe: Read the Warning Label](070-unsafe-raw-pointers/README.md) | unsafe grants five superpowers (raw pointer deref, unsafe fn calls, mutable statics, unsafe traits, union fields) and makes YOU the borrow checker's guarantor inside that block. |
| 71 | [Safe Wrappers Around Sharp Edges](071-unsafe-safe-wrappers/README.md) | The standard pattern for unsafe is a safe API whose implementation uses unsafe internally — like split_at_mut — where the wrapper's logic proves the invariants. |
| 72 | [Const Generics: Sizes in Types](072-const-generics/README.md) | Const generics parameterize types by values: struct Grid<T, const N: usize> gives stack arrays whose size is part of the type, checked at compile time. |
| 73 | [Newtypes: Types That Mean Something](073-newtype-pattern/README.md) | A tuple struct wrapper (struct UserId(u64)) gives a primitive a distinct type, preventing argument mix-ups and letting you impl foreign traits on it. |
| 74 | [Aliases, and the ! Type](074-type-aliases-and-never/README.md) | type aliases rename complex types for readability (type Thunk = Box<dyn Fn()>), and the never type ! marks functions that never return (panic, exit, infinite loop). |
| 75 | [The Orphan Rule Detour](075-orphan-rule-workarounds/README.md) | You can't impl a foreign trait for a foreign type; the newtype wrapper is the standard detour for adding behavior to types like Vec<T> from other crates. |
| 76 | [Sorting with Convictions](076-sorting-and-ord/README.md) | sort vs sort_unstable, sort_by with Ordering, sort_by_key, and derived Ord (field order matters) cover nearly every ordering need; floats need partial_cmp care. |
| 77 | [FromStr: Parse Like You Mean It](077-fromstr-parsing/README.md) | Implementing FromStr lets "red".parse::<Colour>() work, with your own error type as the Err — the standard front door for text-to-value conversion. |
| 78 | [The Builder Pattern](078-builder-pattern/README.md) | A builder collects optional settings through chainable &mut self -> &mut Self methods and validates everything at once in build() -> Result<T, String>. |
| 79 | [Enums as State Machines](079-state-machine-enums/README.md) | Modeling states as enum variants (with per-state data) makes illegal transitions unrepresentable: a function takes Draft and returns Published, never a flag soup. |
| 80 | [Mini-Project: Find in the Tree](080-tree-find-node/README.md) | Recursive search over a tree enum/struct: check self, then recurse into children, returning the first match by reference. |
| 81 | [Mini-Project: Surgery on the Tree](081-tree-mutate-insert/README.md) | Mutable recursive search mirrors the borrowed version with &mut: find the parent folder by id, then push a new child — borrow checker permitting. |
| 82 | [Mini-Project: Flatten the Tree](082-tree-flatten-breadcrumbs/README.md) | A depth-first walk with an accumulator (and a path stack) flattens nested trees into rows — the shape search indexes and exports are built from. |
| 83 | [Mini-Project: An Undo Stack](083-undo-stack-basics/README.md) | An undo system stores inverse operations (or snapshots) on a stack; undo pops and applies, and any fresh edit clears the redo future. |
| 84 | [Mini-Project: Undo, Redo, Regret](084-undo-redo-two-stacks/README.md) | Two stacks implement undo/redo: undo pops from done, applies inverse, pushes to undone; any new edit clears the redo stack because the future it described no longer exists. |
| 85 | [Mini-Project: Migration as a Pure Function](085-schema-migration-v1-v2/README.md) | A schema migration is a data transform: parse the old shape (structs or Value), produce the new shape, never mutate files in the migration function itself. |
| 86 | [Mini-Project: The Migration Chain](086-migration-chain/README.md) | Versioned data upgrades step by step (v1->v2->v3) via a dispatcher that reads the version field and applies each step in order, so any old file reaches current. |
| 87 | [Mini-Project: Save Without Tears](087-atomic-save-pattern/README.md) | Atomic save = write to a temp file in the same directory, flush, then rename over the target — a crash mid-save can never leave a half-written data file. |
| 88 | [Mini-Project: A Tiny Search Index](088-search-index-inverted/README.md) | An inverted index maps each word to the ids containing it (HashMap<String, Vec<Id>>), so queries intersect posting lists instead of scanning every document. |
| 89 | [Mini-Project: Ranking the Results](089-search-scoring/README.md) | Scoring functions turn matches into rankings: weight title hits over tag hits over breadcrumb hits, then sort by score with deterministic tiebreaks. |
| 90 | [Mini-Project: Pagination, Generically](090-generic-pagination/README.md) | A generic paginate<T>(items: &[T], page, per_page) -> Page<T> with total_pages computed by ceiling division serves every list in the app from one implementation. |
| 91 | [Validation: Report Everything](091-validation-many-errors/README.md) | Validation that accumulates Vec<Error> instead of failing fast lets a form show every problem at once; Result<T, Vec<E>> is the signature. |
| 92 | [Mini-Project: Layered Config](092-config-layering-merge/README.md) | Configuration layering merges sources by priority (defaults < file < environment < flags), with Option fields distinguishing 'not set' from 'set to the default'. |
| 93 | [Mini-Project: A Toy Cache](093-lru-cache-toy/README.md) | A simple cache pairs a HashMap for lookup with a Vec/VecDeque tracking recency; eviction removes the least-recently-used key when capacity is exceeded. |
| 94 | [Mini-Project: Export Without Breaking CSV](094-csv-export-escaping/README.md) | CSV escaping is a small spec: quote fields containing commas, quotes, or newlines, and double any inner quotes — hand-rolled correctly beats almost-right. |
| 95 | [Mini-Project: Escape Like Maud Does](095-html-escaping-function/README.md) | HTML escaping replaces &, <, >, ", ' with entities — ampersand FIRST, or you double-escape the entities you just wrote. |
| 96 | [Mini-Project: A Tiny Worker Pool](096-worker-pool-channels/README.md) | A worker pool shares one channel receiver among threads via Arc<Mutex<Receiver>>, dispatching jobs and collecting results on a second channel. |
| 97 | [Mini-Project: Trait Stores and Test Doubles](097-trait-based-store-mock/README.md) | Programming against a trait (trait Store { load, save }) lets tests swap the real JSON-file store for an in-memory fake — dependency inversion in miniature. |
| 98 | [Mini-Project: A Router Without a Framework](098-mini-router-dispatch/README.md) | Routing is matching: split a path into segments, match on (method, segments) tuples, and return a Response value — frameworks automate exactly this. |
| 99 | [Capstone: Bookmark CLI](099-capstone-bookmark-cli/README.md) | Capstone: combine serde JSON storage, tree recursion, the entry API, FromStr, and Result-based errors into one small but complete command-line program. |
| 100 | [Capstone: Web App Core, No Framework](100-capstone-web-app-core/README.md) | Capstone: a whole admindash-shaped core — state behind Arc<Mutex>, handler functions, undo, migrations, search — composed from every pattern in this track, minus the HTTP layer. |


