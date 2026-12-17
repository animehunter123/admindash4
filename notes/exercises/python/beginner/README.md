
# Python — Beginner

A second fifty for beginners: deeper dicts and sets, comprehensions, flexible functions, files, exceptions, modules, dates, JSON, CSV, pathlib and small command-line projects. Hint-only, with playful builds that use the ideas from the first fifty in real combinations.

Hint-only exercises — no solutions are included. Work in learning order.

| # | Exercise | Concept |
|---|----------|---------|
| 1 | [Hello, Variables (Python)](001-hello-variables-py/README.md) | Variables are names bound with =; Python infers the type. |
| 2 | [Numbers and Math](002-numbers-and-math-py/README.md) | int and float differ; // is floor division and % is remainder. |
| 3 | [String Basics](003-strings-basics-py/README.md) | Strings use single or double quotes and support indexing from 0 (and -1). |
| 4 | [f-Strings](004-f-strings/README.md) | f'...{value}...' embeds expressions directly in a string. |
| 5 | [String Methods](005-string-methods/README.md) | Methods like .upper(), .strip() and .replace() return new strings. |
| 6 | [Searching Strings](006-string-search-py/README.md) | in tests membership; .find() gives an index or -1. |
| 7 | [Slicing](007-slicing-py/README.md) | seq[start:stop:step] extracts subsequences from strings and lists. |
| 8 | [Booleans and Comparisons](008-booleans-and-comparisons-py/README.md) | Comparisons return True/False; == compares values. |
| 9 | [if Statements](009-if-statements-py/README.md) | Indentation defines blocks in Python — no braces. |
| 10 | [elif Chains](010-elif-chains-py/README.md) | elif tests further conditions in order; else is the fallback. |
| 11 | [and, or, not](011-logical-operators-py/README.md) | Python spells logical operators as words. |
| 12 | [for Loops](012-for-loops-py/README.md) | for iterates directly over items or range(). |
| 13 | [while Loops](013-while-loops-py/README.md) | A while loop needs its condition to eventually become False. |
| 14 | [break and continue](014-break-and-continue-py/README.md) | break leaves a loop; continue skips to the next item. |
| 15 | [List Basics](015-lists-basics/README.md) | Lists are ordered, mutable sequences indexed from 0. |
| 16 | [List Methods](016-list-methods/README.md) | .append(), .remove(), .pop() and .sort() modify lists in place. |
| 17 | [Iterating Lists](017-list-iteration/README.md) | Loop over items directly; use enumerate() when you need the index. |
| 18 | [List Slicing and Copying](018-list-slicing-and-copy/README.md) | A slice makes a new list; assignment alone shares the same list. |
| 19 | [Tuples Basics](019-tuples-basics/README.md) | Tuples are immutable sequences, good for fixed groups like coordinates. |
| 20 | [Dictionary Basics](020-dicts-basics/README.md) | Dicts map keys to values; access with [] or .get(). |
| 21 | [Dictionary Methods](021-dict-methods/README.md) | .keys(), .values(), .items() and .get(key, default) are the workhorses. |
| 22 | [Nested Data](022-nested-data-py/README.md) | Lists of dicts model real records. |
| 23 | [Function Basics](023-functions-basics-py/README.md) | def defines a function; call it by name with arguments. |
| 24 | [Return Values](024-function-returns/README.md) | return sends a value back; without it a function returns None. |
| 25 | [Default Arguments](025-default-arguments/README.md) | Parameters can have defaults used when the caller omits them. |
| 26 | [Scope in Python](026-scope-py/README.md) | Names assigned in a function are local unless declared global/nonlocal. |
| 27 | [Formatting Numbers](027-string-formatting-numbers/README.md) | Format specs in f-strings control decimals, width and commas. |
| 28 | [input() Basics](028-input-basics/README.md) | input() always returns a string — convert it for maths. |
| 29 | [try / except Basics](029-try-except-basics-py/README.md) | except catches errors so the program can respond instead of crashing. |
| 30 | [Reading Files](030-files-read/README.md) | open() with a with-block reads a file and closes it safely. |
| 31 | [Writing Files](031-files-write/README.md) | Mode 'w' overwrites, 'a' appends; always prefer with. |
| 32 | [JSON in Python](032-json-basics-py/README.md) | json.dumps/loads convert between Python objects and JSON text. |
| 33 | [List Comprehensions (Intro)](033-list-comprehensions-intro/README.md) | [expr for x in xs if cond] builds a list in one readable line. |
| 34 | [Sorting Basics](034-sorting-basics/README.md) | sorted() returns a new sorted list; key= customizes the order. |
| 35 | [Set Basics (Python)](035-sets-basics-py/README.md) | Sets store unique items and support fast membership tests. |
| 36 | [Counting with Dictionaries](036-counting-with-dicts/README.md) | The count pattern: d[k] = d.get(k, 0) + 1. |
| 37 | [Split and Join](037-string-join-split/README.md) | .split() breaks a string into a list; sep.join(list) reverses it. |
| 38 | [Dates Basics](038-dates-basics/README.md) | datetime.date handles calendar dates and arithmetic with timedelta. |
| 39 | [The random Module](039-random-module/README.md) | random.randint(a,b) is inclusive; choice() picks from a sequence. |
| 40 | [The math Module](040-math-module/README.md) | math provides sqrt, floor/ceil, pi and more. |
| 41 | [Common Error Types](041-error-types/README.md) | ValueError, IndexError, KeyError and TypeError signal different problems. |
| 42 | [range() Basics](042-range-basics-py/README.md) | range(start, stop, step) generates a sequence of numbers for loops. |
| 43 | [enumerate and zip](043-enumerate-and-zip/README.md) | enumerate() adds an index; zip() pairs items from two sequences. |
| 44 | [Nested Loops](044-nested-loops-py/README.md) | A loop inside a loop runs fully for each outer iteration. |
| 45 | [Multiple Return Values](045-multiple-return-values/README.md) | Returning a tuple lets a function send back several values at once. |
| 46 | [Recursion Intro](046-recursion-intro-py/README.md) | A function calling itself needs a base case to stop. |
| 47 | [Strings Are Immutable](047-string-immutability/README.md) | String methods return new strings; the original never changes. |
| 48 | [None and Truthiness](048-working-with-booleans-none/README.md) | None is Python's null; empty strings/lists and 0 are falsy. |
| 49 | [Mini Project: Word Count](049-mini-project-word-count/README.md) | Combining strings, dicts, loops and sorting builds a real tool. |
| 50 | [Mini Project: Gradebook](050-mini-project-gradebook/README.md) | Lists of dicts plus functions model a small system. |
| 51 | [The setdefault Treasure Chest](051-dict-setdefault-treasure/README.md) | dict.setdefault(key, default) returns the existing value or inserts and returns the default. |
| 52 | [Merging Two Cafe Menus](052-dict-update-merge-menus/README.md) | dict.update() and the | operator merge dicts, with the right-hand values winning on duplicate keys. |
| 53 | [Pop Goes the Vending Machine](053-dict-pop-vending-machine/README.md) | dict.pop(key, default) removes a key and returns its value, optionally with a safe fallback. |
| 54 | [fromkeys Scoreboard Reset](054-dict-fromkeys-scoreboard/README.md) | dict.fromkeys(keys, value) builds a dict with the same starting value for every key. |
| 55 | [Clubs, Unions and Overlaps](055-set-union-intersection-clubs/README.md) | Set union (|) combines members and intersection (&) keeps only members present in both sets. |
| 56 | [Who Did Not RSVP?](056-set-difference-guest-list/README.md) | Set difference (-) keeps items in the first set that are not in the second; symmetric_difference (^) keeps items in exactly one. |
| 57 | [Pantry Sets: Add, Remove, Discard](057-set-add-remove-discard-pantry/README.md) | set.add() inserts, .remove() raises KeyError if missing, and .discard() silently does nothing if missing. |
| 58 | [Dict Comprehension Price Tags](058-dict-comprehension-prices/README.md) | A dict comprehension {k: v for k, v in items.items() if cond} builds a transformed dict in one expression. |
| 59 | [Set Comprehension Initials](059-set-comprehension-initials/README.md) | A set comprehension {expr for x in xs} collects unique transformed values, dropping duplicates automatically. |
| 60 | [Filter and Map the Inbox](060-comprehension-filter-map-inbox/README.md) | A list comprehension can transform and filter at once: [expr for x in xs if cond]. |
| 61 | [A Cart That Takes Any Number of Prices](061-star-args-sum-cart/README.md) | *args collects any number of positional arguments into a tuple inside the function. |
| 62 | [Profile Cards with **kwargs](062-kwargs-profile-card/README.md) | **kwargs collects any keyword arguments into a dict inside the function. |
| 63 | [Unpacking a Row into a Function](063-unpacking-call-spreadsheet/README.md) | Calling f(*list) unpacks a sequence into positional arguments and f(**dict) unpacks a dict into keyword arguments. |
| 64 | [Tiny Lambdas, Big Opinions](064-lambda-basics-sorting-names/README.md) | lambda params: expr creates a small anonymous function in one expression. |
| 65 | [The Mutable Default Trap](065-mutable-default-trap/README.md) | A mutable default argument is created once and shared between calls; use None as the default to avoid it. |
| 66 | [Keyword-Only Please](066-keyword-only-booking/README.md) | Parameters after a bare * in a definition must be passed by keyword, making call sites self-documenting. |
| 67 | [Receipts with Aligned Columns](067-fstring-alignment-receipt/README.md) | f-string format specs like {value:<12} and {price:>6.2f} align text left/right and fix decimal places. |
| 68 | [Invitations with str.format_map](068-str-format-map-invitation/README.md) | str.format_map(dict) fills {placeholders} in a template from a dict, raising KeyError for a missing key unless the dict supplies defaults. |
| 69 | [Pad Those Badge Numbers](069-string-percent-and-pad-zeros/README.md) | The f-string spec {n:04d} zero-pads an integer and {s:^9} centers a string within a width. |
| 70 | [Numbered Lines from a File](070-file-readlines-numbered/README.md) | Iterating a file object yields lines one at a time; .readlines() returns all lines as a list. |
| 71 | [writelines Shopping List](071-file-writelines-shopping/README.md) | file.writelines(list) writes each string as-is, so newline characters must be included in the strings themselves. |
| 72 | [The Append-Only Diary](072-file-append-diary/README.md) | Opening a file in mode 'a' appends to the end without erasing existing content, unlike mode 'w'. |
| 73 | [Catch the Right Gremlin](073-exceptions-specific-catches/README.md) | Separate except blocks for different exception types let a program respond differently to each failure. |
| 74 | [else and finally at the Vault](074-try-else-finally-vault/README.md) | The else block of try/except runs only when no exception occurred; finally runs either way. |
| 75 | [Raise Your Own Age Gate](075-raising-exceptions-age-gate/README.md) | raise ValueError('message') creates and throws an exception deliberately when input is invalid. |
| 76 | [Import Aliases and the Toolbox](076-import-alias-toolbox/README.md) | import module as alias shortens a module name; from module import name brings one name directly into scope. |
| 77 | [Your Very Own Module](077-make-your-own-module/README.md) | Any .py file is a module: its functions can be imported by name from another file in the same folder. |
| 78 | [The __main__ Guard](078-name-main-guard/README.md) | Code under if __name__ == '__main__': runs only when the file is executed directly, not when it is imported. |
| 79 | [strftime, strptime, Party Time](079-dates-strftime-strptime/README.md) | strftime formats a date as text with codes like %Y-%m-%d; strptime parses text back into a date using the same codes. |
| 80 | [Countdown with timedelta](080-dates-countdown-timedelta/README.md) | Subtracting two dates gives a timedelta whose .days counts whole days; adding a timedelta shifts a date. |
| 81 | [Seeded Shuffle and Sample](081-random-seed-shuffle-sample/README.md) | random.seed(n) makes random choices reproducible; shuffle() reorders in place, sample() picks distinct items, choices() allows repeats. |
| 82 | [Pretty JSON to a File](082-json-dump-indent-files/README.md) | json.dump(obj, file, indent=2) writes readable JSON; json.load(file) reads it back as Python objects. |
| 83 | [Digging in Nested JSON](083-json-nested-bookmarks/README.md) | Loaded JSON becomes nested dicts and lists, navigated by alternating key lookups and indexing. |
| 84 | [CSV Scores Round Trip](084-csv-writer-reader-scores/README.md) | csv.writer writes rows from lists and csv.reader reads them back as lists of strings. |
| 85 | [DictReader Orders](085-csv-dictreader-orders/README.md) | csv.DictReader maps each row to a dict keyed by the header row, so columns are accessed by name. |
| 86 | [pathlib: Join and Check](086-pathlib-join-exists/README.md) | Path objects join with /, and .exists(), .is_file() and .is_dir() test what a path points at. |
| 87 | [Glob Treasure Hunt](087-pathlib-glob-treasure-hunt/README.md) | Path.glob(pattern) finds files matching a pattern like '*.txt' without listing everything by hand. |
| 88 | [read_text, write_text, No open()](088-pathlib-read-write-text/README.md) | Path.read_text() and Path.write_text() handle a whole file in one call, with no explicit open or close. |
| 89 | [A Greeter with sys.argv](089-sys-argv-greeter-cli/README.md) | sys.argv is the list of command-line arguments: argv[0] is the script name and the rest are the user's words. |
| 90 | [Mini Project: The Snack Bar Menu Loop](090-cli-menu-loop-project/README.md) | A while True loop with input(), if/elif dispatch and break builds a simple interactive CLI menu. |
| 91 | [Mini Project: Contact Book in JSON](091-project-contact-book-json/README.md) | Combining dicts, functions and json.dump/load builds a persistent contact book in one file. |
| 92 | [Mini Project: Expense Tracker in CSV](092-project-expense-tracker-csv/README.md) | Appending rows to a CSV and reading them back with DictReader turns a file into a tiny ledger. |
| 93 | [Mini Project: Quiz Game from JSON](093-project-quiz-game-json/README.md) | Loading structured data from JSON and looping with input() and a score counter builds a complete quiz game. |
| 94 | [Mini Project: To-Do List That Remembers](094-project-todo-file-persistence/README.md) | Reading lines from a file into a list and writing the list back on every change gives a program memory between runs. |
| 95 | [Mini Project: Password Generator](095-project-password-generator/README.md) | Combining string constants, random.choice and a loop (or comprehension) builds a random password generator. |
| 96 | [Mini Project: Word Frequency Detective](096-project-word-frequency-file/README.md) | Reading a file, normalizing words, counting with a dict and sorting by count finds a text's favorite words. |
| 97 | [Mini Project: Tiny Log Analyzer](097-project-log-analyser/README.md) | Splitting log lines into fields and tallying levels with a dict turns raw text into a summary. |
| 98 | [Mini Project: Backup a File with shutil](098-project-backup-copy-shutil/README.md) | shutil.copy(src, dst) copies a file; combining it with pathlib and dates makes a dated backup tool. |
| 99 | [Mini Project: Dice League](099-project-dice-league/README.md) | Combining random rolls, dicts of players, sorting and functions simulates a tiny tournament. |
| 100 | [Capstone Project: Bookmarks Manager](100-project-bookmarks-manager-cli/README.md) | A small CLI combining JSON files, dicts, functions, pathlib and error handling manages a real bookmarks collection. |


