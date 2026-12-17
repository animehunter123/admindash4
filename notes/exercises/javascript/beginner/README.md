
# JavaScript — Beginner

A second fifty for beginners: deeper array and object tools, dates, timers, storage, promises, classes, and small projects that pull it all together. Hint-only, in learning order.

Hint-only exercises — no solutions are included. Work in learning order.

| # | Exercise | Concept |
|---|----------|---------|
| 1 | [Hello, Variables](001-hello-variables/README.md) | Variables store values with let and const; const cannot be reassigned. |
| 2 | [let vs const](002-let-vs-const/README.md) | Use const by default and let when a value must change. |
| 3 | [Naming Variables](003-naming-variables/README.md) | Clear camelCase names make code readable and avoid reserved words. |
| 4 | [Numbers and Math](004-numbers-and-math/README.md) | JavaScript numbers support + - * / % and operator precedence. |
| 5 | [String Concatenation](005-string-concatenation/README.md) | Strings can be joined with + but long joins get hard to read. |
| 6 | [Template Literals](006-template-literals/README.md) | Backtick strings embed expressions with ${...}. |
| 7 | [String Length and Case](007-string-length-and-case/README.md) | .length, toUpperCase() and toLowerCase() inspect and change strings. |
| 8 | [Searching Strings](008-string-search/README.md) | includes(), indexOf() and startsWith() test what a string contains. |
| 9 | [Slice and Trim](009-string-slice/README.md) | slice() extracts part of a string and trim() removes surrounding spaces. |
| 10 | [typeof and Types](010-typeof-and-types/README.md) | typeof reveals a value's type; JS has dynamic types. |
| 11 | [Booleans and Comparisons](011-booleans-and-comparisons/README.md) | Comparison operators (===, !==, >, <) produce booleans; prefer strict equality. |
| 12 | [null and undefined](012-null-and-undefined/README.md) | undefined means not assigned; null is an intentional empty value. |
| 13 | [Parsing Numbers](013-number-parsing/README.md) | Number(), parseInt() and parseFloat() convert strings to numbers. |
| 14 | [Rounding Numbers](014-rounding-numbers/README.md) | Math.round, floor and ceil round in different directions. |
| 15 | [Random Numbers](015-random-numbers/README.md) | Math.random() returns a value in [0,1) that you scale to a range. |
| 16 | [if Statements](016-if-statements/README.md) | An if block runs only when its condition is true. |
| 17 | [else / else if Chains](017-else-if-chains/README.md) | Chains test conditions in order and run the first match. |
| 18 | [The Ternary Operator](018-ternary-operator/README.md) | condition ? a : b picks a value in one expression. |
| 19 | [switch Statements](019-switch-statements/README.md) | A switch matches one value against many cases; remember break. |
| 20 | [Logical Operators](020-logical-operators/README.md) | &&, |
| 21 | [for Loops](021-for-loops/README.md) | A for loop repeats with a counter you control. |
| 22 | [while Loops](022-while-loops/README.md) | A while loop repeats while a condition stays true. |
| 23 | [break and continue](023-loop-break-and-continue/README.md) | break exits a loop early; continue skips to the next iteration. |
| 24 | [Array Basics](024-arrays-basics/README.md) | Arrays hold ordered values accessed by zero-based index. |
| 25 | [Push, Pop, Shift](025-array-push-and-pop/README.md) | push/pop work at the end; shift/unshift work at the start. |
| 26 | [Finding in Arrays](026-array-indexof-and-includes/README.md) | indexOf() gives a position or -1; includes() gives a boolean. |
| 27 | [Iterating Arrays](027-array-iteration/README.md) | for...of visits each value; a classic for visits each index. |
| 28 | [Array map (Intro)](028-array-map-intro/README.md) | map() builds a new array by transforming each item. |
| 29 | [Array filter (Intro)](029-array-filter-intro/README.md) | filter() builds a new array keeping only items that pass a test. |
| 30 | [Object Basics](030-objects-basics/README.md) | Objects group named properties; read them with dot or bracket notation. |
| 31 | [Adding and Changing Properties](031-object-properties/README.md) | Properties can be added, updated and deleted after creation. |
| 32 | [Nested Objects](032-nested-objects/README.md) | Objects and arrays nest; access chains step by step. |
| 33 | [Function Basics](033-functions-basics/README.md) | A function declaration names reusable code; call it to run it. |
| 34 | [Parameters and Defaults](034-function-parameters/README.md) | Parameters receive arguments; defaults apply when an argument is omitted. |
| 35 | [Return Values](035-return-values/README.md) | return sends a value back to the caller; code after it does not run. |
| 36 | [Arrow Functions](036-arrow-functions/README.md) | Arrow functions are a compact syntax, handy for short callbacks. |
| 37 | [Scope Basics](037-scope-basics/README.md) | Variables declared inside a block or function are not visible outside it. |
| 38 | [Selecting DOM Elements](038-dom-select-element/README.md) | querySelector() finds elements by CSS selector so JS can work with the page. |
| 39 | [Changing Text and HTML](039-dom-change-text-and-html/README.md) | textContent is safe for text; innerHTML parses markup. |
| 40 | [Styles and Classes](040-dom-change-style-and-classes/README.md) | element.style changes inline styles; classList adds/removes classes. |
| 41 | [Click Events](041-events-click/README.md) | addEventListener('click', fn) runs code when an element is clicked. |
| 42 | [Input Events](042-events-input/README.md) | The 'input' event fires as the user types, with the value on event.target. |
| 43 | [Keyboard and Submit Events](043-events-keyboard-and-form/README.md) | keydown reports keys; a form's submit event can be intercepted with preventDefault(). |
| 44 | [JSON Parse and Stringify](044-json-parse-and-stringify/README.md) | JSON.stringify() turns values into JSON text; JSON.parse() reverses it. |
| 45 | [fetch GET Basics](045-fetch-get-basics/README.md) | fetch(url) returns a promise for a response; response.json() parses its body. |
| 46 | [fetch with .then and Errors](046-fetch-then-and-errors/README.md) | fetch only rejects on network failure; check response.ok for HTTP errors. |
| 47 | [try / catch Basics](047-try-catch-basics/README.md) | try runs risky code; catch receives an error instead of crashing. |
| 48 | [Throwing Errors](048-throwing-errors/README.md) | throw new Error('...') signals a problem your caller can catch. |
| 49 | [Form Validation Basics](049-form-validation-basics/README.md) | Validate values before use: check emptiness, length and format, and report clearly. |
| 50 | [Mini Project: To-Do Logic](050-mini-todo-logic/README.md) | Combining arrays, objects, functions and loops builds a real feature's core logic. |
| 51 | [Reduce the Pizza Bill](051-reduce-the-pizza-bill/README.md) | Array.prototype.reduce() folds an array into one value using an accumulator and a starting value. |
| 52 | [Sort the Leaderboard](052-sort-the-leaderboard/README.md) | Array.prototype.sort() sorts in place and needs a comparator function to sort numbers correctly. |
| 53 | [Find the Missing Cat](053-find-the-missing-cat/README.md) | Array.prototype.find() returns the first matching item and findIndex() returns its position, or -1. |
| 54 | [Some or Every Snack?](054-some-or-every-snack/README.md) | some() is true if at least one item passes a test; every() is true only if all items pass. |
| 55 | [Flatten the Nested Drawers](055-flatten-the-nested-drawers/README.md) | flat() unwraps nested arrays one level (or more), and flatMap() maps then flattens in one step. |
| 56 | [Slice versus Splice](056-slice-versus-splice/README.md) | slice() copies a portion without mutating; splice() inserts/removes in place and returns what it removed. |
| 57 | [Join the Chant](057-join-the-chant/README.md) | Array.prototype.join() turns an array into one string with a separator you choose. |
| 58 | [Keys, Values, Entries Tour](058-keys-values-entries-tour/README.md) | Object.keys(), Object.values() and Object.entries() turn an object into arrays you can loop over. |
| 59 | [Merge the Profile](059-merge-the-profile/README.md) | Object.assign() and object spread merge properties, with later sources winning on conflicts. |
| 60 | [Has It? Freeze It](060-has-and-freeze/README.md) | Object.hasOwn() checks for an own property, and Object.freeze() makes an object immutable (shallowly). |
| 61 | [Unpack the Suitcase (Arrays)](061-unpack-the-suitcase-arrays/README.md) | Array destructuring assigns elements to variables by position, with skipping and defaults. |
| 62 | [Unpack the Profile (Objects)](062-unpack-the-profile-objects/README.md) | Object destructuring pulls properties by name, with renaming and defaults. |
| 63 | [Spread the Copycat](063-spread-the-copycat/README.md) | The spread syntax copies arrays and objects shallowly into new ones. |
| 64 | [Rest the Leftovers](064-rest-the-leftovers/README.md) | Rest parameters collect remaining arguments into a real array inside a function. |
| 65 | [Replace All the Typos](065-replace-all-the-typos/README.md) | replace() changes the first match; replaceAll() changes every match (or use a global regex). |
| 66 | [Pad the Receipt](066-pad-the-receipt/README.md) | padStart()/padEnd() stretch a string to a target length, and repeat() duplicates a string. |
| 67 | [Split the Sentence Stats](067-split-the-sentence-stats/README.md) | split() breaks a string into an array on a separator, enabling word-level statistics. |
| 68 | [Math Toolbox: Min, Max, Power](068-math-toolbox-min-max-pow/README.md) | Math.min/Math.max take any number of arguments (or a spread array); Math.pow and Math.sqrt handle powers and roots. |
| 69 | [Meet the Date Object](069-meet-the-date-object/README.md) | new Date() creates a date; getters like getFullYear, getMonth (0-based!) and getDate read its parts. |
| 70 | [Countdown in Days](070-countdown-in-days/README.md) | Subtracting two Dates gives milliseconds; dividing converts to days, and Math.ceil/floor decide rounding. |
| 71 | [JSON, Pretty and Deep](071-json-pretty-and-deep/README.md) | JSON.stringify(value, null, indent) pretty-prints, and JSON.parse restores nested structures as plain objects/arrays. |
| 72 | [Select Them All](072-select-them-all/README.md) | querySelectorAll() returns a NodeList of every match, which has forEach but not full array methods. |
| 73 | [Build Elements from Scratch](073-build-elements-from-scratch/README.md) | document.createElement(), textContent and append()/appendChild() build DOM nodes in code. |
| 74 | [Remove and Replace Nodes](074-remove-and-replace-nodes/README.md) | element.remove() deletes a node, and replaceWith() swaps a node for another in place. |
| 75 | [Dataset Treasure Hunt](075-dataset-treasure-hunt/README.md) | data-* attributes are read and written via element.dataset, with kebab-case names becoming camelCase. |
| 76 | [Walk the DOM Tree](076-walk-the-dom-tree/README.md) | parentElement, children, firstElementChild and nextElementSibling navigate between related nodes. |
| 77 | [Mouse Events Menagerie](077-mouse-events-menagerie/README.md) | mouseenter/mouseleave fire per element without bubbling; mouseover/mouseout bubble from children too. |
| 78 | [Bubbling and the Bouncer](078-bubbling-and-the-bouncer/README.md) | Events bubble up through ancestors; stopPropagation() prevents ancestors from receiving an event. |
| 79 | [Form Controls Roundup](079-form-controls-roundup/README.md) | Checkboxes expose .checked, radio groups share a name with one .checked, and selects expose .value of the chosen option. |
| 80 | [setTimeout Surprise](080-settimeout-surprise/README.md) | setTimeout(fn, ms) schedules one delayed call and returns an id that clearTimeout() can cancel. |
| 81 | [An Interval Clock That Stops](081-interval-clock-that-stops/README.md) | setInterval(fn, ms) repeats until clearInterval(id) stops it. |
| 82 | [localStorage First Steps](082-localstorage-first-steps/README.md) | localStorage.setItem/getItem/removeItem store string key-value pairs that survive reloads. |
| 83 | [Storing Objects in localStorage](083-localstorage-stores-objects-via-json/README.md) | Objects are stored in localStorage by JSON.stringify on the way in and JSON.parse on the way out. |
| 84 | [POST a Guestbook Entry](084-fetch-post-a-guestbook-entry/README.md) | fetch with method POST and a JSON body sends data; headers declare the content type. |
| 85 | [Fetch and Render a List](085-fetch-and-render-a-list/README.md) | Fetched arrays are commonly rendered by mapping data to DOM elements built in code. |
| 86 | [Promise Intro: Coin Flip](086-promise-intro-coin-flip/README.md) | A Promise is created with resolve/reject callbacks and consumed with .then() and .catch(). |
| 87 | [Promise Chains and finally](087-promise-chains-and-finally/README.md) | Each .then returns a new promise carrying the previous return value; .finally runs either way. |
| 88 | [async/await First Taste](088-async-await-first-taste/README.md) | An async function returns a promise; await pauses it until a promise resolves, reading top-to-bottom. |
| 89 | [async/await Error Handling](089-async-await-error-handling/README.md) | In async functions, a rejected await throws, so try/catch handles async errors like sync ones. |
| 90 | [Classes Intro: A Pet](090-classes-intro-pet/README.md) | A class defines a constructor for state and methods shared by all instances created with new. |
| 91 | [A Dog Is a Pet (extends Intro)](091-class-extends-intro-dog/README.md) | extends creates a subclass that inherits methods; super() calls the parent constructor. |
| 92 | [Modules Intro: Split the File](092-modules-intro-split-the-file/README.md) | export shares values from a module file; import brings them into another file by name or as a default. |
| 93 | [Debugging: The Console Toolkit](093-debugging-console-toolkit/README.md) | console.table, console.warn/error, console.group and console.time/timeEnd inspect state better than lone log lines. |
| 94 | [Debugging: Bug Hunt](094-debugging-bug-hunt/README.md) | Systematic debugging: reproduce, read the error, inspect values at the failure point, fix one thing at a time. |
| 95 | [Project: Counter App](095-project-counter-app/README.md) | A small project combining state, DOM updates and multiple event listeners. |
| 96 | [Project: Dice Roller](096-project-dice-roller/README.md) | A small project combining random numbers, DOM updates and a history array. |
| 97 | [Project: Pocket Calculator Logic](097-project-pocket-calculator/README.md) | A small project combining a state object, a switch on an operator, and careful input parsing. |
| 98 | [Project: Shopping Cart Total](098-project-shopping-cart-total/README.md) | A small project chaining filter, map and reduce over an array of item objects. |
| 99 | [Project: Countdown Timer](099-project-countdown-timer/README.md) | A small project combining setInterval, date arithmetic and DOM rendering. |
| 100 | [Capstone: Bookmark Manager](100-project-bookmark-manager-capstone/README.md) | A capstone combining DOM rendering from state, events, and localStorage persistence. |


