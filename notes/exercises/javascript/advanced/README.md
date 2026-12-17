
# JavaScript — Advanced

A second fifty for advanced learners: proxies, symbols, async machinery, observers, platform APIs like Intl and URL, and small architecture projects that compose them. Hint-only, in learning order.

Hint-only exercises — no solutions are included. Work in learning order.

| # | Exercise | Concept |
|---|----------|---------|
| 1 | [Closures: A Counter](001-closures-counter/README.md) | A closure remembers variables from its creation scope after that scope returns. |
| 2 | [Closures: Private Data](002-closure-private-data/README.md) | Closure variables are unreachable from outside, giving real privacy. |
| 3 | [Closures in Loops](003-closures-in-loops/README.md) | Loop variables and timing decide what a closure captures. |
| 4 | [Prototypes Basics](004-prototypes-basics/README.md) | Objects delegate to their prototype; methods shared there save memory. |
| 5 | [The Prototype Chain](005-prototype-chain/README.md) | Lookup walks the chain until null; own properties shadow inherited ones. |
| 6 | [Understanding this](006-this-binding/README.md) | this depends on how a function is called, not where it was written. |
| 7 | [call, apply and bind](007-call-apply-bind/README.md) | call/apply invoke with an explicit this; bind returns a bound copy. |
| 8 | [Classes Basics](008-classes-basics/README.md) | A class bundles a constructor with prototype methods and new-based creation. |
| 9 | [Class Inheritance](009-class-inheritance/README.md) | extends plus super reuse a parent class while adding behavior. |
| 10 | [Static Methods and Fields](010-static-methods-and-fields/README.md) | Statics belong to the class itself, not instances. |
| 11 | [Getters and Setters](011-getters-and-setters/README.md) | get/set intercept property access so you can validate or compute. |
| 12 | [Creating Promises](012-promises-create/README.md) | new Promise((resolve, reject) => ...) settles once, asynchronously. |
| 13 | [Promise Chaining](013-promises-chaining/README.md) | then() returns a new promise, so transformations chain and errors flow down. |
| 14 | [Promise.all](014-promise-all/README.md) | Promise.all waits for every promise and fails fast on the first rejection. |
| 15 | [race and allSettled](015-promise-race-and-allsettled/README.md) | race settles with the first finisher; allSettled reports every outcome. |
| 16 | [async / await Basics](016-async-await-basics/README.md) | await pauses an async function until a promise settles, reading like sync code. |
| 17 | [Async Error Handling](017-async-error-handling/README.md) | In async functions, awaited rejections become throw — use try/catch. |
| 18 | [Sequential vs Parallel Awaits](018-async-parallel-vs-sequential/README.md) | Awaiting in a loop is sequential; starting promises first then awaiting is parallel. |
| 19 | [A fetch Wrapper: GET](019-fetch-wrapper-get/README.md) | Wrappers centralize base URL, headers and JSON parsing. |
| 20 | [Fetch Wrapper: Error Types](020-fetch-wrapper-errors/README.md) | Distinguishing network, HTTP and parse errors helps callers react. |
| 21 | [fetch POST JSON](021-fetch-post-json/README.md) | POSTing JSON needs method, Content-Type header and a stringified body. |
| 22 | [Fetch Timeout with AbortController](022-fetch-timeout-with-abort/README.md) | AbortController cancels a fetch; a timer can enforce a timeout. |
| 23 | [Modules: Exports and Imports](023-modules-export-import/README.md) | Named and default exports structure code across files. |
| 24 | [Dynamic import()](024-modules-dynamic-import/README.md) | import() loads a module lazily and returns a promise. |
| 25 | [Iterators by Hand](025-iterators-manual/README.md) | An iterator returns {value, done} from next(); iterables implement Symbol.iterator. |
| 26 | [Generators Basics](026-generators-basics/README.md) | function* yields lazily and pauses between values. |
| 27 | [Generators for Pagination](027-generator-pagination/README.md) | A generator can yield pages on demand, hiding fetch bookkeeping. |
| 28 | [Map Basics](028-map-basics/README.md) | Map keeps insertion order and allows any key type, unlike plain objects. |
| 29 | [Set: Uniqueness and Operations](029-set-unique-and-ops/README.md) | Set stores unique values; union/intersection come from spreading and filtering. |
| 30 | [Object Destructuring](030-destructuring-objects/README.md) | Destructuring extracts properties, with renames and defaults. |
| 31 | [Array Destructuring and Swapping](031-destructuring-arrays/README.md) | Position-based destructuring can skip items and swap variables. |
| 32 | [Spread and Rest](032-spread-and-rest/README.md) | Spread expands; rest collects. Both copy shallowly. |
| 33 | [Optional Chaining and ??](033-optional-chaining-and-nullish/README.md) | ?. stops on null/undefined; ?? defaults only for null/undefined (unlike |
| 34 | [Event Delegation](034-event-delegation/README.md) | One listener on a parent handles children via event.target, even future ones. |
| 35 | [Drag and Drop Basics](035-drag-and-drop-basics/README.md) | HTML5 DnD uses dragstart, dragover (preventDefault) and drop with dataTransfer. |
| 36 | [Drag to Sort a List](036-drag-to-sort-list/README.md) | Sorting by drag needs tracking the dragged element and an insertion point. |
| 37 | [Building a Modal](037-modal-dialog-basics/README.md) | Modals need overlay, close on backdrop/Esc, and returning focus. |
| 38 | [Modal Focus Trap](038-modal-focus-trap/README.md) | Keyboard focus should cycle inside an open modal for accessibility. |
| 39 | [The Undo Stack Pattern](039-undo-stack-pattern/README.md) | Store inverse actions or snapshots on a stack; undo pops and applies. |
| 40 | [History Pattern (Undo/Redo)](040-history-pattern/README.md) | A pointer into a history array gives undo/redo without duplicating stacks. |
| 41 | [SSE with EventSource](041-sse-eventsource-basics/README.md) | EventSource receives server-sent events over one long HTTP response. |
| 42 | [SSE Reconnect and Last-Event-ID](042-sse-reconnect-and-ids/README.md) | Browsers auto-reconnect EventSource; event ids let a server resume the stream. |
| 43 | [Building a Search Index](043-search-index-build/README.md) | Precomputing a normalized index (title, tags, text) makes search fast and consistent. |
| 44 | [Search Scoring and Ranking](044-search-scoring/README.md) | Rank matches: exact title > title word > tag > body text; ties need a stable order. |
| 45 | [Tree Recursion: Render](045-tree-recursion-render/README.md) | Trees (folders containing folders) are handled by functions that call themselves. |
| 46 | [Tree Recursion: Search](046-tree-recursion-search/README.md) | Recursive search returns paths, not just matches, so UIs can show breadcrumbs. |
| 47 | [FormData Handling](047-formdata-handling/README.md) | FormData reads a form's fields; Object.fromEntries turns it into an object. |
| 48 | [Advanced Form Validation](048-form-validation-advanced/README.md) | A validator per field, showing the first error and re-validating on input, scales well. |
| 49 | [TypeScript-Style Patterns in JS](049-typescript-style-jsdoc/README.md) | JSDoc @typedef/@param gives JS much of TS's checking in editors, with zero build step. |
| 50 | [Debounce and Throttle](050-debounce-and-throttle/README.md) | Debounce waits for quiet; throttle limits rate. Both wrap a function with timing state. |
| 51 | [Memoize with a Closure](051-memoize-with-a-closure/README.md) | A closure over a Map cache turns repeated expensive calls into lookups. |
| 52 | [Curry the Spice Mixer](052-curry-the-spice-mixer/README.md) | Currying transforms a multi-argument function into a chain of single-argument functions via closures. |
| 53 | [Delegation with Object.create](053-object-create-delegation/README.md) | Object.create(proto) makes an object that delegates property lookup to proto without any class. |
| 54 | [Private Fields Vault](054-private-fields-vault/README.md) | Class #private fields are inaccessible outside the class body and are not enumerable properties. |
| 55 | [A Custom Iterable Range](055-custom-iterable-range/README.md) | Implementing [Symbol.iterator]() makes any object work with for...of and spread. |
| 56 | [Generator Delegation with yield*](056-generator-delegation-yield-star/README.md) | yield* delegates to another iterable inside a generator, splicing its values into the sequence. |
| 57 | [Symbol-Keyed Secrets](057-symbol-keyed-secrets/README.md) | Symbol keys are unique, non-enumerable by default loops, and invisible to JSON.stringify. |
| 58 | [The Global Symbol Registry](058-global-symbol-registry/README.md) | Symbol.for(key) shares symbols across code via a global registry; Symbol.keyFor reverses a registered symbol. |
| 59 | [WeakMap Private Data](059-weakmap-private-data/README.md) | WeakMap keys must be objects, are held weakly, and are not enumerable — ideal for per-instance private state. |
| 60 | [WeakSet: Visited Nodes](060-weakset-visited-nodes/README.md) | WeakSet tracks object membership weakly, answering has() without preventing garbage collection. |
| 61 | [Proxy Validation Guard](061-proxy-validation-guard/README.md) | A Proxy set trap can validate every property write and throw on invalid values. |
| 62 | [Proxy + Reflect: Missing-Key Defaults](062-proxy-reflect-defaults/README.md) | A get trap combined with Reflect.get can supply defaults for missing properties and log access. |
| 63 | [Event Loop Ordering Lab](063-event-loop-ordering-lab/README.md) | Synchronous code runs first, then all microtasks (promises, queueMicrotask), then one macrotask (timers) per loop turn. |
| 64 | [queueMicrotask Update Batcher](064-queue-microtask-batcher/README.md) | queueMicrotask schedules work after the current task but before rendering, enabling cheap batching. |
| 65 | [Promise.any: First Success Wins](065-promise-any-first-success/README.md) | Promise.any resolves with the first fulfilled promise and rejects with an AggregateError only if all reject. |
| 66 | [Promise Pool: Concurrency Limit](066-promise-pool-concurrency-limit/README.md) | A concurrency pool runs at most N promise factories at once, starting the next as each settles. |
| 67 | [An Async Iterator by Hand](067-async-iterator-by-hand/README.md) | An async iterator's next() returns a promise of {value, done} and is consumed by for await...of. |
| 68 | [Async Generator: Paged Feed](068-async-generator-paged-feed/README.md) | async function* yields values over time, fetching the next page only when the consumer asks. |
| 69 | [AbortController: Cancel Many](069-abortcontroller-cancel-many/README.md) | One AbortSignal can be shared by many fetches so a single abort() cancels them all; signal.reason explains why. |
| 70 | [structuredClone Deep Copy](070-structuredclone-deep-copy/README.md) | structuredClone() deep-copies values including Date, Map, Set and cycles, where JSON copying fails. |
| 71 | [Intl.NumberFormat: Money and More](071-intl-numberformat-currency/README.md) | Intl.NumberFormat formats numbers per locale: currency, units, percent and compact notation. |
| 72 | [Intl.DateTimeFormat and Relative Time](072-intl-datetime-relative/README.md) | Intl.DateTimeFormat renders dates per locale and options; Intl.RelativeTimeFormat renders 'in 3 days' style phrases. |
| 73 | [URL Parsing Surgery](073-url-parsing-surgery/README.md) | The URL constructor parses a URL into protocol, host, pathname and searchParams you can read and mutate. |
| 74 | [URLSearchParams Query Builder](074-urlsearchparams-query-builder/README.md) | URLSearchParams builds and edits query strings with encoding handled, including repeated keys via append. |
| 75 | [FormData with Files and Multipart](075-formdata-files-multipart/README.md) | FormData can carry File values and repeated keys, and fetch sends it as multipart/form-data automatically. |
| 76 | [Debounce with Cancel and Flush](076-debounce-cancel-and-flush/README.md) | An advanced debounce returns a wrapped function exposing .cancel() to drop a pending call and .flush() to run it now. |
| 77 | [Performance Marks and Measures](077-performance-marks-measures/README.md) | performance.now() gives high-resolution timestamps; performance.mark/measure create named timeline entries. |
| 78 | [Drag-and-Drop File Zone](078-drag-drop-file-zone/README.md) | File drops use dragenter/dragover (preventDefault), drop, and event.dataTransfer.files. |
| 79 | [Drag Ghost and Drop Effect](079-drag-ghost-and-effect/README.md) | setDragImage customizes the drag preview; dropEffect/effectAllowed negotiate copy vs move during dragover. |
| 80 | [IntersectionObserver: Lazy Images](080-intersectionobserver-lazy-images/README.md) | IntersectionObserver reports when elements enter the viewport (by threshold/rootMargin) without scroll handlers. |
| 81 | [IntersectionObserver: Infinite Scroll](081-intersectionobserver-infinite-scroll/README.md) | A sentinel element observed at the list end triggers loading the next page as it nears view. |
| 82 | [Custom Events with detail](082-custom-events-detail/README.md) | new CustomEvent(type, { detail, bubbles }) dispatches typed, data-carrying events through the DOM tree. |
| 83 | [An EventTarget Pub/Sub Bus](083-eventtarget-pubsub-bus/README.md) | Any EventTarget (not just DOM nodes) can dispatch and listen, making a decoupled in-app event bus. |
| 84 | [Error Subclassing Hierarchy](084-error-subclassing-hierarchy/README.md) | Extending Error (with correct name and prototype handling) creates typed errors catchable by class. |
| 85 | [Error cause and AggregateError](085-error-cause-and-aggregate/README.md) | new Error(msg, { cause }) chains the underlying error; AggregateError bundles several failures into one. |
| 86 | [Pipe and Compose](086-pipe-and-compose/README.md) | Function composition chains unary functions; pipe applies left-to-right, compose right-to-left, built on reduce/reduceRight. |
| 87 | [Trampoline for Deep Recursion](087-trampoline-deep-recursion/README.md) | A trampoline turns tail-recursive steps into a loop of returned thunks, avoiding stack overflow. |
| 88 | [Immutable Updates with Sharing](088-immutable-update-structural-sharing/README.md) | Immutable updates copy only the changed path, reusing untouched branches by reference. |
| 89 | [MutationObserver DOM Watcher](089-mutationobserver-dom-watcher/README.md) | MutationObserver batches DOM change records (childList, attributes, characterData) instead of polling. |
| 90 | [requestAnimationFrame Animation Loop](090-requestanimationframe-loop/README.md) | requestAnimationFrame schedules a callback before each repaint, receiving a timestamp for delta-based motion. |
| 91 | [BroadcastChannel Cross-Tab Sync](091-broadcastchannel-cross-tab/README.md) | BroadcastChannel posts messages to other same-origin contexts (tabs) but never back to the sender. |
| 92 | [Fetch Retry with Backoff](092-fetch-retry-backoff/README.md) | Retrying failed requests with exponential backoff and jitter balances resilience against hammering a server. |
| 93 | [A Finite State Machine](093-finite-state-machine/README.md) | A state machine models behavior as states plus a transition table; invalid transitions are rejected by construction. |
| 94 | [A Reactive Store with Subscribers](094-reactive-store-with-subscribers/README.md) | A store holds state, applies updates immutably, and notifies subscribed listeners with the new state. |
| 95 | [Plugin Registry Architecture](095-plugin-registry-architecture/README.md) | A registry decouples a core from extensions: plugins register by name and the core invokes them by contract. |
| 96 | [A Tiny Client Router](096-tiny-client-router/README.md) | History API routing maps location.pathname to views, using pushState for navigation and popstate for back/forward. |
| 97 | [Event-Sourced Counter](097-event-sourced-counter/README.md) | Event sourcing stores the log of events as truth and derives state by folding (reducing) the log. |
| 98 | [Async Middleware Pipeline](098-async-middleware-pipeline/README.md) | Middleware composition runs async steps in sequence around a shared context, each deciding to continue or halt. |
| 99 | [Offline Fetch Queue](099-offline-fetch-queue/README.md) | A durable outbox queues failed mutations and replays them in order when connectivity returns. |
| 100 | [Capstone: Widget Dashboard Loader](100-capstone-widget-dashboard/README.md) | A capstone composing dynamic import(), custom events, IntersectionObserver and a store into one small architecture. |


