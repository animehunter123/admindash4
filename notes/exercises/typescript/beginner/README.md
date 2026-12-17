
# TypeScript — Basic

From-zero TypeScript for JavaScript developers: annotations, narrowing, DOM typing, classes, generics, and utility types, ending in small typed projects. Every exercise is hints-only, so the typing practice is genuinely yours.

Hint-only exercises — no solutions are included. Work in learning order.

| # | Exercise | Concept |
|---|----------|---------|
| 1 | [Hello, Types](001-hello-types/README.md) | Annotating a variable with an explicit type using colon syntax. |
| 2 | [Let TypeScript Guess](002-let-typescript-guess/README.md) | Type inference: TypeScript deduces a variable's type from its initial value. |
| 3 | [The Three Basics](003-the-three-basics/README.md) | The primitive types string, number, and boolean. |
| 4 | [No More any-thing Goes](004-no-more-any-thing/README.md) | Why the any type disables checking and why a specific type is safer. |
| 5 | [A List With Rules](005-a-list-with-rules/README.md) | Typing arrays with the element type followed by square brackets. |
| 6 | [Tuple Trouble at the Café](006-tuple-trouble-at-the-cafe/README.md) | Tuples: fixed-length arrays where each position has its own type. |
| 7 | [Object, Annotated](007-object-annotated/README.md) | Annotating an object literal inline with property types. |
| 8 | [Meet Interface](008-meet-interface/README.md) | Declaring a reusable object shape with an interface. |
| 9 | [Alias Acquired](009-alias-acquired/README.md) | Creating a named type with a type alias. |
| 10 | [Maybe It's There](010-maybe-its-there/README.md) | Optional properties marked with a question mark in a type. |
| 11 | [Read-Only Relics](011-read-only-relics/README.md) | The readonly modifier prevents reassignment of a property after creation. |
| 12 | [Union Station](012-union-station/README.md) | Union types allow a value to be one of several types, separated by a pipe. |
| 13 | [Literally That Value](013-literally-that-value/README.md) | Literal types restrict a variable to exact values. |
| 14 | [Narrow Escape: typeof](014-narrow-escape-typeof/README.md) | Type narrowing with a typeof type guard inside a conditional. |
| 15 | [Function, Fully Typed](015-function-fully-typed/README.md) | Annotating function parameters and the return type. |
| 16 | [Optional Guest Parameter](016-optional-guest-parameter/README.md) | Optional function parameters marked with a question mark. |
| 17 | [Default Dessert](017-default-dessert/README.md) | Default parameter values make a parameter optional and supply a fallback. |
| 18 | [Returns Nothing: void](018-returns-nothing-void/README.md) | The void return type for functions that perform an action but return no value. |
| 19 | [Never Say Never](019-never-say-never/README.md) | The never type for functions that always throw or never finish. |
| 20 | [Enum Emporium](020-enum-emporium/README.md) | Numeric enums group related named constants. |
| 21 | [Union Literals Fight Back](021-union-literals-fight-back/README.md) | A union of string literals as a lightweight alternative to an enum. |
| 22 | [Extending Interfaces](022-extending-interfaces/README.md) | An interface can extend another interface and inherit its properties. |
| 23 | [Intersection Intersection](023-intersection-intersection/README.md) | Intersection types combine several types into one with the ampersand operator. |
| 24 | [Bookmark Shelf](024-bookmark-shelf/README.md) | Typing an array of objects using an interface as the element type. |
| 25 | [DOM Treasure Hunt](025-dom-treasure-hunt/README.md) | querySelector with a generic type argument returns a specific element type or null. |
| 26 | [Cast With Care](026-cast-with-care/README.md) | Type assertions with the as keyword tell the compiler a more specific type. |
| 27 | [Click, Typed](027-click-typed/README.md) | Typing event handler parameters with built-in event types such as MouseEvent. |
| 28 | [Unknown Parcel](028-unknown-parcel/README.md) | The unknown type accepts anything but forces a check before use. |
| 29 | [JSON, But Safely](029-json-but-safely/README.md) | JSON.parse returns any, so assigning its result through unknown forces validation. |
| 30 | [Class Act](030-class-act/README.md) | Declaring classes with typed fields and a typed constructor. |
| 31 | [Private Diary, Public Cover](031-private-diary-public-cover/README.md) | Access modifiers private and public control what code outside a class may touch. |
| 32 | [Generic Jar](032-generic-jar/README.md) | A generic function uses a type parameter so it works with any type while preserving it. |
| 33 | [Generic List Keeper](033-generic-list-keeper/README.md) | Generic arrays: a function accepting T[] and returning T or T[]. |
| 34 | [Partial Packing List](034-partial-packing-list/README.md) | The Partial utility type makes every property of a type optional. |
| 35 | [Pick Your Toppings](035-pick-your-toppings/README.md) | The Pick utility type builds a new type from selected properties of another. |
| 36 | [Record Collection](036-record-collection/README.md) | The Record utility type types a dictionary with known keys and a uniform value type. |
| 37 | [Strict Mode Detective](037-strict-mode-detective/README.md) | The strict flag in tsconfig enables checks such as strictNullChecks and noImplicitAny. |
| 38 | [Modules: Export the Goods](038-modules-export-the-goods/README.md) | Exporting and importing named bindings between TypeScript modules. |
| 39 | [Type the Form](039-type-the-form/README.md) | Typing form field values collected from input elements. |
| 40 | [Bookmark Model, Take One](040-bookmark-model-take-one/README.md) | Combining an interface, an optional property, and a literal-union property in one model. |
| 41 | [String or Number ID](041-string-or-number-id/README.md) | Using a union type alias for identifiers that arrive in two formats. |
| 42 | [Labeled Tuple Coordinates](042-labelled-tuple-coordinates/README.md) | Tuple labels improve readability without changing the tuple's structure. |
| 43 | [Nested Objects](043-nested-objects/README.md) | Interfaces can contain other interfaces as property types. |
| 44 | [Dictionary of Scores](044-dictionary-of-scores/README.md) | Index signatures type objects used as dictionaries with arbitrary keys. |
| 45 | [Discriminated Union: Shapes](045-discriminated-union-shapes/README.md) | A shared literal property lets TypeScript discriminate union members automatically. |
| 46 | [Narrowing With in](046-narrowing-with-in/README.md) | The in operator narrows a union by checking whether a property exists. |
| 47 | [Narrowing With instanceof](047-narrowing-with-instanceof/README.md) | instanceof narrows a union of class instances to a specific class. |
| 48 | [Tell the Compiler: is](048-user-defined-type-guard/README.md) | A user-defined type guard is a function whose return type is a type predicate. |
| 49 | [Rest Parameters, Typed](049-rest-parameters-typed/README.md) | Rest parameters collect arguments into a typed array. |
| 50 | [Callback Types](050-callback-types/README.md) | Function types describe a callback's parameter and return types. |
| 51 | [Promise of a String](051-promise-of-a-string/README.md) | Promise<T> types the eventual value of an asynchronous operation. |
| 52 | [Array Methods, Typed](052-array-methods-typed/README.md) | map and filter infer their callback types from the array's element type. |
| 53 | [Readonly Arrays](053-readonly-arrays/README.md) | ReadonlyArray prevents mutating methods while still allowing reads. |
| 54 | [keyof Intro](054-keyof-intro/README.md) | keyof produces a union of a type's property names. |
| 55 | [typeof Type Query](055-typeof-type-query/README.md) | typeof in a type position captures the type of an existing value. |
| 56 | [Theme Names, Exactly](056-string-literal-theme/README.md) | A string literal union models a closed set of named options like UI themes. |
| 57 | [Nullable: String or Null](057-nullable-string/README.md) | A union with null models a value that may deliberately be absent. |
| 58 | [Undefined vs Optional](058-undefined-vs-optional/README.md) | Optional properties and string | undefined are related but not identical. |
| 59 | [The Input's Value](059-input-value-casting/README.md) | Selecting an input with the generic querySelector gives direct access to its value property. |
| 60 | [Event Target Typing](060-event-target-typing/README.md) | event.currentTarget and typed handlers avoid unsafe casts when reading the element that fired an event. |
| 61 | [A Box for Anything](061-generic-box-interface/README.md) | Generic interfaces declare a type parameter used by their properties. |
| 62 | [Generic With Rules](062-generic-constraint-extends/README.md) | A generic constraint with extends limits what types a type parameter accepts. |
| 63 | [Two Type Parameters](063-two-type-parameters/README.md) | Functions and types can declare more than one type parameter. |
| 64 | [Omit the Secret](064-omit-the-secret/README.md) | The Omit utility type removes properties from a type. |
| 65 | [Required After All](065-required-after-all/README.md) | The Required utility type makes every property of a type mandatory. |
| 66 | [Readonly, Everywhere](066-readonly-utility/README.md) | The Readonly utility type makes all properties of a type readonly at once. |
| 67 | [String Enum Directions](067-string-enum-directions/README.md) | String enums give each member an explicit string value, useful for serialized data. |
| 68 | [As Const: Frozen Literals](068-as-const-assertion/README.md) | A const assertion freezes an object or array's inferred types to their literal forms. |
| 69 | [Guarding the API Response](069-api-response-guard/README.md) | Combining unknown, an interface, and a type guard to validate external data. |
| 70 | [Class Implements Interface](070-class-implements-interface/README.md) | The implements clause checks that a class satisfies an interface's contract. |
| 71 | [Getters and Setters, Typed](071-getters-and-setters/README.md) | Accessor properties expose a private field through typed get and set methods. |
| 72 | [Static Members](072-static-members/README.md) | Static properties and methods belong to the class itself, not to instances. |
| 73 | [Abstract Class Intro](073-abstract-class-intro/README.md) | Abstract classes cannot be instantiated and can require subclasses to implement methods. |
| 74 | [Generic DOM Helper](074-generic-dom-helper/README.md) | A generic helper function can wrap querySelector so callers get typed elements back. |
| 75 | [Fetch, Then Validate](075-fetch-json-safely/README.md) | Typed fetch handling: response JSON is unknown until validated by a guard. |
| 76 | [noImplicitAny Hunt](076-no-implicit-any-hunt/README.md) | The noImplicitAny flag reports parameters and variables with no inferrable type. |
| 77 | [strictNullChecks Hunt](077-strict-null-checks-hunt/README.md) | strictNullChecks forces handling of null and undefined wherever a type admits them. |
| 78 | [Import Type](078-import-type/README.md) | import type imports only types, making type-only dependencies explicit and erasable. |
| 79 | [tsc Treasure Hunt](079-tsc-treasure-hunt/README.md) | Running tsc reports every type error with file and line before any JavaScript is emitted. |
| 80 | [Form Validator Skeleton](080-form-validator-skeleton/README.md) | Typing a validator as a function from string input to an error string or null. |
| 81 | [Mini-Project: Bookmark Model](081-typed-bookmark-model-full/README.md) | A complete bookmark model combining interfaces, literal unions, optional fields, and typed collections. |
| 82 | [Mini-Project: Form Validator](082-typed-form-validator-full/README.md) | A small validation library built from a Validator type, Record, and string unions. |
| 83 | [Mini-Project: Shopping Cart](083-shopping-cart-typed/README.md) | Modeling cart items as an interface and computing totals with typed array methods. |
| 84 | [Mini-Project: Kanban Column](084-kanban-column-typed/README.md) | Literal-union column names and a card interface model a simple board column. |
| 85 | [Mini-Project: Theme Switcher](085-theme-switcher-typed/README.md) | A Record keyed by a literal union guarantees a style entry for every theme. |
| 86 | [Mini-Project: Search Filter](086-search-filter-typed/README.md) | Filtering a typed collection by a query string with narrowing-safe code. |
| 87 | [Mini-Project: Quiz Scorer](087-quiz-scorer-typed/README.md) | Discriminated result types model correct, wrong, and unanswered quiz outcomes. |
| 88 | [Mini-Project: Contact Book](088-contact-book-record/README.md) | Record models a contact book keyed by name with structured contact values. |
| 89 | [Mini-Project: Settings Panel](089-settings-panel-partial/README.md) | Partial updates and a typed settings interface model a preferences panel. |
| 90 | [Exhaustive Switch](090-exhaustive-switch/README.md) | Checking a switch over a union for exhaustiveness using a never-typed default. |
| 91 | [Capstone: Link Tree Node](091-link-tree-node/README.md) | A recursive interface models a tree of links and folders. |
| 92 | [Mini-Project: Typed Listener List](092-typed-event-bus-mini/README.md) | Arrays of typed callback functions model a tiny event listener registry. |
| 93 | [Mini-Project: Countdown States](093-countdown-state-machine/README.md) | A discriminated union models the states of a countdown timer. |
| 94 | [Price Formatter, Two Ways](094-price-formatter-overload-intro/README.md) | A union parameter with narrowing can serve two input shapes in one function. |
| 95 | [Mini-Project: Todo List](095-todo-list-typed/README.md) | A typed todo model with add, complete, and filter operations over an array. |
| 96 | [Mini-Project: Inventory Checker](096-inventory-checker/README.md) | Combining Record stock levels with literal-union item categories and threshold checks. |
| 97 | [Mini-Project: Greeting Cards](097-greeting-cards-union/README.md) | Literal unions for occasions plus a Record of messages guarantee a card for every occasion. |
| 98 | [Capstone: Strict-Mode Cleanup](098-strict-cleanup-capstone/README.md) | Applying annotations, narrowing, and null handling to make a loose snippet strict-safe. |
| 99 | [Capstone: Bookmark Manager](099-bookmark-manager-capstone/README.md) | A capstone combining interfaces, unions, generics-free helpers, DOM typing, and validation. |
| 100 | [Capstone: Typed Form Validator](100-form-validator-capstone/README.md) | A capstone combining Validator types, DOM input typing, event handling, and per-field error reporting. |


