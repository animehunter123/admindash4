
# Rust — Basic

One hundred small, playful builds from your first println! through ownership, structs, enums, collections and Result — hint-only, in Rust Book chapters 1-10 order.

Hint-only exercises — no solutions are included. Work in learning order.

| # | Exercise | Concept |
|---|----------|---------|
| 1 | [Hello, Cargo!](001-hello-cargo-bookmark/README.md) | Creating a Cargo project and printing with the println! macro. |
| 2 | [Placeholder Party](002-println-placeholder-party/README.md) | Positional and named placeholders in println! format strings. |
| 3 | [The Untouchable Snacks](003-immutable-snack-count/README.md) | Variables are immutable by default in Rust. |
| 4 | [Coffee Counter, Mutable Edition](004-mutable-coffee-counter/README.md) | Making a variable mutable with mut so it can be reassigned. |
| 5 | [Shadowing Costume Change](005-shadowing-costume-change/README.md) | Shadowing a variable with a new let, including changing its type. |
| 6 | [The Sacred Limit](006-constant-max-bookmarks/README.md) | Constants with const, an explicit type, and SCREAMING_SNAKE_CASE naming. |
| 7 | [Integer Type Zoo](007-integer-type-zoo/README.md) | Signed and unsigned integer types such as i32, u8 and i64, and type annotations. |
| 8 | [Pizza Math](008-arithmetic-pizza-split/README.md) | Integer arithmetic operators, including division and remainder %. |
| 9 | [Floaty Potion Prices](009-floaty-potion-prices/README.md) | Floating-point types f64 and f32 and decimal arithmetic. |
| 10 | [The Boolean Gatekeeper](010-boolean-gatekeeper/README.md) | The bool type and comparison operators producing booleans. |
| 11 | [One Char to Rule the Manifest](011-char-emoji-manifest/README.md) | The char type: a single Unicode scalar value in single quotes. |
| 12 | [Tuple Treasure Split](012-tuple-treasure-split/README.md) | Tuples group values of different types and can be destructured. |
| 13 | [The Fixed Picnic Row](013-array-picnic-row/README.md) | Arrays have a fixed length and one element type, stored on the stack. |
| 14 | [Ten Identical Fence Posts](014-array-repeat-fence/README.md) | Array repeat syntax [value; count] for initializing many identical elements. |
| 15 | [Greeter Bot Function](015-function-greeter-bot/README.md) | Defining a function with a parameter and calling it from main. |
| 16 | [The Missing Semicolon Returns](016-function-return-no-semicolon/README.md) | A function's last expression is its return value; a semicolon turns it into a statement. |
| 17 | [Toast Calculator](017-function-two-params-toast/README.md) | Functions with multiple parameters and a computed return value. |
| 18 | [Comments on a Treasure Map](018-comments-treasure-map/README.md) | Line comments with // explain intent without affecting the program. |
| 19 | [Dragon Door Policy](019-if-else-dragon-door/README.md) | if/else expressions branching on a boolean condition. |
| 20 | [Weather Ladder](020-else-if-weather-ladder/README.md) | else if chains test conditions in order until one matches. |
| 21 | [if in a let](021-if-in-let-snack-pass/README.md) | if is an expression, so a let statement can take its value from either branch. |
| 22 | [Loop Until Treasure](022-loop-break-treasure/README.md) | loop repeats forever until break, and break can hand back a value. |
| 23 | [While the Rocket Waits](023-while-rocket-countdown/README.md) | while loops run while their condition stays true. |
| 24 | [For Each Garden Row](024-for-each-garden-row/README.md) | for loops iterate over a collection's elements safely. |
| 25 | [Fireworks in Reverse](025-for-range-rev-fireworks/README.md) | Ranges with for, and .rev() to iterate a range backwards. |
| 26 | [Escape the Nested Loop](026-loop-label-escape/README.md) | Loop labels like 'outer let you break out of an enclosing loop. |
| 27 | [Two Kinds of Text](027-string-vs-str-library/README.md) | String is owned and growable; &str is a borrowed string slice, often a literal. |
| 28 | [The Mascot Handover](028-move-mascot-handover/README.md) | Move semantics: assigning a String moves it, and the old binding becomes invalid. |
| 29 | [Clone the Poster](029-clone-twin-posters/README.md) | clone() makes a deep copy so both owners stay valid. |
| 30 | [Integers Travel Free](030-copy-types-free-pass/README.md) | Stack-only types like integers implement Copy, so assignment copies instead of moving. |
| 31 | [The Souvenir Eater](031-takes-ownership-souvenir/README.md) | Passing a String to a function moves it into the function's parameter. |
| 32 | [The Generous Factory](032-gives-back-ownership/README.md) | A function can create a value and return it, transferring ownership to the caller. |
| 33 | [Ribbon In, Ribbon Out](033-takes-and-returns-ribbon/README.md) | A function can take ownership and return it, handing the value back to the caller. |
| 34 | [Look, Don't Take](034-reference-length-look/README.md) | Passing a reference &String borrows the value so the caller keeps ownership. |
| 35 | [Mutable Borrow Makeover](035-mutable-reference-makeover/README.md) | A mutable reference &mut lets a function change the borrowed value in place. |
| 36 | [Borrow Tug-of-War](036-borrow-rules-tug-of-war/README.md) | You may have many immutable borrows OR one mutable borrow at a time — never both. |
| 37 | [Borrow in a Bubble](037-scoped-mutable-borrow/README.md) | Curly-brace scopes end borrows early so a second mutable borrow can follow. |
| 38 | [First Word, Sliced](038-first-word-slice/README.md) | A string slice &str borrows part of a String without owning it. |
| 39 | [Slice the Middle Chunk](039-slice-middle-chunk/README.md) | Range syntax [start..end] slices Strings and arrays by byte or element index. |
| 40 | [Slice Parade](040-array-slice-parade/README.md) | Functions taking &[i32] accept slices of arrays and Vecs alike. |
| 41 | [Bookmark, Structured](041-struct-bookmark-card/README.md) | Defining a struct with named fields and instantiating it. |
| 42 | [A Struct That Ages](042-struct-mutable-cat/README.md) | A struct instance must be entirely mut before any field can change. |
| 43 | [Second Account, Less Typing](043-struct-update-syntax/README.md) | Struct update syntax .. fills remaining fields from another instance. |
| 44 | [Tuple Struct Paint Pots](044-tuple-struct-colour/README.md) | Tuple structs give a distinct type to unnamed fields accessed by index. |
| 45 | [Rectangle Fields at Work](045-struct-rectangle-area/README.md) | Struct data can be passed to functions that compute from its fields. |
| 46 | [Methods in an impl Block](046-impl-method-can-hold/README.md) | Methods are functions inside impl that take &self as their first parameter. |
| 47 | [Square, No Instance Required](047-associated-function-square/README.md) | Associated functions without self are called with :: and often act as constructors. |
| 48 | [Debug Goggles](048-debug-print-rectangle/README.md) | #[derive(Debug)] plus {:?} prints a struct's internals for debugging. |
| 49 | [Traffic Light Enum](049-enum-traffic-light/README.md) | Enums let a value be one of a fixed set of variants. |
| 50 | [Messages That Carry Cargo](050-enum-with-data-message/README.md) | Enum variants can hold data of different shapes, like struct variants and tuple variants. |
| 51 | [Maybe Treasure](051-option-treasure-map/README.md) | Option<T> is Some(value) or None — Rust's answer to null. |
| 52 | [Coin Sorter Match](052-match-coin-sorter/README.md) | match compares a value against patterns and runs the matching arm; arms must be exhaustive. |
| 53 | [Dice With Bindings](053-match-binding-dice/README.md) | Match arms can bind the matched value to a name, and ranges like 2..=6 are patterns too. |
| 54 | [Plus One, Maybe](054-match-option-plus-one/README.md) | Matching on Option transforms Some contents while None passes through. |
| 55 | [The Underscore Net](055-match-catchall-underscore/README.md) | The _ placeholder pattern catches everything not matched above it. |
| 56 | [if let, the Shortcut](056-if-let-one-pattern/README.md) | if let runs a block for one pattern and skips the rest — concise match for a single case. |
| 57 | [while let Unpacking](057-while-let-unpack/README.md) | while let keeps looping while a pattern matches, handy for draining stacks. |
| 58 | [A Module in the Garden](058-mod-garden-shed/README.md) | mod groups related code into a named module inside the same file. |
| 59 | [pub Opens the Shed](059-pub-open-the-shed/README.md) | Items are private by default; pub makes a module item visible to outside code. |
| 60 | [use the Shortcut](060-use-shortcut-paths/README.md) | use brings a path into scope so you can refer to it by its short name. |
| 61 | [Guest List Grows](061-vec-push-guest-list/README.md) | Vec::new plus push builds a growable list of one element type. |
| 62 | [vec! Instant Podium](062-vec-macro-scores/README.md) | The vec! macro creates a populated Vec in one expression. |
| 63 | [get, the Polite Lookup](063-vec-get-safe-lookup/README.md) | Vec indexing panics out of bounds, while .get() returns Option<&T> instead. |
| 64 | [Every Score Gets a Bonus](064-vec-iterate-mutate/README.md) | Iterating with &mut lets a loop change each element through a mutable reference. |
| 65 | [A String That Grows](065-string-grow-recipe/README.md) | String::new, push_str for slices and push for a single char. |
| 66 | [format! the Invitation](066-string-format-greeting/README.md) | format! builds a new String from placeholders without printing; + concatenates but moves the left operand. |
| 67 | [Chars, Not Bytes](067-string-chars-not-bytes/README.md) | Strings are UTF-8 bytes; iterate .chars() for characters and .bytes() for raw bytes, never index by position. |
| 68 | [Scoreboard HashMap](068-hashmap-insert-scores/README.md) | HashMap stores key-value pairs; insert adds or replaces an entry. |
| 69 | [Look It Up, Politely](069-hashmap-get-default/README.md) | HashMap get returns Option; copied() plus unwrap_or supplies a default. |
| 70 | [entry Counts the Words](070-hashmap-entry-word-count/README.md) | The entry API with or_insert inserts only when a key is absent — the counting pattern. |
| 71 | [Wander the Warehouse](071-hashmap-iterate-inventory/README.md) | Iterating a HashMap yields (key, value) pairs in arbitrary order. |
| 72 | [Keys That Move In](072-hashmap-ownership-moves-in/README.md) | Inserting owned Strings into a HashMap moves them; the map becomes their owner. |
| 73 | [panic! Lifeboat Drill](073-panic-lifeboat-drill/README.md) | panic! aborts the current thread with a message when the program reaches an impossible state. |
| 74 | [Parse It, Match It](074-result-parse-match/README.md) | Operations like str::parse return Result<T, E> with Ok and Err variants to match on. |
| 75 | [The ? Express](075-question-mark-parse-chain/README.md) | The ? operator returns early on Err and unwraps Ok, replacing match boilerplate. |
| 76 | [? Works on Option Too](076-question-mark-option-first/README.md) | ? in an Option-returning function returns None early when a step yields None. |
| 77 | [expect Leaves a Note](077-expect-with-context/README.md) | expect panics with your message plus the error, making failures self-explaining; unwrap panics bare. |
| 78 | [Two Parses, One ?](078-propagate-two-parses/README.md) | Chaining fallible steps in one function propagates the first Err automatically with ?. |
| 79 | [The Program Listens](079-stdin-read-a-line/README.md) | std::io::stdin().read_line appends a line of user input into a mutable String. |
| 80 | [Temperature Table](080-temperature-function-table/README.md) | Combining functions, a range loop and float arithmetic into a small converter tool. |
| 81 | [FizzBuzz Referee](081-fizzbuzz-classic-referee/README.md) | Combining if/else if with the remainder operator inside a for range. |
| 82 | [Fibonacci Loop Machine](082-fibonacci-loop-machine/README.md) | Updating paired mutable variables in a loop to generate a sequence. |
| 83 | [Prime Detective](083-prime-detective/README.md) | A helper function returning bool, using an early return inside a loop. |
| 84 | [Collatz Escalator](084-collatz-escalator/README.md) | A while loop with if/else updating a value by two different rules until a stop value. |
| 85 | [Project: Pocket Word Counter](085-word-counter-project/README.md) | Project combining split_whitespace, HashMap entry counting and iteration. |
| 86 | [Project: Bookmark Vault](086-bookmark-vault-project/README.md) | Project combining a struct, a Vec of structs, and a search function returning Option<&Bookmark>. |
| 87 | [Project: Log Level Parser](087-log-level-parser-project/README.md) | Project combining an enum, a parse function returning Result, and match on the outcome. |
| 88 | [Project: Log Line Analyzer](088-log-line-analyser-project/README.md) | Project combining string slices, lines() iteration, HashMap counting and the log-level enum idea. |
| 89 | [Project: Market Basket](089-basket-total-project/README.md) | Project combining a HashMap price list, a Vec shopping list, and a total computed with safe lookups. |
| 90 | [Project: Median and Mode](090-median-and-mode-project/README.md) | Project combining Vec sorting, indexing, and HashMap frequency counting (the Rust Book chapter 8 classic). |
| 91 | [Pig Latin Transformer](091-pig-latin-transformer/README.md) | Project combining char iteration, String building, and first-letter rules from chapter 8. |
| 92 | [Project: Snack Bar Menu Loop](092-menu-loop-project/README.md) | Project combining loop, stdin reading, and match on a trimmed command string. |
| 93 | [Project: Temperature Log Book](093-temperature-log-project/README.md) | Project combining a Vec of float readings, helper functions, and Option returns for empty data. |
| 94 | [Project: Rectangle Contest](094-rectangle-contest-project/README.md) | Project combining structs, methods, Vec iteration and finding a maximum by a computed key. |
| 95 | [Project: Bookmark Importer](095-bookmark-importer-project/README.md) | Project combining lines, split_once, struct construction, and counting successes versus Result-style failures. |
| 96 | [Project: Module Toolbox](096-module-toolbox-project/README.md) | Project combining two modules with pub functions called from main via paths and use. |
| 97 | [Project: Command Desk](097-enum-command-desk-project/README.md) | Project combining an enum with data, a Vec of commands, and match dispatch to functions. |
| 98 | [Project: Backwards Noticeboard](098-reverse-words-project/README.md) | Project combining split_whitespace, Vec collection, reversed iteration and String joining. |
| 99 | [Project: Inventory Report](099-inventory-report-project/README.md) | Project combining a struct, HashMap of structs, entry-style updates and a formatted report loop. |
| 100 | [Capstone: Pocket Dashboard](100-capstone-dashboard-cli/README.md) | Capstone combining structs, an enum, Vec, HashMap, modules, match dispatch and Result — everything from chapters 1-10. |


