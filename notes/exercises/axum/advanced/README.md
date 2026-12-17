
# Axum

Axum beyond the basics: nested routing, precise extractors, middleware, sessions, uploads, SSE, and testing, ending in bookmark and kanban APIs. Hint-only, in the spirit of admindash4.

Hint-only exercises — no solutions are included. Work in learning order.

| # | Exercise | Concept |
|---|----------|---------|
| 26 | [Two Versions Walk Into a Nest](026-nested-api-v1-v2/README.md) | Router::nest can mount two sibling sub-routers so /api/v1 and /api/v2 evolve independently. |
| 27 | [The Polite Bouncer at the Fallback Door](027-fallback-404-handler/README.md) | Router::fallback registers the handler used when no route matches, replacing Axum's bare default 404. |
| 28 | [Wrong Verb, Right Answer](028-fallback-405-method-not-allowed/README.md) | MethodRouter::fallback runs when a path matches but the HTTP method does not, letting you customize the 405 response. |
| 29 | [The Wildcard Net](029-wildcard-catchall-route/README.md) | A {*rest} wildcard segment captures the remainder of a path, slashes included, as one String. |
| 30 | [To Slash or Not to Slash](030-trailing-slash-two-routes/README.md) | Axum treats /board and /board/ as different paths unless you register both or redirect one to the other. |
| 31 | [Nested Router, Own Diary](031-nested-router-own-state/README.md) | A nested router can carry its own state type via with_state, independent of the outer router's state. |
| 32 | [Two Chefs, One Route](032-merge-duplicate-route-panic/README.md) | Router::merge panics at startup if two merged routers claim the same path and method — a fail-fast duplicate check. |
| 33 | [A Layer That Only Guards One Wing](033-layer-scoped-to-nest/README.md) | Calling layer() on a sub-router before nesting scopes that middleware to just that branch of the app. |
| 34 | [Borrowing a Slice of State](034-state-fromref-substate/README.md) | FromRef lets a handler extract a sub-state (one field) from the app's larger state struct automatically. |
| 35 | [Two Names in One Path](035-path-tuple-multiple-segments/README.md) | Path<(A, B)> extracts several dynamic segments positionally as a tuple in declaration order. |
| 36 | [The UUID Bouncer](036-path-uuid-rejection/README.md) | Path<Uuid> parses the segment with FromStr; an unparseable value becomes a 400 rejection before your handler runs. |
| 37 | [Query Params With Safety Nets](037-query-defaults-and-option/README.md) | serde defaults (#[serde(default)] and default functions) plus Option<T> let Query<T> accept missing parameters gracefully. |
| 38 | [One Param, Many Values](038-query-repeated-params-vec/README.md) | Repeated query keys (?tag=a&tag=b) need special handling: serde_urlencoded collects them into a Vec only in supported extractor setups. |
| 39 | [The Checkbox That Lies by Omission](039-form-checkbox-bool-trick/README.md) | Unchecked HTML checkboxes submit nothing at all, so Form structs model them with Option or a default-false bool strategy. |
| 40 | [Sorry, That JSON Was Gibberish](040-json-rejection-custom-message/README.md) | JsonRejection classifies why a Json body failed (missing content type, syntax error, wrong shape) and can be matched to craft friendlier errors. |
| 41 | [Who Goes There, Browser?](041-typed-user-agent-header/README.md) | HeaderMap as a handler argument exposes raw request headers; typed header wrappers parse known headers into values. |
| 42 | [The Route That Matched](042-matched-path-and-original-uri/README.md) | MatchedPath gives the route pattern (e.g. /nodes/{id}) while OriginalUri preserves the full original request URI inside nested routers. |
| 43 | [No, You May Not Upload the Internet](043-body-size-limit-bytes/README.md) | DefaultBodyLimit and the Bytes extractor bound request body size; oversized bodies are rejected before allocation runs away. |
| 44 | [Passing Notes via Extensions](044-extension-request-id-echo/README.md) | Request extensions carry per-request data inserted by middleware; handlers read them with the Extension<T> extractor. |
| 45 | [Last One In Eats the Body](045-extractor-order-body-last/README.md) | Only one extractor may consume the request body, and it must be the last parameter; other extractors read parts only. |
| 46 | [One Enum, Many Costumes](046-into-response-armour-enum/README.md) | An enum implementing IntoResponse by delegating to each variant is the standard way to return different response kinds from one handler. |
| 47 | [The Never-Ending Reply](047-streaming-body-response/README.md) | Body::from_stream turns a Stream of byte chunks into a response body sent incrementally. |
| 48 | [Download This Report, Human](048-file-download-content-disposition/README.md) | A Content-Disposition: attachment header turns a normal response into a browser download with a chosen filename. |
| 49 | [Cache Me If You Can](049-response-builder-cache-headers/README.md) | Response::builder assembles status, headers and body step by step for responses tuples express awkwardly. |
| 50 | [HTML or JSON? Read the Accept Header](050-manual-content-negotiation/README.md) | Content negotiation inspects the Accept header to choose a representation when no framework helper is doing it for you. |
| 51 | [A Domain Type Learns HTTP Manners](051-into-response-domain-error-page/README.md) | Implementing IntoResponse for your own struct centralizes how that type is rendered everywhere it is returned. |
| 52 | [Moved, Briefly or Forever](052-redirect-status-codes-compared/README.md) | Redirect::to sends 303 See Other, Redirect::temporary sends 307, and Redirect::permanent sends 308 — method preservation differs. |
| 53 | [Every Error Gets a Status](053-app-error-status-table/README.md) | A mature AppError maps each variant to a deliberate (StatusCode, message) pair in one match inside IntoResponse. |
| 54 | [The ? Assembly Line](054-from-io-and-serde-errors/README.md) | From impls for io::Error and serde_json::Error let ? convert foreign errors into AppError automatically inside handlers. |
| 55 | [Your Title Is Too Short, Politely in JSON](055-validation-error-422-json/README.md) | Validation failures deserve 422 Unprocessable Content with a structured JSON body listing field problems, distinct from a 400 syntax error. |
| 56 | [Two Kinds of No](056-rejection-vs-domain-error/README.md) | Extractor rejections (framework-level, pre-handler) and AppError (domain-level, in-handler) are separate error channels with different shapes. |
| 57 | [All Errors Wear the Same Uniform](057-consistent-error-envelope/README.md) | Wrapping every error response in one JSON envelope {error: {code, message}} gives API clients a single shape to parse. |
| 58 | [Nobody Panics in Production (Visibly)](058-catch-panic-layer/README.md) | tower-http's CatchPanicLayer converts a handler panic into a 500 response instead of dropping the connection. |
| 59 | [Errors That Explain Themselves](059-thiserror-transparent-variants/README.md) | thiserror's #[error(transparent)] and #[from] attributes generate Display and From impls, shrinking hand-written error boilerplate. |
| 60 | [Middleware That Knows the Config](060-from-fn-with-state/README.md) | middleware::from_fn_with_state gives a middleware function access to application state, unlike plain from_fn. |
| 61 | [Guard the Room, Not the Building](061-route-layer-vs-router-layer/README.md) | route_layer applies middleware only to routes already registered on that router, while layer also wraps fallbacks and future routes — order changes meaning. |
| 62 | [Every Request Gets a Name Tag](062-request-id-middleware/README.md) | Middleware can generate a value, insert it into request extensions, and also stamp it on the outgoing response. |
| 63 | [How Long Was I Waiting?](063-timing-header-middleware/README.md) | Timing middleware records Instant::now() before next.run and computes elapsed time to annotate the response. |
| 64 | [Asking Permission Cross-Origin](064-cors-preflight-specific-origin/README.md) | CorsLayer answers OPTIONS preflight requests and stamps allow-origin headers; permissive and single-origin configs behave very differently. |
| 65 | [Onion Layers, Correct Order](065-layer-ordering-timeout-trace/README.md) | Layer execution order is reverse to registration intuition: the last layer added is the outermost wrapper around the router. |
| 66 | [Easy There, Speedy](066-simple-rate-limit-middleware/README.md) | A naive rate limiter is middleware plus shared state: count requests per key in state and reject past a limit with 429. |
| 67 | [Admin Pants Required](067-admin-only-route-layer/README.md) | A role-checking layer on a merged admin router turns a whole feature area admin-only without repeating checks per handler. |
| 68 | [Log the Visit, Not the Secrets](068-redacting-log-middleware/README.md) | Hand-written logging middleware controls exactly what is recorded — method and path yes, query strings with tokens no. |
| 69 | [Many Readers, One Writer](069-rwlock-vs-mutex-choice/README.md) | tokio's RwLock allows many concurrent readers or one writer, suiting read-heavy stores better than a plain Mutex. |
| 70 | [Cloning Is Cheap, Honest](070-arc-clone-cheap-state-proof/README.md) | State extraction clones the Arc, not the data behind it — all clones point at one shared store. |
| 71 | [Don't Sleep Holding the Keys](071-never-hold-lock-across-await/README.md) | Holding a MutexGuard across an .await blocks every other task needing that lock and can deadlock; copy what you need, drop the guard, then await. |
| 72 | [One Owner, No Locks](072-actor-state-with-mpsc/README.md) | An actor task owning the store, reached via mpsc messages with oneshot replies, replaces shared locks with message passing. |
| 73 | [Counting Without a Lock](073-atomic-visit-counter/README.md) | AtomicUsize in shared state counts events lock-free with fetch_add and Ordering choices. |
| 74 | [A Session in a Cookie Jar](074-session-cookie-handmade/README.md) | A handmade session is a random token in a cookie mapped server-side to a user id in state — no framework required. |
| 75 | [Sessions Grow Old](075-session-expiry-timestamp/README.md) | Storing an expiry Instant beside each session lets lookups reject stale tokens and lazily clean them up. |
| 76 | [HttpOnly, SameSite, and Other Seatbelts](076-cookie-attributes-hardening/README.md) | Cookie attributes (HttpOnly, SameSite, Path, Max-Age, Secure) control where a cookie travels and who can read it. |
| 77 | [Prove the Form Came From Us](077-csrf-token-form-check/README.md) | A CSRF token ties a form submission to a page you rendered: embed a per-session token in a hidden field and compare it on POST. |
| 78 | [Leaving? Clear Your Cookie](078-logout-expires-cookie/README.md) | Logout must do both halves: delete the server-side session and instruct the browser to drop the cookie via Max-Age=0. |
| 79 | [Many Files, One Form](079-multipart-multiple-files/README.md) | Multipart::next_field iterates fields one by one; file fields expose file_name() and bytes() while text fields give text(). |
| 80 | [Bouncer for File Types](080-upload-allowlist-and-size/README.md) | Upload validation checks the extension (or content type) against an allow-list and enforces a per-file byte cap before saving anything. |
| 81 | [Filenames That Try to Escape](081-safe-filename-sanitising/README.md) | User-supplied filenames may contain ../, slashes and absolute paths; sanitizing to a bare file name prevents directory traversal on save. |
| 82 | [Server-Sent Heartbeats](082-sse-clock-ticks/README.md) | Sse wraps a stream of Event values; each Event::default().data(...) becomes one text/event-stream message. |
| 83 | [One Announcement, Every Tab](083-sse-broadcast-to-clients/README.md) | tokio::sync::broadcast fans one published event out to many SSE subscribers, each with its own receiver. |
| 84 | [Events With Names and Payloads](084-sse-named-json-events/README.md) | SSE events can carry a name (event:) and a JSON data payload, letting one stream multiplex several message kinds. |
| 85 | [Testing the Post-and-Redirect Waltz](085-oneshot-form-post-redirect/README.md) | Oneshot tests can POST a urlencoded form body and assert the redirect status and Location header of the response. |
| 86 | [Cookies in the Test Kitchen](086-oneshot-cookie-roundtrip/README.md) | Tests can read Set-Cookie from a login response and replay it as a Cookie header, exercising a whole session flow without a browser. |
| 87 | [Testing the Gate, Open and Shut](087-testing-middleware-both-branches/README.md) | Middleware deserves direct oneshot tests for both its pass-through and rejection branches, including the exact rejection status. |
| 88 | [A Tidy Little Test Toolkit](088-test-body-helper-functions/README.md) | Small helpers (body_string, body_json, get, post_json) remove oneshot boilerplate so each test reads as intent, not plumbing. |
| 89 | [Oneshot and Its Cousin](089-oneshot-vs-service-call/README.md) | tower::ServiceExt::oneshot consumes the router clone per call; Service::call with ready-ness is the lower-level alternative used for repeated calls on one instance. |
| 90 | [Shutting Down Like a Gentleman](090-graceful-shutdown-ctrl-c/README.md) | axum::serve(...).with_graceful_shutdown(signal) stops accepting new connections on a signal and lets in-flight requests finish. |
| 91 | [Last Call for In-Flight Requests](091-shutdown-broadcast-inflight/README.md) | A tokio::sync::watch or Notify signal shared via state lets handlers learn shutdown began and wrap up deliberately. |
| 92 | [Full Page or Just the Good Bit?](092-htmx-request-header-branch/README.md) | HTMX sends an HX-Request: true header; branching on it lets one URL serve a full page to browsers and a fragment to HTMX swaps. |
| 93 | [Whispering Back to HTMX](093-htmx-response-headers/README.md) | HX-Trigger, HX-Redirect and HX-Retarget response headers let a handler steer HTMX behavior after a swap. |
| 94 | [One Row, Fresh Off the Server](094-htmx-row-fragment-endpoint/README.md) | Fragment endpoints return exactly the HTML a swap target needs — here, one <tr> or card for a just-edited item, reusing the same render fn as the full list. |
| 95 | [Search As You Type, Server Style](095-htmx-live-search-fragment/README.md) | A search-fragment endpoint takes the same Query params as a JSON search but renders result rows as HTML for hx-get swaps. |
| 96 | [Waking Up With Yesterday's Data](096-json-file-load-at-startup/README.md) | Loading state from a JSON file at startup means: read if present, deserialize, and fall back to a seeded default when the file is missing or corrupt. |
| 97 | [Every Change Hits the Disk](097-json-file-save-on-mutation/README.md) | Write-through persistence serializes the whole store to its JSON file after each successful mutation, inside the handler while state is locked. |
| 98 | [Write, Rename, Breathe Easy](098-json-atomic-write-and-backup/README.md) | Atomic saves write to a temp file then rename over the target, so a crash mid-write never leaves a truncated store; a .bak copy adds a second chance. |
| 99 | [Mini-Project: The Bookmark Vault API](099-mini-project-bookmark-api/README.md) | A complete JSON CRUD API combines State, Json, Path, AppError and oneshot tests in one small, honest service. |
| 100 | [Capstone: Mini Kanban API](100-mini-project-kanban-api-capstone/README.md) | A kanban API adds ordering and moves to CRUD: cards live in columns, and a move changes column and position atomically under one lock. |


