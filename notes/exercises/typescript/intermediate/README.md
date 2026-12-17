
# TypeScript — Intermediate

Generics, utility and mapped types, narrowing, and DOM and fetch typing as used in a real htmx + TypeScript frontend. Hint-only builds that make the compiler do the heavy lifting.

Hint-only exercises — no solutions are included. Work in learning order.

| # | Exercise | Concept |
|---|----------|---------|
| 1 | [The Badge That Only Takes Names](001-constrained-identity-badge/README.md) | Generic constraints with <T extends { name: string }>. |
| 2 | [Two Knobs, One Machine](002-two-parameter-key-value/README.md) | Functions with multiple independent type parameters <K, V>. |
| 3 | [The Menu That Reads Your Mind](003-callback-inference-menu/README.md) | Type inference flowing from a generic argument into its callback parameter. |
| 4 | [Picking Locks With keyof](004-keyof-safe-getter/README.md) | keyof constraints: getProp<T, K extends keyof T>(obj: T, key: K): T[K]. |
| 5 | [The Very Picky Sieve](005-generic-filter-sieve/README.md) | Generic array functions preserving element type through filter-style APIs. |
| 6 | [A Stack of Toasts](006-generic-stack-toasts/README.md) | Generic classes with a type parameter shared by all methods. |
| 7 | [First Panel In, First Panel Out](007-generic-queue-panels/README.md) | Generic classes modeling FIFO behavior with typed dequeue. |
| 8 | [Building Records Key by Key](008-record-builder-settings/README.md) | Constructing a Record<K, V> incrementally with a generic builder function. |
| 9 | [The Factory Needs a Key](009-generic-factory-new-constraint/README.md) | Constraining a type parameter to constructable types with new () => T. |
| 10 | [Merging Two Lunchboxes](010-generic-merge-config/README.md) | Intersection types from two generic parameters: A & B. |
| 11 | [Plucking One Column](011-generic-pluck-column/README.md) | Combining keyof, indexed access, and map over a generic array. |
| 12 | [Sorting the Junk Drawer](012-generic-groupby-folder/README.md) | Generic grouping into Record<string, T[]> keyed by a derived string. |
| 13 | [Success, Failure, No Shrugging](013-generic-result-type/README.md) | A reusable generic Result<T, E> discriminated union. |
| 14 | [A Loudspeaker With a Guest List](014-typed-event-emitter/README.md) | Generic event maps: Emitter<Events> with keyof-typed emit and on. |
| 15 | [The Cache That Forgets Politely](015-generic-async-cache/README.md) | Generic async caching with Promise<T> stored per string key. |
| 16 | [No More Optional Excuses](016-required-deep-clean-config/README.md) | The Required<T> utility type removing optionality. |
| 17 | [Look, Do Not Touch](017-readonly-frozen-tree/README.md) | The Readonly<T> utility type and readonly properties. |
| 18 | [The Bouncer Omits the Password](018-omit-secret-fields/README.md) | The Omit<T, K> utility type for subtracting properties. |
| 19 | [Excluding the Nuclear Button](019-exclude-admin-actions/README.md) | The Exclude<T, U> utility type removing union members. |
| 20 | [Extracting the Common Ground](020-extract-shared-events/README.md) | The Extract<T, U> utility type keeping only matching union members. |
| 21 | [No Ghosts in the Results](021-nonnullable-search-results/README.md) | The NonNullable<T> utility type stripping null and undefined. |
| 22 | [What Did That Function Give Back?](022-returntype-of-seed/README.md) | The ReturnType<F> utility type deriving a type from a function. |
| 23 | [Borrowing Someone Else's Parameters](023-parameters-of-handler/README.md) | The Parameters<F> utility type extracting a function's parameter tuple. |
| 24 | [Unwrapping the Promise Onion](024-awaited-fetch-payload/README.md) | The Awaited<T> utility type recursively unwrapping promises. |
| 25 | [Instances Without New-ing It Yourself](025-instancetype-plugin/README.md) | The InstanceType<C> utility type deriving an instance from a constructor type. |
| 26 | [Whose this Is It Anyway?](026-thisparametertype-method/README.md) | The ThisParameterType<F> utility type extracting an explicit this type. |
| 27 | [The Edit Form Diet Plan](027-pick-partial-edit-form/README.md) | Composing Pick and Partial to build precise form-state types. |
| 28 | [One Handler Per Verb](028-record-of-handlers/README.md) | Record<K, V> with a literal-union key forcing completeness. |
| 29 | [Every Feature Gets a Flag](029-mapped-boolean-flags/README.md) | Mapped types: { [K in keyof T]: boolean }. |
| 30 | [Thawing the Frozen Config](030-mapped-remove-readonly/README.md) | The -readonly modifier in mapped types removing readonly. |
| 31 | [Optional? Not Anymore](031-mapped-remove-optional/README.md) | The -? modifier in mapped types removing optionality. |
| 32 | [Renaming Keys With as](032-mapped-key-remap-prefix/README.md) | Key remapping in mapped types using the as clause. |
| 33 | [Getters for Everything](033-mapped-getters/README.md) | Mapped types generating get<Key> method signatures with remapped keys. |
| 34 | [onSave, onDelete, onEverything](034-mapped-event-handlers/README.md) | Mapped types building handler props from an event payload map. |
| 35 | [Everything Can Be Empty (Briefly)](035-mapped-nullable-form/README.md) | Mapped types transforming value types: { [K in keyof T]: T[K] | null }. |
| 36 | [Writing Your Own Readonly](036-mapped-to-readonly-props/README.md) | Implementing Readonly from scratch as a homomorphic mapped type. |
| 37 | [Is It an Array? Ask the Type](037-conditional-is-array/README.md) | Conditional types: T extends unknown[] ? true : false. |
| 38 | [Fishing the Element Out](038-infer-element-type/README.md) | The infer keyword inside conditional types extracting array element types. |
| 39 | [DIY ReturnType](039-infer-function-return/README.md) | Using infer in a function-type pattern to extract a return type. |
| 40 | [Flattening the Nested Toolbox](040-conditional-flatten/README.md) | Conditional types with infer flattening one level of nesting. |
| 41 | [One Type Walks In, Many Walk Out](041-distributive-conditional-toarray/README.md) | Distributive conditional types over union type parameters. |
| 42 | [The Prop Type Detective](042-conditional-prop-type/README.md) | Conditional types selecting a property type by key with fallback. |
| 43 | [Shapes That Confess Their Kind](043-discriminated-shape-area/README.md) | Discriminated unions with a literal kind discriminant and switch narrowing. |
| 44 | [Loading, Loaded, or Loudly Broken](044-discriminated-api-result/README.md) | Discriminated unions modeling async UI states. |
| 45 | [The never Tripwire](045-exhaustive-never-check/README.md) | Exhaustiveness checking with a never-typed default branch. |
| 46 | [Folders, Links, and Nothing Else](046-discriminated-tree-node/README.md) | Discriminated unions for recursive tree node kinds. |
| 47 | [Drag States, Honestly Labeled](047-discriminated-drag-state/README.md) | Discriminated unions modeling drag-and-drop interaction states. |
| 48 | [Toasts With Undo, Typed](048-discriminated-toast-action/README.md) | Discriminated unions for action payloads with variant-specific fields. |
| 49 | [Every Page, Named and Numbered](049-route-union-pages/README.md) | Discriminated unions for routes with per-route parameters. |
| 50 | [The Bouncer Checks IDs](050-type-guard-is-folder/README.md) | User-defined type guards with the is return-type predicate. |
| 51 | [Assert First, Ask Never](051-assertion-function-requires/README.md) | Assertion functions with asserts signatures. |
| 52 | [Trust No JSON](052-guard-unknown-json/README.md) | Type guards validating unknown data at a boundary. |
| 53 | [The in Crowd](053-in-operator-narrowing/README.md) | Narrowing with the in operator on union types lacking a discriminant. |
| 54 | [Catching Errors by Species](054-instanceof-guard-errors/README.md) | Narrowing with instanceof for class-based unions. |
| 55 | [Fishing Strings From Soup](055-array-filter-guard-strings/README.md) | Inline type-guard predicates narrowing mixed arrays via filter. |
| 56 | [querySelector, But It Knows](056-dom-query-generic-wrapper/README.md) | Generic DOM wrappers returning element-specific types. |
| 57 | [Every Element Has a Surname](057-dom-element-specific-types/README.md) | Element-specific DOM interfaces: HTMLInputElement, HTMLButtonElement, HTMLFormElement. |
| 58 | [Listening With the Right Ears](058-event-map-listener/README.md) | HTMLElementEventMap giving per-event listener payload types. |
| 59 | [data-* Attributes, Typed-ish](059-dataset-typed-access/README.md) | DOMStringMap and dataset access patterns with narrowing. |
| 60 | [The Form's Named Guests](060-form-elements-collection/README.md) | HTMLFormControlsCollection and named form element access. |
| 61 | [Dragging Typed Baggage](061-drag-datatransfer-typing/README.md) | DragEvent and DataTransfer typing: setData/getData/effectAllowed. |
| 62 | [Custom Events With Payloads](062-custom-event-typed/README.md) | CustomEvent<T> and augmenting the event map for typed dispatch. |
| 63 | [fetchJson, the Typed Butler](063-generic-fetch-json/README.md) | Generic fetch wrappers: async function fetchJson<T>(url: string): Promise<T>. |
| 64 | [Pulling the Plug Politely](064-fetch-abort-signal/README.md) | AbortController and AbortSignal typing for cancellable fetches. |
| 65 | [Errors With a Status Code](065-fetch-error-typed/README.md) | Custom error classes and narrowing fetch failures by type. |
| 66 | [FormData, Decanted](066-formdata-typed-extraction/README.md) | Extracting typed values from FormData's string | File union. |
| 67 | [Query Strings Without Tears](067-urlsearchparams-builder/README.md) | URLSearchParams construction and typed parameter objects. |
| 68 | [Declaring the Undo Wizard](068-window-global-dts-undo/README.md) | Declaration files (.d.ts) and declare global augmenting Window. |
| 69 | [Teaching an Old Library New Props](069-module-augmentation-htmx/README.md) | Module augmentation via declare module extending a library's types. |
| 70 | [Importing Files That Are Not Code](070-ambient-module-assets/README.md) | Ambient module declarations with wildcards for asset imports. |
| 71 | [The Input That Might Not Exist](071-strict-null-search-input/README.md) | Strict null checks: narrowing HTMLElement | null from getElementById. |
| 72 | [Chains, Guards, and Honesty](072-optional-chaining-vs-guard/README.md) | Optional chaining (?.) and nullish coalescing (??) with precise result types. |
| 73 | [Trust Me, It Is Assigned (Proven)](073-definite-assignment-init/README.md) | Definite assignment and narrowing via initialization functions. |
| 74 | [satisfies: Checked, Not Widened](074-satisfies-config-table/README.md) | The satisfies operator validating a literal against a type without widening it. |
| 75 | [A Registry That Keeps Its Shape](075-satisfies-panel-registry/README.md) | Using satisfies with a config type to preserve literal inference for lookups. |
| 76 | [Directions, set in Stone](076-const-assertion-directions/README.md) | as const assertions producing readonly literal tuple and object types. |
| 77 | [IDs With a Brand On Them](077-branded-node-id/README.md) | Branded (nominal) types via intersection with a unique symbol brand. |
| 78 | [URLs Shall Not Pass as Paths](078-branded-url-and-path/README.md) | Multiple branded string types preventing cross-assignment. |
| 79 | [Milliseconds, Not Seconds, Officer](079-branded-milliseconds/README.md) | Branded number types for units. |
| 80 | [The Builder That Chains Itself](080-fluent-query-builder/README.md) | Fluent interfaces returning this for chainable typed builders. |
| 81 | [A Builder That Remembers What You Set](081-generic-builder-state/README.md) | Generic builders accumulating state in the type via intersection on each step. |
| 82 | [Toast, Assembled to Order](082-fluent-toast-builder/README.md) | Fluent builder with optional steps and a terminal build returning a discriminated type. |
| 83 | [Mini-Project: The Typed Undo Manager](083-typed-undo-manager-project/README.md) | Mini-project combining generics, discriminated unions, and a stack. |
| 84 | [Mini-Project: Drag Model for Two Trees](084-typed-tree-drag-model-project/README.md) | Mini-project modeling drag between two trees with branded ids and state unions. |
| 85 | [Mini-Project: A Search Index That Scores](085-typed-search-index-project/README.md) | Mini-project with generics, Records, and narrowing over indexed entries. |
| 86 | [Mini-Project: Pub/Sub Post Office](086-typed-pubsub-project/README.md) | Mini-project generalizing the typed Emitter with unsubscribe handles. |
| 87 | [Mini-Project: A Tiny Typed Store](087-typed-store-project/README.md) | Mini-project: generic state container with keyof-typed set and subscribe. |
| 88 | [Mini-Project: Routes Without Typos](088-typed-router-project/README.md) | Mini-project using const assertions, template literal types, and narrowing. |
| 89 | [Mini-Project: One Modal at a Time](089-typed-modal-manager-project/README.md) | Mini-project: discriminated union state machine for modal management. |
| 90 | [Mini-Project: Shortcut Registry](090-typed-keyboard-shortcuts-project/README.md) | Mini-project: Record over a literal key union with KeyboardEvent narrowing. |
| 91 | [Mini-Project: localStorage, But Typed](091-typed-localstorage-project/README.md) | Mini-project: generic storage wrapper with a schema map and JSON guards. |
| 92 | [Mini-Project: Validators That Narrow](092-typed-validation-project/README.md) | Mini-project combining type guards into a validation pipeline returning Result. |
| 93 | [Mini-Project: Sort by Any Column](093-typed-table-sorter-project/README.md) | Mini-project: generic sorting keyed by keyof with comparable value narrowing. |
| 94 | [Mini-Project: Command Palette Core](094-typed-command-palette-project/README.md) | Mini-project: generic command registry with fuzzy-ish filtering and typed contexts. |
| 95 | [Mini-Project: Panel Loader With Abort](095-typed-panel-loader-project/README.md) | Mini-project combining fetchJson, AbortSignal, and async state unions. |
| 96 | [Mini-Project: Form State With Dirty Tracking](096-typed-form-state-project/README.md) | Mini-project: mapped types for touched/dirty maps over a form's fields. |
| 97 | [Mini-Project: Walking the Tree, Typed](097-typed-tree-walker-project/README.md) | Mini-project: recursive generics over a discriminated tree union with visitors. |
| 98 | [Declaring a Global Store Into Existence](098-declaration-merge-global-store/README.md) | Declaration merging across .d.ts files for a global app namespace. |
| 99 | [Capstone Types: Async Props Only](099-conditional-mapped-capstone-types/README.md) | Combining conditional and mapped types to filter keys by value type. |
| 100 | [Capstone: A Typed Plugin System](100-capstone-dashboard-plugin-system/README.md) | Capstone combining generics, event maps, branded ids, satisfies, and declaration merging. |


