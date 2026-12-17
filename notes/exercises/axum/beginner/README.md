
# Axum — Basic

A from-zero Axum course: your first router and handler, extractors, forms, JSON, shared state, in-memory CRUD, and small middleware, ending with three mini-project servers you build yourself.

Hint-only exercises — no solutions are included. Work in learning order.

| # | Exercise | Concept |
|---|----------|---------|
| 1 | [The Bouncer at the Door](001-what-is-a-server/README.md) | A web server is a program that listens on a socket, accepts HTTP requests, and hands each one to your code for a response. |
| 2 | [Hello, Router](002-first-route-and-handler/README.md) | Router::new().route(path, get(handler)) maps a URL path and HTTP method to an async handler function. |
| 3 | [Start Your Engines](003-running-with-tokio/README.md) | #[tokio::main] turns main into an async runtime, TcpListener::bind reserves an address, and axum::serve(listener, app) runs the server forever. |
| 4 | [A Tale of Two Routes](004-two-routes-two-pages/README.md) | One Router can hold many routes; each path dispatches to its own handler. |
| 5 | [Just the Text, Thanks](005-returning-plain-text/README.md) | Handlers can return String as well as &'static str; both become a text/plain response body. |
| 6 | [Now With Angle Brackets](006-returning-html/README.md) | axum::response::Html wraps a string so the response carries a text/html content type instead of text/plain. |
| 7 | [The Mystery of the Missing Page](007-the-mystery-404/README.md) | A request whose path matches no route gets Axum's built-in empty 404 response automatically. |
| 8 | [Same Door, Different Knock](008-same-path-different-methods/README.md) | A route dispatches on method as well as path: get() and post() handlers can share one path via method chaining. |
| 9 | [The Trailing Slash Trap](009-trailing-slash-trap/README.md) | Axum matches paths exactly: /about and /about/ are different paths unless you register both. |
| 10 | [Taking the Server's Pulse](010-health-check-endpoint/README.md) | A /health endpoint is a conventional route that load balancers and monitors poll to check the server is alive. |
| 11 | [Say It With a Status Code](011-status-code-basics/README.md) | Returning (StatusCode, body) as a tuple lets a handler choose the HTTP status alongside the response body. |
| 12 | [JSON, Fresh Off the Struct](012-json-response-struct/README.md) | axum::Json plus a serde::Serialize struct turns a Rust value into a JSON response with an application/json content type. |
| 13 | [A Whole Fleet of JSON](013-json-from-vec/README.md) | Json<Vec<T>> serializes a collection into a JSON array in one response. |
| 14 | [Headers Are Just Post-it Notes](014-custom-response-headers/README.md) | A handler can return (HeaderMap, body) or use AppendHeaders to attach custom response headers. |
| 15 | [The Strong Silent Type](015-status-only-responses/README.md) | A handler can return a bare StatusCode, producing a response with that status and an empty body. |
| 16 | [Born and Vanished](016-created-and-no-content/README.md) | 201 Created signals a successful creation; 204 No Content signals success with deliberately no response body. |
| 17 | [Mad Libs Response](017-dynamic-string-and-format/README.md) | Handlers can build responses dynamically with format! and return the resulting String. |
| 18 | [Dress Up Your Own Type](018-into-response-custom-type/README.md) | Implementing IntoResponse for your own type lets handlers return it directly, converting it into a response in one place. |
| 19 | [Costume Changes](019-response-content-types/README.md) | The same text bytes mean different things under different content types; the content-type header tells the client how to interpret the body. |
| 20 | [Name in the URL](020-path-extractor-single/README.md) | The Path<T> extractor pulls dynamic segments out of the URL pattern, where {name} in the route captures one segment. |
| 21 | [Numbers or Bust](021-path-extractor-typed/README.md) | Path<u64> asks Axum to parse the segment as a number; a non-numeric segment is rejected with a 400 before your handler runs. |
| 22 | [Two Names, One URL](022-path-extractor-multiple/README.md) | A Path tuple like Path<(String, String)> extracts several segments from one route pattern in order. |
| 23 | [Path With a Name Tag](023-path-struct-extractor/README.md) | Path<T> where T is a Deserialize struct maps named segments to named fields instead of anonymous tuple positions. |
| 24 | [Questions After the Question Mark](024-query-extractor-basics/README.md) | The Query<T> extractor parses the URL query string (?a=1&b=2) into a Deserialize struct. |
| 25 | [Maybe a Page Number](025-query-optional-fields/README.md) | Option<T> fields in a Query struct make parameters optional; absent ones arrive as None instead of rejecting the request. |
| 26 | [Defaults, Dear Watson](026-query-default-values/README.md) | serde's #[serde(default)] and default functions give Query fields fallback values when parameters are omitted. |
| 27 | [Catch-All Query Bag](027-query-hashmap/README.md) | Query<HashMap<String, String>> captures arbitrary query parameters without declaring fields in advance. |
| 28 | [Reading the Envelope](028-reading-request-headers/README.md) | The HeaderMap extractor gives a handler the request's headers; header names are looked up case-insensitively. |
| 29 | [Where Am I, What Am I Doing](029-uri-and-method-extractors/README.md) | The Uri and Method extractors hand a handler the full request URI and HTTP method without touching headers or body. |
| 30 | [The Form Signs Back](030-form-post-basics/README.md) | The Form<T> extractor parses an application/x-www-form-urlencoded request body into a Deserialize struct. |
| 31 | [Checkboxes Lie by Omission](031-form-checkbox-and-numbers/README.md) | Unchecked HTML checkboxes send nothing at all, so form structs model them as Option<String> or bool-with-default rather than plain bool. |
| 32 | [JSON In, JSON Out](032-json-post-basics/README.md) | Json<T> as a handler parameter deserializes the request's JSON body into a Deserialize struct; it must be the last extractor in the parameter list. |
| 33 | [A List Walks In](033-json-array-body/README.md) | Json<Vec<T>> deserializes a JSON array body into a vector of structs in one extractor. |
| 34 | [Address and Contents](034-path-plus-json-combo/README.md) | Extractors compose in one handler signature: infallible ones like Path first, the single body-consuming Json extractor last. |
| 35 | [Post, Then Bounce](035-form-redirect-after-post/README.md) | Redirect::to returns a response that sends the browser to another URL; after a form POST it prevents duplicate submissions on refresh. |
| 36 | [Temporary or Forever?](036-redirect-kinds/README.md) | Redirect::permanent sends 308 and Redirect::temporary sends 307; clients may cache permanent redirects and preserve the method on both. |
| 37 | [The Server Remembers One Thing](037-state-basics/README.md) | Router::with_state attaches shared state; the State<T> extractor hands each handler a clone of it. |
| 38 | [A Config in a Coat Pocket](038-state-struct-config/README.md) | State is usually a struct bundling several config values, shared by all handlers instead of global constants. |
| 39 | [The Click Counter](039-shared-counter-mutex/README.md) | Arc<Mutex<T>> in state lets many handlers mutate one shared value safely across concurrent requests. |
| 40 | [Counting at Full Speed](040-atomic-counter/README.md) | AtomicUsize with fetch_add replaces a Mutex when the shared state is a single number, trading locks for atomic operations. |
| 41 | [The Guest List](041-rwlock-vec-state/README.md) | Arc<RwLock<Vec<T>>> state supports many concurrent readers and occasional writers, a natural fit for in-memory collections. |
| 42 | [Every Page Keeps Score](042-per-page-hit-counts/README.md) | A HashMap inside shared state can track separate counters per key, combining Path extraction with mutable state. |
| 43 | [Passing State Downstairs](043-state-in-nested-router/README.md) | A nested router can receive its own state via its own with_state, independent of the outer router's state. |
| 44 | [A To-Do List Is Born](044-crud-create-and-list/README.md) | In-memory CRUD starts with two operations: POST to push a new item into shared Vec state, GET to list what is there. |
| 45 | [Pick One From the Pile](045-crud-get-one/README.md) | Fetching one item by index or id means returning Option-driven responses: the item, or a 404 when it is not there. |
| 46 | [Rewrite the List Item](046-crud-update-put/README.md) | An update handler combines Path (which item), Json (new content) and mutable state, and must handle the missing-item case. |
| 47 | [The Satisfying Delete](047-crud-delete/README.md) | DELETE removes an item from state and typically answers 204 No Content, or 404 when there was nothing to remove. |
| 48 | [IDs That Don't Move House](048-crud-with-stable-ids/README.md) | Storing items as structs with an id field (plus a next-id counter in state) gives items stable identities across deletions. |
| 49 | [Flip the Done Switch](049-crud-patch-toggle/README.md) | A PATCH-style endpoint modifies one field of an existing item, locating it by id and mutating through a write lock. |
| 50 | [Only the Unfinished](050-crud-filter-by-query/README.md) | Query parameters can filter a list response: the handler reads all items, then selects a subset before serializing. |
| 51 | [Find the Needle, Keep the Haystack](051-crud-search-text/README.md) | A substring search is a filter over item text, typically driven by a required or optional query parameter. |
| 52 | [How Many, and Begone](052-crud-count-and-clear/README.md) | Aggregate endpoints read derived facts from state (like a count), and bulk-delete endpoints clear a collection in one mutation. |
| 53 | [Result Is the Answer](053-result-handler-errors/README.md) | Handlers may return Result<T, E> where T and E both implement IntoResponse; Err selects the error response. |
| 54 | [An Error With a Business Card](054-custom-error-type/README.md) | A custom error enum implementing IntoResponse centralizes how an app turns failures into status codes and messages. |
| 55 | [Bouncer for Bad Input](055-validation-errors/README.md) | Manual validation in a handler turns domain rules (length, range) into 400 responses before any state changes. |
| 56 | [Errors Deserve JSON Too](056-error-json-body/README.md) | API errors are often JSON bodies like {"error": "..."} paired with a status, produced by returning (StatusCode, Json<...>). |
| 57 | [A File, Served Straight](057-static-file-include-str/README.md) | include_str! embeds a file's contents into the binary at compile time; a handler can return them as a response body. |
| 58 | [Polite Notes for Robots](058-static-robots-txt/README.md) | Serving fixed text at a well-known path with an explicit text/plain content type is the simplest form of static content. |
| 59 | [Take This File and Go](059-download-header/README.md) | A Content-Disposition: attachment header tells browsers to download the body as a named file instead of displaying it. |
| 60 | [A Mall Inside the Mall](060-router-nesting/README.md) | Router::nest(prefix, sub_router) mounts a whole router under a path prefix; inner routes are written relative to it. |
| 61 | [Two Rivers, One Router](061-router-merge/README.md) | Router::merge combines two routers' routes into one, letting features live in separate functions or modules. |
| 62 | [Version One, Version Two](062-api-versioning-nest/README.md) | Nesting the same feature router shape under /v1 and /v2 prefixes is the standard layout for versioned APIs. |
| 63 | [Right Path, Wrong Verb](063-method-not-allowed/README.md) | When a path exists but the method does not, Axum answers 405 Method Not Allowed by default. |
| 64 | [A Nicer Dead End](064-fallback-404-page/README.md) | Router::fallback registers a handler for every request that matches no route, replacing the default empty 404. |
| 65 | [The Polite Bouncer's Notebook](065-middleware-logging/README.md) | middleware::from_fn wraps every request with a function that can inspect it, call next.run(request), and inspect the response. |
| 66 | [Every Request Gets a Number](066-middleware-request-id/README.md) | Middleware can mutate the response after next.run, e.g. inserting an x-request-id header built from a shared atomic counter. |
| 67 | [How Long Was I Waiting?](067-middleware-timing/README.md) | Middleware can time the handler by recording an Instant before next.run and computing elapsed afterwards, then exposing it in a header. |
| 68 | [The Velvet Rope](068-middleware-auth-gate/README.md) | Middleware can short-circuit: inspect a header and return an error response without ever calling next. |
| 69 | [A Stamp on Every Letter](069-middleware-add-header-all/README.md) | A single layer can guarantee a header on every response, including errors and fallbacks, because middleware wraps the whole router. |
| 70 | [Landing the Plane](070-graceful-shutdown/README.md) | axum::serve(...).with_graceful_shutdown(signal) stops accepting new connections and finishes in-flight ones when the signal future resolves. |
| 71 | [No Server Required](071-testing-handler-directly/README.md) | Handlers are plain async functions: a #[tokio::test] can call one directly and assert on the returned value without any HTTP. |
| 72 | [A Full Request, In a Test](072-testing-router-oneshot/README.md) | tower::ServiceExt::oneshot sends a hand-built Request through the whole Router in a test, exercising routing and extractors without a network. |
| 73 | [From Vec to <ul>](073-html-list-rendering/README.md) | Rendering a collection as HTML means mapping items to strings and joining them into one Html response — the manual ancestor of templating. |
| 74 | [The Suggestion Box](074-html-form-post-echo/README.md) | A complete form round-trip pairs a GET page containing the form with a POST handler rendering the submitted values into a fresh HTML page. |
| 75 | [Two Doors on One Wall](075-two-forms-one-page/README.md) | Multiple forms on one page simply POST to different routes; the page is static while each handler owns one action. |
| 76 | [A Page That Listens](076-query-driven-html/README.md) | Query parameters can drive rendered HTML, turning one route into a small family of pages selected by the URL. |
| 77 | [One Route, Two Costumes](077-json-or-html-negotiation/README.md) | A handler can inspect the Accept header and choose between a Json and an Html representation of the same data. |
| 78 | [Page Two of the Saga](078-pagination-basics/README.md) | Pagination is slicing a collection by offset and limit, both arriving as query parameters with sensible defaults. |
| 79 | [Alphabetical, Your Way](079-sorting-by-query/README.md) | A query parameter can select a sort order applied to a cloned collection before responding, keeping stored order untouched. |
| 80 | [The Quiet Methods](080-head-and-options-awareness/README.md) | Routes registered with get() automatically answer HEAD requests with the GET headers and no body. |
| 81 | [Too Much of a Good Thing](081-body-size-limit-awareness/README.md) | Body extractors enforce a default request size limit (2MB in Axum) and reject oversized bodies with 413 Payload Too Large. |
| 82 | [The Other Pocket](082-extension-vs-state/README.md) | Extension layers attach per-request values that handlers extract with Extension<T>; unlike State it is added by middleware/layer rather than with_state. |
| 83 | [One State to Hold It All](083-multiple-state-fields-struct/README.md) | Real apps bundle everything shared into one state struct — collections, counters, config — rather than juggling several states. |
| 84 | [A Garden, Pre-Planted](084-seed-data-endpoint/README.md) | Seeding state at startup means constructing the state value with initial contents before the server starts, so first requests already see data. |
| 85 | [Name Taken, Sorry](085-unique-usernames-check/README.md) | Checking membership in shared state before inserting turns a plain create endpoint into one that can answer 409 Conflict. |
| 86 | [The Password Is 'Pasta'](086-login-form-fake-auth/README.md) | A form POST handler can compare submitted credentials against hard-coded values and branch between success and 401 responses — authentication's shape without its storage. |
| 87 | [Crumb Trail](087-cookie-reading/README.md) | Cookies arrive in the Cookie request header as name=value pairs separated by semicolons; reading them manually is parsing that header. |
| 88 | [Leave a Crumb Behind](088-setting-a-cookie/README.md) | A Set-Cookie response header asks the browser to store a cookie; handlers add it like any other response header. |
| 89 | [Permission to Phone Home](089-cors-awareness/README.md) | Browsers block cross-origin fetch calls unless the server sends CORS headers; tower-http's CorsLayer adds them. |
| 90 | [Professional Narration](090-trace-layer-peek/README.md) | tower-http's TraceLayer adds production-style request/response logging middleware maintained by the ecosystem, enabled with one layer. |
| 91 | [Public Door, Staff Door](091-serve-two-routers-two-ports/README.md) | One process can run two servers on two ports by spawning a second axum::serve in a tokio task. |
| 92 | [The Port Is a Rumor](092-env-port-config/README.md) | Reading configuration from environment variables with std::env keeps ports and settings out of the source code. |
| 93 | [How Long Have You Been Awake?](093-uptime-endpoint/README.md) | Storing an Instant in state at startup lets handlers report process uptime, since Instant supports elapsed() at any later moment. |
| 94 | [Server-Side Dice](094-random-dice-endpoint/README.md) | Handlers can compute non-deterministic responses per request; a tiny hand-rolled pseudo-random source (clock-seeded) needs no external crates. |
| 95 | [Mini-Project: Bookmark Hoard (Setup)](095-mini-project-bookmarks-part-setup/README.md) | Capstone setup: model a bookmark as a struct with id, title, url and tags, held in id-based shared state like the CRUD exercises. |
| 96 | [Mini-Project: Bookmark Hoard (Complete)](096-mini-project-bookmarks-complete/README.md) | Capstone completion: a small API becomes a product when it has get-one, delete, tag filtering and an HTML view over the same data. |
| 97 | [Mini-Project: The Tiny Noticeboard](097-mini-project-message-board/README.md) | Capstone: a form-driven app where POST appends to shared state and GET renders the accumulated state as HTML — the classic message board loop. |
| 98 | [Mini-Project: Kanban API (Cards)](098-mini-project-kanban-api-columns/README.md) | Capstone part one: a kanban API models cards with a column field; creating and listing cards is CRUD with a domain costume on. |
| 99 | [Mini-Project: Kanban API (Moves)](099-mini-project-kanban-api-move/README.md) | Capstone part two: moving a card is a targeted field update by id — PATCH semantics over shared state, with validation on the destination. |
| 100 | [Mini-Project: Your Call, Captain](100-mini-project-your-own-server/README.md) | Capstone finale: combining routing, extractors, state, CRUD, errors and one middleware into an original small server is the real graduation test. |


