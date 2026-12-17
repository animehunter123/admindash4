
# TypeScript

TypeScript past the utility-type basics: deep generics, exhaustive unions, precise DOM and drag-and-drop typing, hand-rolled runtime validation, and typed mini-projects. Hint-only and strict throughout.

Hint-only exercises — no solutions are included. Work in learning order.

| # | Exercise | Concept |
|---|----------|---------|
| 26 | [keyof: Asking an Object for Its Keys](026-generic-constraint-keyof/README.md) | T extends keyof O constrains a generic to actual keys of an object type, making get(obj, key) fully type-safe. |
| 27 | [Inference Follows the Callback](027-generic-inference-from-callback/README.md) | TypeScript infers a generic from a callback's return type, so mapWith<T, U>(items, fn) needs no explicit type arguments at call sites. |
| 28 | [Conditional Types: Is It a List?](028-conditional-type-is-array/README.md) | T extends U ? X : Y picks a type by assignability, the basis of most type-level programming. |
| 29 | [infer: Pickpocketing Types](029-infer-unwrap-promise-and-fn/README.md) | infer extracts inner types from Promise<T>, (args) => R and [first, ...rest] positions inside conditional types. |
| 30 | [Getters for Everything](030-mapped-type-getters/README.md) | A mapped type { [K in keyof T as `get${Capitalize<K & string>}`]: () => T[K] } renames keys and reshapes values in one pass. |
| 31 | [Peeling Off the Question Marks, Deeply](031-mapped-modifiers-deep-required/README.md) | Mapped-type modifiers (-? and -readonly) remove optionality, and recursing into nested objects makes the transformation deep. |
| 32 | [Keeping Only the String Keys' Values](032-key-remapping-filter-keys/README.md) | Remapping a key to never in the `as` clause filters properties out of a mapped type by their value type. |
| 33 | [Routes You Can Only Spell Right](033-template-literal-route-types/README.md) | Template literal types build string unions like `/nodes/${number}` so only well-shaped route strings type-check. |
| 34 | [Generics With a Sensible Default](034-generic-defaults-and-fallback/README.md) | A generic parameter can declare a default (T = string) used when inference has nothing to work from. |
| 35 | [Tuples That Glue Themselves](035-variadic-tuple-concat/README.md) | Variadic tuple types [...A, ...B] type concat and zip operations with exact per-position element types. |
| 36 | [A Repository That Stores Anything (Typed)](036-generic-repository-class/README.md) | A generic class Repository<T extends { id: number }> gives CRUD methods whose types all flow from the single parameter T. |
| 37 | [satisfies: Check Without Widening](037-satisfies-operator-precision/README.md) | value satisfies Type validates a literal against a type while keeping its narrow inferred type, unlike an annotation which widens it. |
| 38 | [The never Tripwire](038-exhaustive-switch-never/README.md) | Assigning the narrowed remainder to a never parameter in a switch default turns a missed union case into a compile error. |
| 39 | [Result<T, E>: Errors as Values](039-result-type-discriminated/README.md) | A discriminated Result union ({ ok: true, value } | { ok: false, error }) makes failure a type-checked branch instead of a thrown surprise. |
| 40 | [Narrowing by Status Code](040-api-response-status-union/README.md) | A union discriminated by a numeric status literal lets a client narrow payload shapes per response kind. |
| 41 | [Actions a Reducer Can't Misread](041-reducer-actions-discriminated/README.md) | A discriminated union of action objects gives each reducer case exactly the payload fields that action carries. |
| 42 | [When Narrowing Lies to You](042-union-narrowing-pitfalls/README.md) | Narrowing is invalidated by closures and mutable let bindings: a check outside a callback does not narrow inside it. |
| 43 | [Extract: Fishing One Member Out](043-extract-payload-by-kind/README.md) | Extract<Union, { kind: 'x' }> isolates one union member so helpers can demand exactly that variant. |
| 44 | [Tree Events, Every One Accounted For](044-discriminated-tree-events/README.md) | UI event unions (select, expand, rename, drop) discriminated by type let one dispatch function handle a whole widget's interactions exhaustively. |
| 45 | [asserts x is T: Teaching the Compiler](045-assertion-function-is/README.md) | An assertion function (function f(x: unknown): asserts x is T) narrows its argument for all following code when it does not throw. |
| 46 | [mustBe: Assertions About Conditions](046-assertion-condition-must-be/README.md) | asserts condition (without 'is') asserts any boolean expression, narrowing via the facts that expression established. |
| 47 | [filter() That Actually Narrows](047-typed-filter-predicate/README.md) | Passing a type-guard predicate to Array.filter narrows the result array's element type; a plain boolean predicate does not. |
| 48 | [Guards That Team Up](048-guard-composition-and-or/README.md) | Small guards compose: and(a, b) and or(a, b) combinators build complex checks while preserving narrowing information where possible. |
| 49 | [Trust No JSON: Validate by Hand](049-hand-rolled-json-validation/README.md) | Runtime validation of unknown data is a chain of typeof/instanceof/Array.isArray checks mirrored by a guard's type predicate. |
| 50 | [Branded IDs: Numbers That Know Their Job](050-branded-id-types/README.md) | A brand (number & { readonly __brand: 'NodeId' }) makes structurally identical numbers incompatible across domains at compile time. |
| 51 | [querySelector Knows Its Tags](051-queryselector-element-map/README.md) | document.querySelector has overloads keyed by tag name via HTMLElementTagNameMap, and a generic form for custom selectors. |
| 52 | [target Is a Liar, currentTarget Is Not](052-event-target-vs-currenttarget/README.md) | event.target is the deepest element hit (typed as EventTarget | null in generic handlers) while currentTarget is the element the listener is attached to. |
| 53 | [FormData In, Typed Object Out](053-formdata-to-typed-object/README.md) | FormData entries are string | File values; converting them into a typed form model requires per-field extraction and validation. |
| 54 | [dataset: Strings All the Way Down](054-dataset-typing-domstringmap/README.md) | element.dataset is a DOMStringMap: every value is string | undefined, so numeric ids must be parsed and validated at the boundary. |
| 55 | [CustomEvent<T>: Payloads With Types](055-custom-event-detail-typing/README.md) | CustomEvent<T> types the detail payload; dispatching and listening with the same T keeps producer and consumer in sync. |
| 56 | [Keyboard Shortcuts, Precisely Typed](056-keyboard-event-shortcuts/README.md) | KeyboardEvent carries key, modifiers and repeat; a typed shortcut map (Record<string, handler>) turns keydown handling into data. |
| 57 | [Watching the DOM Change Its Mind](057-mutation-observer-typing/README.md) | MutationObserver callbacks receive MutationRecord[] whose type field discriminates attributes/childList/characterData records. |
| 58 | [closest(), But It Returns the Right Type](058-closest-generic-helper/README.md) | Element.closest returns Element | null regardless of selector; a generic helper constrained by the tag map restores precise types. |
| 59 | [dataTransfer Is Always 'Maybe'](059-drag-datatransfer-null-safety/README.md) | DragEvent.dataTransfer is typed DataTransfer | null because some events and browsers lack it; every access needs a guard. |
| 60 | [Before, After, or Inside?](060-dragover-position-calc-typed/README.md) | A dragover handler computes insertion position from the pointer's offset within the target rect (getBoundingClientRect) — pure geometry over typed DOM values. |
| 61 | [A Ghost Worth Dragging](061-drag-ghost-image-element/README.md) | dataTransfer.setDragImage(element, x, y) replaces the default drag preview with a cloned element that must exist in the document to render. |
| 62 | [Dragging Without Drag Events](062-pointer-events-drag-fallback/README.md) | Pointer events (pointerdown/move/up plus setPointerCapture) implement drag on elements and touch devices where HTML5 drag-and-drop does not reach. |
| 63 | [Dropping Actual Files](063-file-drop-datatransfer-items/README.md) | A file drop arrives via dataTransfer.files (FileList) and items (DataTransferItemList); Files are narrowed from items by kind and getAsFile(). |
| 64 | [fetch, But It Must Prove Itself](064-fetch-with-validator-param/README.md) | A generic fetch taking a guard (x: unknown) => x is T turns untyped JSON into Promise<T> with the validation built into the call. |
| 65 | [A Pocket Zod, Handmade](065-mini-schema-combinators/README.md) | Validator combinators (string(), number(), object({...}), arrayOf(...)) are functions returning guards, composed to describe whole payloads. |
| 66 | [Validating a Tree, All the Way Down](066-recursive-node-validation/README.md) | Recursive data needs recursive validation: a folder guard calls the node guard on every child, with the function referencing itself. |
| 67 | [Different Shapes per Status](067-validate-by-http-status/README.md) | Pairing status checks with per-status guards reconstructs a discriminated ApiResponse union from a raw fetch Response. |
| 68 | [fetch With a Deadline](068-abort-controller-timeout-fetch/README.md) | AbortController plus setTimeout gives fetch a timeout; AbortSignal.timeout(ms) is the modern one-liner where available. |
| 69 | [Four Ways fetch Can Ruin Your Day](069-fetch-error-taxonomy-result/README.md) | Network failure, HTTP error status, invalid JSON and failed validation are four distinct failure classes deserving a typed taxonomy instead of one catch-all Error. |
| 70 | [Try Again, But Typed](070-retry-generic-fetch/README.md) | A generic retry helper wraps any () => Promise<T>, preserving T while adding attempt limits and backoff. |
| 71 | [An Event Emitter That Knows Its Events](071-typed-event-emitter-map/README.md) | An event-map generic (Emitter<Events>) types on/emit per event name: Events[K] is the payload type for event K. |
| 72 | [Listen Once, Leave Cleanly](072-emitter-once-and-unsubscribe/README.md) | on() returning an unsubscribe function and a once() variant are lifecycle features whose types mirror on()'s per-event payload typing. |
| 73 | [Emitting to Async Listeners](073-async-emitter-await-all/README.md) | When handlers return promises, emit can collect and await them, surfacing failures as an AggregateError or first rejection. |
| 74 | [A Builder That Remembers What You Set](074-fluent-builder-accumulating-type/README.md) | A phantom generic tracking set keys (Builder<Set extends string>) lets build() demand required fields at compile time. |
| 75 | [Selecting Columns, Keeping Types](075-query-builder-select-columns/README.md) | A select(...cols) builder generic over row type and picked keys returns Pick<Row, K> projections end to end. |
| 76 | [Forms Described Once, Typed Everywhere](076-form-builder-typed-fields/README.md) | A form builder keyed by a fields record derives both the values type and per-field error type from one declaration. |
| 77 | [Merging Into Window, Politely](077-declaration-merging-window/README.md) | Interface declaration merging lets a .d.ts augment Window with your app's globals (feature flags, injected config) in a typed way. |
| 78 | [Adopting an Untyped Library](078-declare-module-untyped-lib/README.md) | declare module 'name' in a .d.ts gives an untyped package a typed surface tailored to exactly the functions you use. |
| 79 | [Teaching TypeScript About htmx](079-augment-htmx-global-types/README.md) | Module/global augmentation can add htmx's global and its custom event details to the type environment of a project that loads htmx via a script tag. |
| 80 | [Indexing Is a Promise You Can't Keep](080-no-unchecked-indexed-access/README.md) | noUncheckedIndexedAccess makes every index read T | undefined, forcing guards where code previously assumed presence. |
| 81 | [Absent Is Not undefined (If You Say So)](081-exact-optional-property-types/README.md) | exactOptionalPropertyTypes distinguishes a missing property from one present with value undefined, changing what assignments compile. |
| 82 | [Constructors That Must Finish the Job](082-strict-class-initialisation/README.md) | strictPropertyInitialization requires every class property to be set in the constructor or declared definite/optional; useUnknownInCatchVariables makes catch bindings unknown. |
| 83 | [override: Say What You Are Replacing](083-no-implicit-override-and-readonly/README.md) | noImplicitOverride forces the override keyword on subclass members replacing a base member, catching rename drift between classes. |
| 84 | [import type, or Pay at Runtime](084-verbatim-module-syntax-imports/README.md) | verbatimModuleSyntax requires type-only imports to use import type, so bundlers never emit phantom runtime imports for pure types. |
| 85 | [A Build Script With Types](085-esbuild-build-script-typed/README.md) | esbuild's JS API is fully typed: build(options: BuildOptions) validates entry points, outfile, bundle and minify flags at compile time in your build script. |
| 86 | [Lazy Modules, Typed Arrivals](086-dynamic-import-lazy-module/README.md) | Dynamic import() returns Promise<typeof import('./mod')>, so lazily loaded code keeps full typing without eager bundling. |
| 87 | [import.meta.env, Declared](087-import-meta-env-typing/README.md) | ImportMeta augmentation (interface ImportMetaEnv + ImportMeta) types build-time environment values like VITE_API_BASE. |
| 88 | [Every Swap Mode, Handled](088-htmx-swap-mode-map/README.md) | htmx swap styles form a closed string union; a Record<SwapMode, handler> map forces a handler per mode at compile time. |
| 89 | [Building hx-* Attributes From Typed Props](089-hx-attributes-props-builder/README.md) | A typed props object for htmx attributes (hx-get, hx-target, hx-swap, hx-trigger) can be serialized to an attribute string with per-key value types. |
| 90 | [Listening for htmx's Own Events](090-htmx-after-swap-event-typing/README.md) | htmx fires lifecycle events (htmx:afterSwap, htmx:afterRequest) whose detail payloads can be typed via a CustomEvent map and a typed listener helper. |
| 91 | [Out-of-Band Swaps, In-Band Types](091-oob-swap-fragment-ids/README.md) | Out-of-band fragments carry hx-swap-oob and an id matching a page element; typing fragment builders by target id keeps OOB updates consistent. |
| 92 | [Boosted Navigation Without Losing Your Place](092-boosted-nav-state-typing/README.md) | hx-boost turns links into AJAX navigation with history pushes; client state (scroll, open folders) must be captured and restored around swaps in a typed shape. |
| 93 | [Mini-Project: The Undo Stack](093-mini-project-typed-undo-stack/README.md) | A generic UndoStack<T> stores past/present/future states; undo/redo are stack moves with precise types and empty-stack behavior in the type or the return. |
| 94 | [Undo, With an Audience](094-undo-stack-events-and-branching/README.md) | Combining the undo stack with a typed emitter turns state changes into observable events (change with source: 'push' | 'undo' | 'redo'). |
| 95 | [Mini-Project: The Bookmarks Tree Model](095-typed-tree-model-bookmarks/README.md) | A recursive discriminated union models a bookmarks tree where folders contain children and links carry URLs — the admindash data shape, fully typed. |
| 96 | [Walking the Tree, Returning Anything](096-tree-visitor-generic-return/README.md) | A generic visitor (visit<T>(node, handlers): T) lets each traversal compute a different result type through the same recursive walk. |
| 97 | [Moving Nodes Without Eating the Tree](097-tree-move-cycle-safe/README.md) | A move operation must refuse to drop a folder into its own descendant; expressing the operation as data (a MoveOp) separates validation from mutation. |
| 98 | [An Index Over the Tree](098-tree-search-index-typed/README.md) | A search index is a Map<id, { node, path, haystack }> built once from the tree, making lookups and ranked substring search O(index) instead of O(tree). |
| 99 | [Mini-Project: Kanban, Typed to the Card](099-typed-kanban-board-model/README.md) | A kanban model composes the track's tools: discriminated card events, immutable reducer moves, and a generic repository-free state shape. |
| 100 | [Capstone: Typed Bookmark Manager Core](100-capstone-typed-bookmark-manager/README.md) | The capstone composes the whole track: tree model, validation, undo, search index, emitter and DOM/drag typing in one strict, any-free core module. |


