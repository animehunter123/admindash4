# Exercises — admindash4 v0.0.34

Learn the stack by building it in miniature: **150 exercises**,
each one a folder you can `cd` into, read the README, and start.
(The exercises themselves are unchanged since v0.0.32 — the
subfolder layout and the old-path map below still stand.)
Every exercise has a `question/` folder (starting code + task)
and a `solution/` folder (completed code + an explanation of the
mechanism). No exercise depends on another exercise's folder —
each is self-contained — but they are ordered so each one assumes
only the ones before it.

## Layout: six subfolders

The level and topic are visible from the folder name:

| Subfolder | Exercises | What it is |
| --- | --- | --- |
| `rust-basic/` | exercise01–08, 53–69 | Rust from zero: values, ownership, errors, iterators, tests, CLI mini-projects |
| `axum-basic/` | exercise09–16, 70–86 | Axum web servers: routing, extractors, JSON, state, middleware, auth-shaped patterns, testing |
| `maud-basic/` | exercise17–20, 87–97 | Maud templates: components, layouts, escaping, forms, tables, error pages |
| `htmx-basic/` | exercise21–28, 98–114 | htmx live fragments: swaps, polling, infinite scroll, modals, validation, mini dashboards |
| `typescript-basic/` | exercise29–39, 115–128 | TypeScript from zero: types, DOM, events, forms, localStorage, first webpages |
| `typescript-intermediate/` | exercise40–52, 129–150 | TypeScript with fetch/JSON/APIs: async, search/filter/sort, CRUD clients, small apps |

## The two tracks

| Track | Exercises | What it is |
| --- | --- | --- |
| **A — Rust → Axum → Maud/htmx** | exercise01–28, 53–114 | Rust from zero, then web servers with Axum, HTML with Maud, live fragments with htmx, ending in mini admindash4-like pages (nav + board + search + widgets). |
| **B — TypeScript from zero** | exercise29–52, 115–150 | TypeScript from zero, then webpages you run with `python3 -m http.server`, then `fetch` + JSON, ending in a page that talks to a tiny JSON API (nav + board + search + add + delete) and a small dashboard app. |

## Where the old exerciseNN paths went

In v0.0.27–v0.0.31 the exercises lived flat as
`notes/exercises/exerciseNN/`. In v0.0.32 they moved into the
subfolders above; the numbers did not change. If an old link,
note, or memory says `notes/exercises/exerciseNN`, read it as:

| Old path | New path |
| --- | --- |
| `notes/exercises/exercise01`–`exercise08` | `notes/exercises/rust-basic/exercise01`–`exercise08` |
| `notes/exercises/exercise09`–`exercise16` | `notes/exercises/axum-basic/exercise09`–`exercise16` |
| `notes/exercises/exercise17`–`exercise20` | `notes/exercises/maud-basic/exercise17`–`exercise20` |
| `notes/exercises/exercise21`–`exercise28` | `notes/exercises/htmx-basic/exercise21`–`exercise28` |
| `notes/exercises/exercise29`–`exercise39` | `notes/exercises/typescript-basic/exercise29`–`exercise39` |
| `notes/exercises/exercise40`–`exercise52` | `notes/exercises/typescript-intermediate/exercise40`–`exercise52` |

New exercises 53–150 were created in the subfolders directly.
One relative path inside an old exercise was fixed by the move:
`typescript-basic/exercise29/solution/README.md` now points at
the project's TypeScript compiler with one more `../` than before
(`../../../../../frontend/node_modules/.bin/tsc -p .`).

## How to use them

1. Pick a track and start at its first exercise. Do them **in
   order** — each one teaches one thing and the next one uses it.
2. `cd` into `question/`, read its `README.md`, do the task.
   Every README states **one runnable command** (e.g. `cargo run`,
   `node main.js`, `python3 -m http.server 8000`).
3. Check your work against the "Check you got it right" section.
4. Only then look at `solution/` — and read its README, which
   explains the *mechanism*, not just the answer. If your solution
   works differently and still passes the check, yours is also
   right.
5. If you get stuck for more than 15 minutes: read the solution
   README (not the code), go back, and try again. Getting stuck
   is the lesson; copying is not.

## Reading order — rust-basic (Rust from zero)

| # | Title | What it teaches | Run |
| --- | --- | --- | --- |
| 01 | Hello, Rust | `cargo run`, `println!` | `cargo run` |
| 02 | Variables and types | `let`, inference, shadowing | `cargo run` |
| 03 | Ownership and borrowing | move vs borrow, `&str` | `cargo run` |
| 04 | Structs and enums | records, variants, `match` | `cargo run` |
| 05 | Result and Option | no exceptions, no null | `cargo run` |
| 06 | Iterators and closures | filter/map/collect | `cargo run` |
| 07 | Modules and tests | `mod`, `cargo test` | `cargo test` |
| 08 | Mini project: word counter CLI | args, files, `Result` | `cargo run` |
| 53 | Strings: String vs &str | `String`, `&str`, `push_str`, `format!` | `cargo run` |
| 54 | Vectors: growable lists | `Vec`, `push`/`pop`, indexing, iteration | `cargo run` |
| 55 | HashMap: counting words | `HashMap`, `entry`, `or_insert`, counting | `cargo run` |
| 56 | Lifetimes: returning the longest string | lifetime `'a`, borrowed return values | `cargo run` |
| 57 | Traits: shared behaviour | `trait`, `impl`, `Display`, trait bounds | `cargo run` |
| 58 | Generics: one function, many types | generic `fn largest<T>`, trait bounds `PartialOrd` | `cargo run` |
| 59 | Error handling with `?` | `?` operator, `Result` propagation, `io::Error` | `cargo run` |
| 60 | A custom error type | custom `Error` enum, `Display`, `std::error::Error` | `cargo run` |
| 61 | Closures that capture | closure capture, `move`, `sort_by_key` | `cargo run` |
| 62 | Iterators II: chains that do the work | `flat_map`, `fold`, `zip`, `enumerate`, iterator chains | `cargo run` |
| 63 | Pattern matching, deep | match guards, `if let`, `while let`, destructuring | `cargo run` |
| 64 | Smart pointers: Box, Rc, RefCell | `Box`, `Rc`, `RefCell`, shared ownership | `cargo run` |
| 65 | Threads and channels | `thread::spawn`, `join`, `mpsc` channels | `cargo run` |
| 66 | File I/O: write it, read it back | `fs::write`, `fs::read_to_string`, `BufReader`, lines | `cargo run` |
| 67 | CLI arguments: parse or explain | `env::args`, parsing, `process::exit`, usage text | `cargo run` |
| 68 | Testing II: tables and messages | `#[test]`, table-driven tests, `assert_eq!` messages | `cargo test` |
| 69 | Mini project: a todo list CLI | CLI mini-project, file persistence, subcommands | `cargo run` |

## Reading order — axum-basic (Axum web servers)

| # | Title | What it teaches | Run |
| --- | --- | --- | --- |
| 09 | Your first Axum server | router, handler, tokio | `cargo run` |
| 10 | Routing | many pages, one server | `cargo run` |
| 11 | Extractors: Path and Query | reading the URL | `cargo run` |
| 12 | JSON in and out | serde, `Json<T>` | `cargo run` |
| 13 | Shared state: a counter | `Arc<Mutex<T>>`, `State` | `cargo run` |
| 14 | Forms | `Form<T>`, plain HTML forms | `cargo run` |
| 15 | Errors: saying no nicely | `Result` handlers, 404s | `cargo run` |
| 16 | Mini project: notes JSON API | the whole API shape | `cargo run` |
| 70 | Middleware: log every request | middleware `from_fn`, `Next`, request logging | `cargo run` |
| 71 | Request headers: who is asking? | `HeaderMap` extractor, `user-agent`, optional headers | `cargo run` |
| 72 | Response headers and status codes | returning `(StatusCode, HeaderMap, body)`, custom headers | `cargo run` |
| 73 | Static files: serve a folder | `ServeDir`, `nest_service`, static assets | `cargo run` |
| 74 | Shared state II: a todo list | `Arc<RwLock<Vec<T>>>`, read/write locks, GET + POST | `cargo run` |
| 75 | JSON validation: reject bad input | input validation, `422 Unprocessable Entity`, error JSON | `cargo run` |
| 76 | Query II: pagination | `Query` struct, `page`/`per_page`, slicing a list | `cargo run` |
| 77 | Path II: nested routes | nested `Path` params, `/users/{id}/posts/{pid}` | `cargo run` |
| 78 | Forms II: checkboxes and optional fields | `Form`, `Option<T>`, checkboxes, `#[serde(default)]` | `cargo run` |
| 79 | Cookies: remember the visitor | reading `cookie` header, `set-cookie` response header | `cargo run` |
| 80 | Redirects: send them somewhere else | `Redirect`, 303 vs 301, POST-redirect-GET | `cargo run` |
| 81 | Error pages: a friendly 404 | `fallback`, custom 404 HTML, `StatusCode` responses | `cargo run` |
| 82 | JSON CRUD: the full set | PUT + DELETE, `State` store, 404 on missing id | `cargo run` |
| 83 | Testing handlers without a server | `#[tokio::test]`, calling a handler directly, `oneshot` | `cargo test` |
| 84 | Content negotiation: JSON or HTML? | `Accept` header, `Json` vs `Html`, same data two ways | `cargo run` |
| 85 | Timeouts: don't wait forever | `TimeoutLayer`, slow handlers, 408/504 behaviour | `cargo run` |
| 86 | Mini project: a tiny blog server | mini-project, list + detail + add, in-memory store | `cargo run` |

## Reading order — maud-basic (Maud templates)

| # | Title | What it teaches | Run |
| --- | --- | --- | --- |
| 17 | Your first Maud template | `html!`, escaping | `cargo run` |
| 18 | Maud layout | one shell, many pages | `cargo run` |
| 19 | Maud loops and conditionals | `@for`, `@if` | `cargo run` |
| 20 | Escaping: the post that tried to hack you | XSS, `PreEscaped` | `cargo run` |
| 87 | Maud components: one function, many cards | Maud component fns, reusable `Markup` | `cargo run` |
| 88 | Maud layouts II: two shells | layout fns, public vs admin shell, `Markup` slots | `cargo run` |
| 89 | Maud forms: render what the user typed | rendering `<form>` in Maud, `value` attributes, re-render on error | `cargo run` |
| 90 | Escaping II: the bio that tried again | escaping in attributes, `PreEscaped` for trusted HTML only | `cargo run` |
| 91 | Maud tables: rows and a total | `@for` in tables, computed totals, formatting | `cargo run` |
| 92 | Maud partials: one renderer, two routes | shared fragment fns, full page vs fragment | `cargo run` |
| 93 | Maud conditional classes: active nav | `@if` in attributes, active link, status badges | `cargo run` |
| 94 | Maud selects: a dropdown from a list | `<select>` + `<option>`, `selected` attribute, `@for` | `cargo run` |
| 95 | Maud error pages: 404 and 500 in the shell | error templates in the layout, fallback + 500 | `cargo run` |
| 96 | Maud + JSON: the same note, two shapes | one struct, HTML route + JSON route | `cargo run` |
| 97 | Mini project: a Maud bookmark list | mini-project, links + tags + search filter | `cargo run` |

## Reading order — htmx-basic (htmx live fragments)

| # | Title | What it teaches | Run |
| --- | --- | --- | --- |
| 21 | htmx: load a fragment | `hx-get`, `hx-target` | `cargo run` |
| 22 | htmx: post a form | `hx-post`, shared fragment fn | `cargo run` |
| 23 | htmx: live search filter | `hx-trigger`, debounce | `cargo run` |
| 24 | htmx: delete with a confirm | `hx-confirm`, `Path` | `cargo run` |
| 25 | Mini dashboard 1: nav and shell | the shell + active link | `cargo run` |
| 26 | Mini dashboard 2: the board | posts + add form | `cargo run` |
| 27 | Mini dashboard 3: search | search across lists | `cargo run` |
| 28 | Mini dashboard 4: widgets and the finish | run fragments + the admindash4 map | `cargo run` |
| 98 | htmx out-of-band swaps | `hx-swap-oob`, updating two places with one response | `cargo run` |
| 99 | htmx polling: a live clock | `hx-trigger="every 2s"`, polling fragments | `cargo run` |
| 100 | htmx infinite scroll | `hx-trigger="revealed"`, paged fragments | `cargo run` |
| 101 | htmx modal: load the dialog | modal via `hx-get` into a dialog div, close with `hx-swap` | `cargo run` |
| 102 | htmx validation: check as you type | `hx-trigger="change"`, server-side validation fragment | `cargo run` |
| 103 | htmx indicators: show the spinner | `hx-indicator`, loading state without JavaScript | `cargo run` |
| 104 | htmx swaps: replace, append, prepend | `hx-swap` styles, `innerHTML` vs `outerHTML` vs `beforeend` | `cargo run` |
| 105 | htmx edit-in-place: click a row to edit it | click-to-edit, `hx-swap="outerHTML"`, form round-trip | `cargo run` |
| 106 | htmx tabs: one panel at a time | tab fragments, `hx-get` per tab, active state | `cargo run` |
| 107 | htmx toasts: tell them it worked | toast via OOB swap, auto-clear, feedback pattern | `cargo run` |
| 108 | htmx sorting: click a header | sortable table, `hx-get` with query, server-side sort | `cargo run` |
| 109 | htmx pagination: prev / next | paged fragments, prev/next buttons, page state in the URL | `cargo run` |
| 110 | htmx lazy load: fetch when seen | `hx-trigger="load"` vs `revealed`, deferred widgets | `cargo run` |
| 111 | htmx search: keys, debounced | `keyup changed delay:300ms`, `hx-include`, search-as-you-type | `cargo run` |
| 112 | htmx + Maud: the shared fragment rule | one renderer for page + fragment, no drift | `cargo run` |
| 113 | Mini dashboard 5: polling widgets | capstone, polling widget panels, shared fragment fns | `cargo run` |
| 114 | Mini dashboard 6: board + count + toast | capstone, OOB count + toast + board, the admindash4 map | `cargo run` |

## Reading order — typescript-basic (TypeScript from zero + first webpages)

| # | Title | What it teaches | Run |
| --- | --- | --- | --- |
| 29 | Variables and types | `let`/`const`, `: type` | `node main.js` |
| 30 | Functions | signatures, arrow functions | `node main.js` |
| 31 | Arrays | filter/map/forEach | `node main.js` |
| 32 | Objects | interfaces, destructuring | `node main.js` |
| 33 | Control flow | if/switch/for, deny by default | `node main.js` |
| 34 | Your first webpage: finding elements | DOM, `getElementById` | `python3 -m http.server 8000` |
| 35 | DOM manipulation: build a list | `createElement`, `appendChild` | `python3 -m http.server 8000` |
| 36 | Events: clicks and keys | `addEventListener` | `python3 -m http.server 8000` |
| 37 | Forms: reading input without a reload | `preventDefault` | `python3 -m http.server 8000` |
| 38 | Render a list of objects | data → cards | `python3 -m http.server 8000` |
| 39 | Search filter on a page | `input` event, re-render | `python3 -m http.server 8000` |
| 115 | Union types and type guards | union types `string \| number`, type guards, `typeof` | `node main.js` |
| 116 | Classes: data with methods | `class`, constructor, methods, `this` | `node main.js` |
| 117 | Destructuring and spread | destructuring, spread `...`, rest, copying objects | `node main.js` |
| 118 | Template literals and string methods | template literals, `toUpperCase`, `includes`, `split`, `trim` | `node main.js` |
| 119 | Dates: right now, formatted | `Date`, `toLocaleString`, arithmetic on timestamps | `node main.js` |
| 120 | Timers: a ticking clock | `setInterval`, `clearInterval`, callbacks | `node main.js` |
| 121 | DOM: querySelectorAll and classList | `querySelectorAll`, `classList.toggle`, `forEach` on nodes | `python3 -m http.server 8000` |
| 122 | DOM: build a table from data | building a `<table>` with `createElement`, rows from data | `python3 -m http.server 8000` |
| 123 | Events II: delegation | event delegation, one listener, `event.target`, `closest` | `python3 -m http.server 8000` |
| 124 | Forms II: validation messages | form validation, inline errors, disabling submit | `python3 -m http.server 8000` |
| 125 | localStorage II: save a draft | saving form drafts, `input` event, restore on load | `python3 -m http.server 8000` |
| 126 | Dialog: the `<dialog>` element | `<dialog>`, `showModal()`, `close()`, backdrop | `python3 -m http.server 8000` |
| 127 | Sorting a list on the page | client-side sort, `sort()`, comparator, re-render | `python3 -m http.server 8000` |
| 128 | Mini project: counter + notes widget | mini-project, counter + notes, localStorage, combined skills | `python3 -m http.server 8000` |

## Reading order — typescript-intermediate (fetch/JSON/APIs + small client apps)

| # | Title | What it teaches | Run |
| --- | --- | --- | --- |
| 40 | fetch: load JSON from an API | `fetch`, `await`, `res.json()` | `python3 server.py` |
| 41 | fetch: post JSON to an API | POST, headers, `JSON.stringify` | `python3 server.py` |
| 42 | Loading and error states | try/catch, status lines | `python3 server.py` |
| 43 | localStorage: remember things | `getItem`/`setItem`, JSON | `python3 -m http.server 8000` |
| 44 | Modal dialog | show/hide, Escape, backdrop | `python3 -m http.server 8000` |
| 45 | Tabs | one `show()` owns the state | `python3 -m http.server 8000` |
| 46 | Theme toggle | body class + remembered choice | `python3 -m http.server 8000` |
| 47 | Keyboard shortcuts on a page | `/`, `n`, Esc, don't hijack typing | `python3 -m http.server 8000` |
| 48 | The other side: a tiny JSON API in Python | read a server, curl it | `python3 server.py` |
| 49 | Final project 1: load the notes | fetch + render | `python3 server.py` |
| 50 | Final project 2: add a note | POST form + status | `python3 server.py` |
| 51 | Final project 3: search and delete | filter + confirm delete | `python3 server.py` |
| 52 | Final project 4: polish and the map | remembered query + the map | `python3 server.py` |
| 129 | async/await: one by one, or all at once | async/await, `Promise.all`, sequential vs parallel | `node main.js` |
| 130 | fetch II: query parameters | `URLSearchParams`, building query strings, server-side filter | `python3 server.py` |
| 131 | fetch error handling: when the API says no | HTTP errors, `!res.ok`, `try/catch`, user-facing messages | `python3 server.py` |
| 132 | JSON APIs: render the users | rendering a typed API list, `interface`, fetch + render | `python3 server.py` |
| 133 | Search, filter, and sort — together | combined client-side search + filter + sort, one render | `python3 server.py` |
| 134 | Debounced search input | debounce with `setTimeout`/`clearTimeout`, search-as-you-type | `python3 -m http.server 8000` |
| 135 | Pagination, client-side | client-side paging, `slice`, page state, prev/next | `python3 -m http.server 8000` |
| 136 | CRUD client: create with POST | POST + re-render, `JSON.stringify`, status line | `python3 server.py` |
| 137 | CRUD client: edit with PUT | PUT, edit form pre-filled, re-render after save | `python3 server.py` |
| 138 | CRUD client: delete with a confirm | DELETE, `confirm()`, removing from the list | `python3 server.py` |
| 139 | Loading skeletons and empty states | loading / empty / error states, three renders of one list | `python3 server.py` |
| 140 | localStorage cache: fast, then fresh | caching API results, stale-while-revalidate, timestamps | `python3 server.py` |
| 141 | Theme II: follow the system, allow an override | `prefers-color-scheme`, `matchMedia`, override in localStorage | `python3 -m http.server 8000` |
| 142 | Keyboard shortcuts II: a command palette | `/` to open, filter as you type, arrows + Enter, Esc to close | `python3 -m http.server 8000` |
| 143 | Tabs II: the URL remembers the tab | hash routing, `location.hash`, `hashchange`, deep-linkable tabs | `python3 -m http.server 8000` |
| 144 | Modal II: a form inside a modal | modal + form, submit from a dialog, close on success | `python3 server.py` |
| 145 | Toast notifications | toasts, `setTimeout` to dismiss, stacking, types | `python3 -m http.server 8000` |
| 146 | Drag-and-drop reorder | HTML5 drag events, `draggable`, `dragover`, reordering data | `python3 -m http.server 8000` |
| 147 | Form validation with fetch: the server says no | server-side validation errors, showing field errors, keeping input | `python3 server.py` |
| 148 | Online / offline indicator | `navigator.onLine`, `online`/`offline` events, status banner | `python3 -m http.server 8000` |
| 149 | Small client app 1: the notes app | client app, fetch + search + sort + add + delete | `python3 server.py` |
| 150 | Small client app 2: the dashboard | client app capstone, widgets + clock + notes + the map | `python3 server.py` |

## How to run / check each one

- **Rust exercises (01–28, 53–114):** `cargo run` (or `cargo test` for
  exercises 07, 68, 83) inside `question/` or `solution/`. Axum/Maud/htmx
  exercises print a `listening on http://127.0.0.1:3xxx` line — open that
  URL, or `curl` it as the README says. They need no network: dependencies
  are pinned to the versions in the project's `backend/Cargo.lock` (axum 0.8,
  maud 0.27, tokio 1, serde 1) and build `--offline` from the local cargo
  cache when it is populated (run one online `cargo build` in `backend/`
  first, as the runbook describes). Each exercise listens on its own port
  (3001–3065), so several can run at once. Stop a server with Ctrl+C.
  Exercise 03's `question/` intentionally does NOT compile (borrow of a
  moved value is the task itself — see its README).
- **Pure TypeScript (29–33, 115–120, 129):** `node main.js`. The shipped
  `main.js` is compiled from `main.ts` — if you edit `main.ts`,
  recompile with `npx tsc` (TypeScript installed) or the
  project's compiler:
  `~/workspace/work/admindash4/frontend/node_modules/.bin/tsc -p .`
  (run from the exercise folder; it reads the local
  `tsconfig.json`).
- **Webpages (34–39, 43–47, 121–128, 134, 135, 141–143, 145, 146, 148):**
  `python3 -m http.server 8000`, then open `http://localhost:8000/` in a
  browser.
- **API exercises (40–42, 48–52, 130–133, 136–140, 144, 147, 149–150):**
  `python3 server.py`, then open `http://localhost:8000/` — the one server
  serves the page AND the API. `server.py` needs only the Python standard
  library. Its notes live in memory: restarting it resets them.
  Exercises 130–150 share one richer `server.py` (notes + users + widgets,
  PUT/DELETE, a `/api/boom` that always answers 500, and a 400 for an empty
  title); exercises 40–42 and 48–52 keep their original smaller one.
- **Ports:** if 8000 is busy, use `python3 -m http.server 8001`
  (webpages) — but the API exercises must stay on 8000, because
  the page fetches `/api/notes` on the same origin.

## What each group teaches (the arc)

- **rust-basic 01–08:** think in Rust — ownership, `Result`/`Option`,
  iterators, tests. Without these, Axum reads like magic.
- **rust-basic 53–69:** think in Rust, deeper — strings and collections,
  lifetimes and traits, errors you name yourself, threads and files,
  ending in a CLI that persists to disk.
- **axum-basic 09–16:** think in HTTP — a handler is a function, the
  URL is its arguments, JSON is just structs.
- **axum-basic 70–86:** think in HTTP, deeper — middleware, headers,
  cookies, redirects, validation, CRUD, timeouts, and testing a
  handler without a server.
- **maud-basic 17–20:** think in Maud — the server builds the page, and
  escaping is the default, not a chore.
- **maud-basic 87–97:** think in Maud, deeper — components, two layouts,
  forms that remember, tables, partials, error pages in the shell.
- **htmx-basic 21–24:** think in htmx — the server returns fragments,
  the browser swaps them; one renderer per list.
- **htmx-basic 98–114:** think in htmx, deeper — out-of-band swaps,
  polling, infinite scroll, modals, validation, edit-in-place, tabs,
  toasts, sorting, pagination, lazy load, and two dashboard capstones.
- **htmx-basic 25–28 + 113–114:** put it together — the mini dashboard is the
  admindash4 architecture with the features removed. Read
  `backend/src/main.rs` next to exercise 114 and you will
  recognise every piece.
- **typescript-basic 29–33:** think in TypeScript — types as contracts.
- **typescript-basic 115–120:** think in TypeScript, deeper — unions,
  classes, destructuring, strings, dates, timers.
- **typescript-basic 34–39:** think in the DOM — find it, build it, listen to it.
- **typescript-basic 121–128:** think in the DOM, deeper — delegation,
  validation, drafts, dialogs, sorting, and two widgets on one page.
- **typescript-intermediate 40–42:** think in `fetch` — the browser asks, the server
  answers, the page handles all three states.
- **typescript-intermediate 43–47:** the browser's own tools — storage, modals, tabs,
  themes, shortcuts.
- **typescript-intermediate 48–52:** the full loop — a page and an API, built by you,
  talking to each other.
- **typescript-intermediate 129–150:** think in the client — parallel fetches,
  query strings, error handling, combined search/filter/sort, debounce,
  paging, full CRUD, caching, palettes, hash tabs, toasts, drag-and-drop,
  and two small apps that put the whole track together.

## Verified (actually run, v0.0.32)

Structural check (kept as a scratch file outside the repo): every one
of the 150 exercise folders has `question/README.md` + `solution/README.md`
+ the code files its README promises, every question README states one
runnable command and a "Check you got it right" section, and every
solution README explains the mechanism. The README's per-folder counts
(25 / 25 / 15 / 25 / 25 / 35) match the directories on disk.

Sampled runs, new exercises (v0.0.32 additions):

- rust-basic exercise53 (Strings): `cargo run` in a temp copy → prints
  `Hello admindash4`, length 16 ✓
- rust-basic exercise68 (Testing II): `cargo test` in a temp copy → 2 tests pass ✓
- axum-basic exercise75 (JSON validation): `cargo run` + curl → 422 for an
  empty title, 201 for a real one ✓
- maud-basic exercise91 (Maud tables): `cargo run` + curl `/` → three rows
  and a total of 30 ✓
- htmx-basic exercise98 (out-of-band swaps): `cargo run` + curl POST `/add`
  → new `<li>` plus `<span id="count" hx-swap-oob="true">` ✓
- typescript-basic exercise115 (Union types): `node main.js` → `panel #3`
  and `panel board` ✓
- typescript-basic exercise121 (querySelectorAll): `python3 -m http.server`
  + fetch `/` and `main.js` → page and script both serve ✓
- typescript-intermediate exercise132 (render the users): `python3 server.py`
  + curl `/api/users` and fetch `/` → three users, page serves ✓
- typescript-intermediate exercise150 (dashboard capstone): `python3 server.py`
  + curl `/api/widgets` and `/api/notes` → widgets and notes both answer ✓

Full compile pass over the new exercises: all 98 new Rust solutions and
questions through `cargo check --offline` (question and solution checked
with `cargo clean -p` between them, because same-named packages share a
target dir), and all 36 new TypeScript exercises through `tsc -p .` for
both `question/` and `solution/` (the shipped `main.js` files are the
compiler's output, not hand-written). The v0.0.27 verification still
stands for the moved 52: Track A first/middle/last (ex01, ex14, ex28),
Track B first/middle/last (ex29, ex40, ex52), all 24 Track B exercises
through `tsc`, all 28 Track A solutions through `cargo check`. One
intentional non-compile survives the move: ex03/question does not
compile (borrow-of-moved-value is the task — its README says so).

If a check above fails on your machine, the likeliest cause is a
missing cache: run `cargo build` once in `backend/` (online) and
`npm install` once in `frontend/`, then retry the exercise.
