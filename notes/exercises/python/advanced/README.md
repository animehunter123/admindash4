
# Python — Advanced

A second fifty for advanced Python: decorators, generators, context managers, dataclasses, typing, collections, itertools, concurrency, sqlite, testing, packaging, regex, profiling and larger projects. Several builds echo real tooling work — JSON data files, idempotent merges and backups — like a certain import script for a Rust web app.

Hint-only exercises — no solutions are included. Work in learning order.

| # | Exercise | Concept |
|---|----------|---------|
| 1 | [Comprehensions: Nested and Conditional](001-list-comprehensions-adv/README.md) | Comprehensions can nest loops and use conditional expressions, but readability is the limit. |
| 2 | [Dict and Set Comprehensions](002-dict-and-set-comprehensions/README.md) | {k: v for ...} and {x for ...} build dicts/sets directly. |
| 3 | [Generators Basics](003-generators-basics-py/README.md) | yield makes a function a lazy generator; values arrive one at a time. |
| 4 | [Generator Expressions](004-generator-expressions/README.md) | (expr for x in xs) streams values into sum/min/any without a list. |
| 5 | [The Iterator Protocol](005-iterators-protocol/README.md) | __iter__/__next__ and StopIteration define iteration; iter() works on sequences. |
| 6 | [Decorators Basics](006-decorators-basics/README.md) | A decorator takes a function and returns a wrapper that adds behavior. |
| 7 | [Decorators with Arguments](007-decorators-with-arguments/README.md) | Decorators that take arguments need three layers of nesting. |
| 8 | [functools.wraps and lru_cache](008-functools-wraps/README.md) | @wraps preserves metadata; lru_cache memoizes pure functions. |
| 9 | [Closures in Python](009-closures-py/README.md) | Inner functions capture enclosing variables; nonlocal rebinds them. |
| 10 | [lambda and Key Functions](010-lambda-and-key-functions/README.md) | Small anonymous functions shine as sort keys and callbacks. |
| 11 | [*args and **kwargs](011-args-kwargs/README.md) | * collects positionals into a tuple; ** collects keywords into a dict. |
| 12 | [Advanced Unpacking](012-unpacking-adv/README.md) | Extended unpacking (a, *rest) and dict merging with **. |
| 13 | [Classes Basics (Python)](013-classes-basics-py/README.md) | __init__ sets instance state; self is explicit. |
| 14 | [Dunder Methods](014-dunder-methods/README.md) | __repr__, __eq__, __len__ etc. integrate your class with Python syntax. |
| 15 | [Dataclasses](015-dataclasses-intro/README.md) | @dataclass generates init/repr/eq from field annotations. |
| 16 | [Inheritance and super()](016-inheritance-py/README.md) | Subclasses reuse and override; super() calls the parent implementation. |
| 17 | [Properties in Python](017-properties-py/README.md) | @property turns a method into attribute access, enabling validation. |
| 18 | [Typing Basics](018-typing-basics/README.md) | Annotations document intent and enable checkers; they do not enforce at runtime. |
| 19 | [Optional and Union Types](019-typing-optional-union/README.md) | X |
| 20 | [Generics Intro (Python)](020-generics-intro-py/README.md) | TypeVar and Generic let containers/functions stay type-safe. |
| 21 | [Protocols (Structural Typing)](021-protocols-intro/README.md) | A Protocol describes needed methods without inheritance. |
| 22 | [Custom Exceptions](022-exceptions-custom/README.md) | Subclass Exception to signal domain errors callers can catch specifically. |
| 23 | [Exception Chaining and finally](023-exception-chaining/README.md) | raise ... from ... preserves causes; finally always runs. |
| 24 | [Context Managers](024-context-managers/README.md) | with relies on __enter__/__exit__; contextlib.contextmanager builds one from a generator. |
| 25 | [Files and JSON: Robust Loading](025-files-json-adv/README.md) | Real files may be missing or corrupt — handle both distinctly. |
| 26 | [pathlib Basics](026-pathlib-basics/README.md) | Path objects replace string path juggling with / and methods. |
| 27 | [CSV with the csv Module](027-csv-basics-py/README.md) | csv.DictReader maps rows to dicts using the header row. |
| 28 | [SQLite Intro (Python)](028-sqlite-intro-py/README.md) | sqlite3 in the stdlib runs real SQL against a file database. |
| 29 | [HTTP with urllib](029-http-urllib/README.md) | urllib.request fetches URLs with no third-party packages. |
| 30 | [HTTP Clients and Sessions](030-http-requests-style/README.md) | Session objects reuse connections and hold headers; timeouts are essential. |
| 31 | [Regular Expressions Basics](031-regex-basics/README.md) | re.search/findall with patterns like r'\d+' extract structured text. |
| 32 | [collections: Counter](032-collections-counter/README.md) | Counter counts hashables and offers most_common(). |
| 33 | [collections: defaultdict and deque](033-collections-defaultdict/README.md) | defaultdict removes missing-key checks; deque gives O(1) pops from both ends. |
| 34 | [Advanced Sorting](034-sorting-adv/README.md) | key functions, reverse, and sorting objects by multiple criteria. |
| 35 | [itertools Intro](035-itertools-intro/README.md) | groupby, chain and combinations solve common iteration problems. |
| 36 | [Threads Intro](036-concurrency-threads-intro/README.md) | Threads suit I/O-bound work; the GIL limits CPU parallelism. |
| 37 | [asyncio Intro](037-asyncio-intro/README.md) | async/await in Python runs coroutines on an event loop. |
| 38 | [Virtual Environments and pip](038-virtualenv-and-pip/README.md) | venv isolates dependencies per project; requirements.txt records them. |
| 39 | [Testing with pytest Intro](039-testing-pytest-intro/README.md) | Plain assert in test_* functions is a pytest test. |
| 40 | [Logging Basics](040-logging-basics-py/README.md) | logging beats print for real programs: levels, format, destinations. |
| 41 | [argparse Intro](041-argparse-intro/README.md) | argparse builds real CLIs with help, types and defaults. |
| 42 | [Mini Project: Caching Fetcher](042-mini-project-api-cache/README.md) | Combining dicts, time and functions builds a useful utility. |
| 43 | [__slots__ and Memory](043-slots-and-memory/README.md) | __slots__ replaces per-instance dicts, saving memory and preventing stray attributes. |
| 44 | [Abstract Base Classes](044-abstract-base-classes/README.md) | abc.ABC + @abstractmethod force subclasses to implement an interface. |
| 45 | [Enums Intro](045-enums-intro-py/README.md) | Enum gives named, type-safe constants instead of magic strings. |
| 46 | [functools: partial and reduce](046-functools-partial-reduce/README.md) | partial pre-fills arguments; reduce folds a sequence to one value. |
| 47 | [Dataclasses: field and Ordering](047-dataclass-field-and-order/README.md) | field(default_factory=...) handles mutable defaults; order=True adds comparisons. |
| 48 | [Walrus Operator and match](048-walrus-and-match/README.md) | := assigns inside expressions; match does structural pattern matching (3.10+). |
| 49 | [copy and deepcopy](049-weakrefs-and-copy/README.md) | Shallow copy shares nested objects; deepcopy duplicates them. |
| 50 | [Mini Project: Inventory System](050-mini-project-inventory/README.md) | Dataclasses, dicts, JSON files and functions form a small app. |
| 51 | [Retry It, Decorator Style](051-decorator-timing-retry/README.md) | A decorator can wrap a call in a retry loop, re-invoking the function when it raises a chosen exception. |
| 52 | [Stacked Decorators, Loud and Proud](052-decorator-stacked-order/README.md) | Stacked decorators apply bottom-up: the decorator closest to the function wraps it first. |
| 53 | [yield from and the Snack Pipeline](053-generator-yield-from-pipeline/README.md) | yield from delegates to another generator, flattening nested iteration into one stream. |
| 54 | [Talking Back with generator.send()](054-generator-send-interactive/README.md) | A value passed to generator.send(x) becomes the result of the yield expression inside the generator. |
| 55 | [A Custom Iterable Paginator](055-custom-iterable-paginator/README.md) | A class with __iter__ returning a fresh iterator (often itself a generator method) can be looped over repeatedly. |
| 56 | [A Timer as a Context Manager Class](056-context-manager-timer-class/README.md) | A class-based context manager implements __enter__ and __exit__, running setup and teardown around a with block. |
| 57 | [ExitStack Opens the Whole Drawer](057-contextlib-exitstack-files/README.md) | contextlib.ExitStack enters many context managers dynamically and closes them all, even ones decided at runtime. |
| 58 | [Frozen, Slotted Dataclass Config](058-dataclass-frozen-slots-config/README.md) | @dataclass(frozen=True, slots=True) creates an immutable, memory-lean value object with no per-instance dict. |
| 59 | [post_init: Validate on Birth](059-dataclass-post-init-validation/README.md) | __post_init__ runs after a dataclass's generated __init__, making it the place for validation and derived fields. |
| 60 | [TypedDict for Bookmark Data](060-typing-typeddict-bookmark/README.md) | TypedDict describes the shape of a dict with known string keys, giving editors and checkers something to verify. |
| 61 | [Literal Modes and Callable Sorters](061-typing-literal-callable/README.md) | Literal[...] restricts a value to named choices; Callable[[Args], Result] types a function passed as an argument. |
| 62 | [namedtuple Points and ChainMap Layers](062-collections-namedtuple-chainmap/README.md) | namedtuple gives immutable records with named fields; ChainMap layers dicts so earlier maps win lookups. |
| 63 | [Counter Arithmetic at the Market](063-collections-counter-arithmetic/README.md) | Counters support +, - and & operations and .elements() to expand counts back into items. |
| 64 | [product, permutations, combinations](064-itertools-product-permutations/README.md) | itertools.product builds Cartesian products, permutations orderings, and combinations unordered selections. |
| 65 | [accumulate Balances, groupby Runs](065-itertools-accumulate-groupby/README.md) | itertools.accumulate yields running reductions; groupby groups consecutive equal keys, so data must be sorted by that key first. |
| 66 | [cached_property and singledispatch](066-functools-cached-property-singledispatch/README.md) | functools.cached_property computes an attribute once per instance; singledispatch picks an implementation by the type of the first argument. |
| 67 | [ThreadPoolExecutor Errands](067-threading-pool-executor/README.md) | concurrent.futures.ThreadPoolExecutor.map runs a function across items in threads and returns results in order. |
| 68 | [Locks, Queues and One Shared Till](068-threading-lock-queue/README.md) | threading.Lock prevents interleaved updates to shared state; queue.Queue hands work items safely between threads. |
| 69 | [asyncio.gather Tea Round](069-asyncio-gather-tasks/README.md) | asyncio.gather runs several coroutines concurrently and returns their results in order; asyncio.create_task schedules one immediately. |
| 70 | [Timeouts and a Semaphore Door](070-asyncio-timeout-semaphore/README.md) | asyncio.wait_for raises TimeoutError after a limit; asyncio.Semaphore caps how many coroutines run a section at once. |
| 71 | [Transactions and executemany](071-sqlite-transactions-executemany/README.md) | sqlite3 connections are context managers for transactions: the block commits on success and rolls back on exception; executemany runs one statement for many rows. |
| 72 | [Joins and Foreign Keys](072-sqlite-joins-foreign-keys/README.md) | FOREIGN KEY links a child row to a parent; a JOIN query combines them, and PRAGMA foreign_keys=ON makes SQLite enforce the links. |
| 73 | [row_factory: Rows as Dicts](073-sqlite-row-factory-bookmarks/README.md) | Setting conn.row_factory = sqlite3.Row makes query results accessible by column name and convertible with dict(row). |
| 74 | [unittest TestCase Essentials](074-unittest-testcase-basics/README.md) | unittest organizes tests as methods on a TestCase subclass with assertion methods like assertEqual and assertRaises. |
| 75 | [pytest Fixtures and Parametrize](075-pytest-fixtures-parametrize/README.md) | pytest fixtures supply set-up objects to tests by parameter name; @pytest.mark.parametrize runs one test over many input/expected pairs. |
| 76 | [Mocking at the Boundary](076-mocking-patch-boundaries/README.md) | unittest.mock.patch replaces an object where it is looked up, letting tests control external calls like network fetches or the clock. |
| 77 | [Package It: pyproject and src Layout](077-packaging-pyproject-layout/README.md) | A pyproject.toml with a [project] table plus a src/ layout makes a package installable with pip install -e . |
| 78 | [Named Groups and a Lookahead](078-regex-named-groups-lookahead/README.md) | Named groups (?P<name>...) label captured parts; a lookahead (?=...) requires what follows without consuming it. |
| 79 | [re.sub with a Function, Verbose Flags](079-regex-sub-function-flags/README.md) | re.sub accepts a function as the replacement, called per match; re.VERBOSE lets a pattern span lines with comments and re.IGNORECASE relaxes case. |
| 80 | [Profile It Before You Optimize It](080-profiling-timeit-cprofile/README.md) | timeit measures a snippet's speed reliably; cProfile reports how many times each function ran and how long it took. |
| 81 | [Pick the Right Structure, Prove It](081-performance-data-structure-choice/README.md) | Membership tests are O(1) average in sets/dicts but O(n) in lists; measuring both makes the asymptotic difference visible. |
| 82 | [argparse Subcommands: One Tool, Three Verbs](082-argparse-subcommands-tool/README.md) | add_subparsers() gives a CLI verb-style subcommands, each with its own arguments and a handler chosen via set_defaults(func=...). |
| 83 | [Project: Idempotent JSON Merge](083-project-idempotent-json-merge/README.md) | An idempotent merge keyed by a stable identity (like a lowercased title or URL) can be run repeatedly with the same result as running it once. |
| 84 | [Project: Backup Before You Write](084-project-backup-before-write/README.md) | Copying a data file to a timestamped .bak before modifying it makes a destructive script safe to re-run and easy to undo. |
| 85 | [Project: CSV to SQLite Importer](085-project-csv-to-sqlite-importer/README.md) | Combining csv.DictReader, parameterized INSERTs and a transaction imports a file into a database safely and atomically. |
| 86 | [Project: Streaming Log Analyzer](086-project-streaming-log-analyser/README.md) | Processing a file as a generator pipeline keeps memory flat no matter how large the log grows. |
| 87 | [Project: A Small Decorator Toolkit](087-project-decorator-toolkit/README.md) | A module of reusable decorators (timed, counted, memoized-by-hand) shares cross-cutting behavior across many functions. |
| 88 | [Project: Async Link Checker (Simulated)](088-project-async-link-checker-sim/README.md) | asyncio with a semaphore models a polite concurrent link checker: many checks in flight, few at a time, each with a timeout. |
| 89 | [Project: Config Loader with Dataclasses](089-project-config-loader-dataclass/README.md) | Layering defaults, a JSON file and environment variables into a validated dataclass is how real tools build configuration. |
| 90 | [Project: Atomic File Writes](090-project-atomic-file-write/README.md) | Writing to a temporary file in the same directory and then os.replace()-ing it over the target makes saves crash-safe: readers never see a half-written file. |
| 91 | [Project: Threaded Multi-File Word Counter](091-project-threaded-word-counter/README.md) | A ThreadPoolExecutor over independent files plus a shared Counter guarded appropriately (or merged per-file results) parallelises I/O-bound text work. |
| 92 | [Project: Bookmark Store CLI on SQLite](092-project-bookmark-store-sqlite-cli/README.md) | argparse subcommands over a sqlite table (with a UNIQUE url column) build a durable, duplicate-resistant bookmark tool. |
| 93 | [Project: Test the Merge Tool](093-project-test-the-merge/README.md) | Testing a data-merge function means asserting idempotence, duplicate handling and input immutability with tmp files and fixtures. |
| 94 | [Project: URL Validator and Deduper](094-project-regex-url-deduper/README.md) | A compiled regex validates URL shape while normalization (scheme/host case, trailing slash) defines when two URLs count as the same bookmark. |
| 95 | [Project: A Typed Data Pipeline](095-project-typed-data-pipeline/README.md) | Annotating a small pipeline (parse, transform, summarize) with TypedDict, Callable and generics makes data flow checkable end to end. |
| 96 | [Project: Lazy CSV Cleaner](096-project-generator-csv-cleaner/README.md) | Chaining generator stages over csv.DictReader cleans a large CSV row by row: strip fields, drop blanks, convert types, and write out incrementally. |
| 97 | [Project: A Database Session Context Manager](097-project-context-manager-db-session/README.md) | Wrapping a sqlite connection in a context manager class guarantees commit-or-rollback and close, whatever the block does. |
| 98 | [Project: Benchmark Report — Sort and Search](098-project-benchmark-sort-search/README.md) | Combining timeit, statistics and a formatted report turns hunches about algorithms into measured comparisons. |
| 99 | [Project: Mini Template Engine with Regex](099-project-mini-template-engine/README.md) | re.sub with a replacement function over a {{placeholder}} pattern, plus a dict of values, is the core of every template engine. |
| 100 | [Capstone Project: Import Tool, admindash Style](100-capstone-import-tool-admindash-style/README.md) | A production-shaped import tool combines safe loading, backup-first writes, an idempotent keyed merge, a dry-run mode and tests — the full arc of this track in one script. |


