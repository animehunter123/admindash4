#!/usr/bin/env python3
"""Generate notes/exercises/ for admindash4 v0.0.27.

52 exercises, exercise01..exercise52. Track A (01-28): Rust beginner ->
Axum -> Maud/htmx, ending in a mini admindash4-like page. Track B (29-52):
TypeScript from zero, ending in a page that talks to a JSON API.

Each exercise gets question/ (starter + README) and solution/
(completed + README explaining the mechanism). Run this script from the
project root:  python3 /tmp/gen-exercises.py
It writes under notes/exercises/ only.
"""
import os, shutil, textwrap

# Where the exercises live. When this script sits in notes/ (as
# notes/exercises-generator.py), the target is notes/exercises next
# to it; otherwise fall back to the project path.
_HERE = os.path.dirname(os.path.abspath(__file__))
if os.path.basename(_HERE) == "notes":
    ROOT = os.path.join(_HERE, "exercises")
else:
    ROOT = "/home/hatch/workspace/work/admindash4/notes/exercises"
HTMX = "/home/hatch/workspace/work/admindash4/frontend/node_modules/htmx.org/dist/htmx.min.js"

def dedent(s):
    return textwrap.dedent(s).lstrip("\n")

def q_readme(track, num, title, goal, task_lines, run_cmd, check=None):
    lines = [
        f"# Exercise {num:02d} — {title}",
        "",
        f"**{track} · {num:02d}**",
        "",
        "## Goal",
        "",
        goal,
        "",
        "## Your task",
        "",
    ]
    for t in task_lines:
        lines.append(f"1. {t}" if len(task_lines) == 1 else f"- {t}")
    lines += [
        "",
        "## Run it",
        "",
        "```bash",
        run_cmd,
        "```",
        "",
    ]
    if check:
        lines += ["## Check you got it right", "", check, ""]
    lines += [
        "## Stuck?",
        "",
        """Read the error message out loud, then look in `../solution/` — but
only after you have tried. The solution README explains the mechanism,
it does not just give the answer.""",
        "",
    ]
    return "\n".join(lines)

def s_readme(track, num, title, mechanism, run_cmd):
    return "\n".join([
        f"# Exercise {num:02d} — {title} (solution)",
        "",
        f"**{track} · {num:02d}**",
        "",
        "## How it works",
        "",
        mechanism,
        "",
        "## Run it",
        "",
        "```bash",
        run_cmd,
        "```",
        "",
        "## What to notice",
        "",
        """Compare this with your `question/` attempt: the difference is the
lesson. If yours works differently and still passes the check, yours is
also right — there is rarely one true answer in code.""",
        "",
    ])

def rust_cargo_toml(name, deps=None):
    deps_toml = ""
    if deps:
        deps_toml = "\n[dependencies]\n" + "\n".join(deps) + "\n"
    return dedent(f"""\
        [package]
        name = "{name}"
        version = "0.1.0"
        edition = "2021"

        {deps_toml}""")

def rust_files(name, main_rs, deps=None, extra=None):
    files = {"Cargo.toml": rust_cargo_toml(name, deps),
             "src/main.rs": dedent(main_rs)}
    if extra:
        files.update(extra)
    return files

def ts_files(main_ts, html=None, extra=None):
    files = {"main.ts": dedent(main_ts),
             "tsconfig.json": dedent("""\
                {
                  "compilerOptions": {
                    "target": "ES2020",
                    "module": "ES2020",
                    "strict": true,
                    "moduleResolution": "node"
                  },
                  "include": ["main.ts"]
                }""")}
    if html:
        files["index.html"] = dedent(html)
    if extra:
        files.update(extra)
    return files

EXERCISES = []

def add(num, track, title, q_files, s_files, q_readme_text, s_readme_text):
    EXERCISES.append((num, track, title, q_files, s_files, q_readme_text, s_readme_text))

AXUM_DEPS = ['axum = "0.8"', 'tokio = { version = "1", features = ["full"] }',
             'serde = { version = "1", features = ["derive"] }',
             'serde_json = "1"']
MAUD_DEPS = AXUM_DEPS + ['maud = { version = "0.27", features = ["axum"] }']
# Exercises 21-28 serve static/htmx.min.js, so they need tower-http too.
HTMX_DEPS = MAUD_DEPS + ['tower-http = { version = "0.6", features = ["fs"] }']

# ---------------------------------------------------------------- Track A
# A01 hello
A = "Track A"
add(1, A, "Hello, Rust",
    rust_files("ex01_hello", '''\
        fn main() {
            // TODO: print "Hello, admindash4!" to the terminal.
            println!("Hello, world!");
        }
        '''),
    rust_files("ex01_hello", '''\
        fn main() {
            // println! is a macro (note the !). {} is a placeholder
            // that is filled in with the value after the comma.
            let project = "admindash4";
            println!("Hello, {}!", project);
        }
        '''),
    q_readme(A, 1, "Hello, Rust",
        "Run your first Rust program and see how `cargo run` works.",
        ["Change the program so it prints `Hello, admindash4!` instead of `Hello, world!`."],
        "cargo run"),
    s_readme(A, 1, "Hello, Rust",
        "`cargo run` compiles the crate in `Cargo.toml` and runs the binary.\n"
        "`println!` is a macro — the `!` is how you spot macros in Rust.\n"
        "`{}` inside the string is a slot; the values after the comma fill\n"
        "the slots in order. `let` binds a name to a value; the value's type\n"
        "(`&str` here) is inferred, you do not have to write it.",
        "cargo run"))

# A02 variables & types
add(2, A, "Variables and types",
    rust_files("ex02_vars", '''\
        fn main() {
            let title = "admindash4";
            let port = 9999;
            let fast = true;
            // TODO: print all three values in one line, e.g.
            // "admindash4 runs on port 9999, fast: true"
            // TODO: make a second variable `port` shadow the first one
            // with the value 8080, and print it too.
            println!("{} {} {}", title, port, fast);
        }
        '''),
    rust_files("ex02_vars", '''\
        fn main() {
            let title = "admindash4"; // &str (a string slice)
            let port = 9999;           // i32 (inferred integer)
            let fast = true;           // bool
            println!("{} runs on port {}, fast: {}", title, port, fast);
            // Shadowing: a NEW variable with the same name. The old one
            // is gone (this is not mutation — `port` was never `mut`).
            let port = 8080;
            println!("docker port: {}", port);
            // Types can be written out loud when it helps:
            let timeout_secs: u64 = 15;
            let ratio: f64 = 0.5;
            println!("timeout {}s, ratio {}", timeout_secs, ratio);
        }
        '''),
    q_readme(A, 2, "Variables and types",
        """Learn `let`, type inference, and shadowing — the three things you
will use in every Rust file.""",
        ["Print all three values in one readable line.",
         "Shadow `port` with 8080 and print that too."],
        "cargo run"),
    s_readme(A, 2, "Variables and types",
        "Rust infers types: `9999` becomes `i32`, `true` becomes `bool`.\n"
        "You only write the type when the compiler cannot infer it, or when\n"
        "you want to be explicit (`let timeout_secs: u64 = 15`). Variables\n"
        "are immutable by default — `let mut` opts into mutation.\n"
        "Shadowing (`let port = 8080;`) creates a *new* variable that hides\n"
        "the old one; it is the idiomatic way to transform a value without\n"
        "`mut`. admindash4 uses shadowing everywhere a value is parsed and\n"
        "then re-parsed.",
        "cargo run"))

# A03 ownership & borrowing
add(3, A, "Ownership and borrowing",
    rust_files("ex03_ownership", '''\
        fn shout(s: String) {
            println!("{}!", s);
        }

        fn main() {
            let title = String::from("admindash4");
            // TODO: call shout(title) TWICE. It only works once as written.
            // Fix it by changing shout to BORROW the string instead of
            // owning it — change the parameter type, not the calls.
            shout(title);
            println!("still have it: {}", title);
        }
        '''),
    rust_files("ex03_ownership", '''\
        // &str = a borrowed view of a string. shout() looks at the string
        // but does not own it, so the caller keeps it.
        fn shout(s: &str) {
            println!("{}!", s);
        }

        fn main() {
            let title = String::from("admindash4");
            shout(&title); // lend it: & means "a reference to"
            shout(&title); // lending twice is fine — many readers allowed
            println!("still have it: {}", title);
            // One MUTABLE borrow at a time: &mut lets a function change it.
            let mut name = String::from("admin");
            name.push_str("dash4");
            println!("{}", name);
        }
        '''),
    q_readme(A, 3, "Ownership and borrowing",
        """Meet the one Rust idea that confuses everyone at first:
ownership. A value has one owner; passing it to a function moves it.""",
        ["Call `shout(title)` twice and make it compile — by changing `shout` to borrow (`&str`) instead of owning (`String`)."],
        "cargo run"),
    s_readme(A, 3, "Ownership and borrowing",
        "A `String` has one owner. `shout(title)` *moves* the string into\n"
        "the function, so `title` is gone afterwards — that is why the\n"
        "second call failed. `&str` borrows: the function gets a read-only\n"
        "view, the owner keeps the value. Rule of thumb: take `&str` / `&T`\n"
        "when you only need to look, `String` / `T` when you need to keep\n"
        "or change ownership. admindash4 handlers do exactly this: they\n"
        "`clone()` the data file (take ownership of a copy), mutate the\n"
        "clone, and write it back — the store keeps the original until the\n"
        "write succeeds.",
        "cargo run"))

# A04 structs & enums
add(4, A, "Structs and enums",
    rust_files("ex04_structs", '''\
        // TODO: define a struct `App` with fields:
        //   id: String, name: String, route: String, enabled: bool
        // TODO: define an enum `Role` with variants User, Editor, Admin
        // TODO: in main, build one App and one Role, and print them
        // (derive Debug on both so {:?} works).

        fn main() {
            println!("build an App and a Role here");
        }
        '''),
    rust_files("ex04_structs", '''\
        // A struct groups named fields. derive(Debug) lets {:?} print it.
        #[derive(Debug)]
        struct App {
            id: String,
            name: String,
            route: String,
            enabled: bool,
        }

        // An enum is one value that is exactly one of these variants.
        #[derive(Debug, PartialEq)]
        enum Role {
            User,
            Editor,
            Admin,
        }

        impl App {
            // An associated function (a "constructor" by convention).
            fn new(id: &str, name: &str, route: &str) -> App {
                App { id: id.to_string(), name: name.to_string(),
                      route: route.to_string(), enabled: true }
            }
            // A method: &self means "borrow this App".
            fn url(&self) -> String {
                format!("http://localhost:9999{}", self.route)
            }
        }

        fn main() {
            let app = App::new("board", "Message Board", "/board");
            let role = Role::Admin;
            println!("{:?}", app);
            println!("{:?} -> {}", role, app.url());
            // match: handle every variant, or the compiler complains.
            let label = match role {
                Role::Admin => "can do everything",
                Role::Editor => "can edit",
                Role::User => "can read",
            };
            println!("admin {}", label);
        }
        '''),
    q_readme(A, 4, "Structs and enums",
        """Model data the way admindash4 does: structs for records
(`App`, `SiteConfig`), enums for choices (`Role`, `SearchScope`).""",
        ["Define `App` (id, name, route, enabled) and `Role` (User, Editor, Admin).",
         "Build one of each in `main` and print them with `{:?}`."],
        "cargo run"),
    s_readme(A, 4, "Structs and enums",
        "`struct` = a record with named, typed fields. `enum` = a value\n"
        "that is exactly one variant — the compiler forces `match` to\n"
        "handle every variant, so adding a new role can never silently\n"
        "fall through. `impl` adds methods; `&self` borrows the value\n"
        "the method is called on. This is the exact shape of admindash4's\n"
        "model: `AppEntry { id, name, route, visibility, order }` in\n"
        "`backend/src/model.rs`, `Role { User, Editor, Admin }` in\n"
        "`backend/src/auth.rs`.",
        "cargo run"))

# A05 Result & Option
add(5, A, "Result and Option",
    rust_files("ex05_result", '''\
        // TODO: write a function `port_from_env(s: &str) -> Result<u16, String>`
        // that parses s as a number. If parsing fails, return
        // Err("not a port: ...".to_string()).
        // TODO: in main, call it with "9999" and with "banana", and print
        // each outcome with match. Also show Option: find the first
        // even number in a list with .iter().find() and print it.

        fn main() {
            println!("parse some ports");
        }
        '''),
    rust_files("ex05_result", '''\
        // Result<T, E>: either Ok(value) or Err(error). No exceptions,
        // no null — the caller MUST deal with both arms.
        fn port_from_env(s: &str) -> Result<u16, String> {
            s.parse::<u16>().map_err(|_| format!("not a port: {}", s))
        }

        fn main() -> Result<(), String> {
            for input in ["9999", "banana"] {
                match port_from_env(input) {
                    Ok(port) => println!("{} -> port {}", input, port),
                    Err(e) => println!("{} -> error: {}", input, e),
                }
            }
            // The ? operator: return the Err early if this fails.
            // (This only works because main returns Result here.)
            let _p = port_from_env("8080")?;
            // Option<T>: either Some(value) or None. No null pointer.
            let nums = [1, 3, 4, 7];
            match nums.iter().find(|n| *n % 2 == 0) {
                Some(n) => println!("first even: {}", n),
                None => println!("no even number"),
            }
            // unwrap_or: a default when it is None.
            let missing: Option<u16> = None;
            println!("port or default: {}", missing.unwrap_or(8080));
            Ok(())
        }
        '''),
    q_readme(A, 5, "Result and Option",
        """Rust has no exceptions and no null. Fallible things return
`Result`, maybe-there things return `Option`.""",
        ["Write `port_from_env` returning `Result<u16, String>`.",
         "Handle both outcomes with `match`; find the first even number with `Option`."],
        "cargo run"),
    s_readme(A, 5, "Result and Option",
        "`Result<T, E>` is `Ok(T)` or `Err(E)`; `Option<T>` is `Some(T)`\n"
        "or `None`. `match` forces you to handle both arms — that is the\n"
        "whole trick: errors become values you cannot forget. `?` is\n"
        "shorthand for 'return the Err to my caller if this failed'.\n"
        "`map_err` converts one error type into another. admindash4\n"
        "handlers return `Result<Markup, AppError>` for exactly this\n"
        "reason: a failed handler becomes a proper error page, never a\n"
        "crash. Note: `?` in `main` needs `fn main() -> Result<(), ...>`\n"
        "in real code — the solution uses it inside `main` returning\n"
        "`Result<(), String>`; check the file.",
        "cargo run"))

# A06 iterators & closures
add(6, A, "Iterators and closures",
    rust_files("ex06_iter", '''\
        fn main() {
            let apps = vec!["copypasta", "remoteshell", "board", "widgets", "kanban", "links", "buttonboard"];
            // TODO: using iterators only (no for loop):
            //  1. print how many app names contain the letter 'o'
            //  2. print the names in UPPERCASE, one per line
            //  3. build a Vec<String> of the names longer than 6 chars, and print it
            println!("{:?}", apps);
        }
        '''),
    rust_files("ex06_iter", '''\
        fn main() {
            let apps = vec!["copypasta", "remoteshell", "board", "widgets",
                            "kanban", "links", "buttonboard"];
            // .iter() borrows each item; .filter keeps matches;
            // .count() consumes the iterator.
            let with_o = apps.iter().filter(|name| name.contains('o')).count();
            println!("names with 'o': {}", with_o);
            // .map transforms each item; |name| is a closure (an inline
            // function). .for_each runs a side effect per item.
            apps.iter().map(|name| name.to_uppercase())
                .for_each(|upper| println!("{}", upper));
            // .filter + .map + .collect gathers results into a Vec.
            let long: Vec<String> = apps.iter()
                .filter(|name| name.len() > 6)
                .map(|name| name.to_string())
                .collect();
            println!("long names: {:?}", long);
        }
        '''),
    q_readme(A, 6, "Iterators and closures",
        """Filter, map and collect — the pipeline style admindash4 uses
to build nav lists, search indexes and tree views.""",
        ["Count the app names containing 'o' (iterators only, no `for`).",
         "Print every name uppercased; collect the names longer than 6 chars into a `Vec`."],
        "cargo run"),
    s_readme(A, 6, "Iterators and closures",
        "An iterator is a lazy pipeline: `.iter()` borrows items,\n"
        "`.filter()` keeps some, `.map()` transforms, `.collect()`\n"
        "gathers the results. Nothing runs until a *consuming* method\n"
        "like `.count()`, `.collect()` or `.for_each()` pulls values\n"
        "through. `|name| ...` is a closure — an anonymous function\n"
        "that borrows its surroundings. This is the workhorse of the\n"
        "codebase: `apps.iter().filter(|a| visible).map(...)` is how\n"
        "nav lists, search results and tree renderings are built.",
        "cargo run"))

# A07 modules & tests
add(7, A, "Modules and tests",
    rust_files("ex07_modules", '''\
        // TODO: move the `double` function into a module called `math`
        // (mod math { ... }) and call it as math::double(21).
        // TODO: add a #[cfg(test)] mod tests with a #[test] that checks
        // double(21) == 42. Run it with: cargo test

        fn double(n: i32) -> i32 {
            n * 2
        }

        fn main() {
            println!("{}", double(21));
        }
        '''),
    rust_files("ex07_modules", '''\
        // A module groups code and controls visibility: `pub` means
        // "usable from outside this module".
        mod math {
            pub fn double(n: i32) -> i32 {
                n * 2
            }
        }

        fn main() {
            println!("{}", math::double(21));
        }

        // Tests live in the same file, compiled only for `cargo test`.
        #[cfg(test)]
        mod tests {
            use super::*; // bring math::double into scope

            #[test]
            fn doubles() {
                assert_eq!(math::double(21), 42);
                assert_eq!(math::double(0), 0);
            }
        }
        '''),
    q_readme(A, 7, "Modules and tests",
        """Split code into modules and prove it works with `cargo test` —
the habit that keeps a growing project safe.""",
        ["Move `double` into `mod math` and call it as `math::double(21)`.",
         "Add a test module asserting `double(21) == 42`."],
        "cargo test"),
    s_readme(A, 7, "Modules and tests",
        "`mod math { ... }` groups code; `pub` makes an item visible\n"
        "outside its module. `#[cfg(test)]` means 'compile this module\n"
        "only when testing', so tests never ship in the binary.\n"
        "`assert_eq!` fails the test with a readable diff when the two\n"
        "sides differ. `cargo test` runs every `#[test]` in the crate.\n"
        "admindash4's `backend/src/schema.rs` and `store.rs` are full of\n"
        "these in-file test modules — a migration step is never shipped\n"
        "without a test that migrates a small old file and checks the\n"
        "result.",
        "cargo test"))

# A08 CLI mini project
add(8, A, "Mini project: a word counter CLI",
    rust_files("ex08_cli", '''\
        use std::env;
        use std::fs;

        fn main() {
            // TODO: read the file path from the first command-line arg.
            // If there is no arg, print usage and exit.
            // TODO: read the file, count words (split on whitespace)
            // and lines, and print both counts.
            // HINT: env::args().collect::<Vec<String>>()
            // HINT: fs::read_to_string(path) returns Result<String, _>
            let args: Vec<String> = env::args().collect();
            println!("args: {:?}", args);
            let _ = fs::read_to_string("README.md");
        }
        '''),
    rust_files("ex08_cli", '''\
        use std::env;
        use std::fs;
        use std::process;

        fn main() {
            let args: Vec<String> = env::args().collect();
            // args[0] is the program name; the file is args[1].
            let path = args.get(1).unwrap_or_else(|| {
                eprintln!("usage: ex08_cli <file>");
                process::exit(1);
            });
            // ? would need main to return Result; match is clearer here.
            let text = match fs::read_to_string(path) {
                Ok(t) => t,
                Err(e) => {
                    eprintln!("cannot read {}: {}", path, e);
                    process::exit(1);
                }
            };
            let words = text.split_whitespace().count();
            let lines = text.lines().count();
            println!("{}: {} words, {} lines", path, words, lines);
        }
        '''),
    q_readme(A, 8, "Mini project: a word counter CLI",
        """Put exercises 02–07 together: args, file I/O, `Result`,
iterators — a real little tool.""",
        ["Read the file path from `args[1]` (print usage if missing).",
         "Read the file, count words and lines, print both. Try it on your own `Cargo.toml`."],
        "cargo run -- Cargo.toml"),
    s_readme(A, 8, "Mini project: a word counter CLI",
        "`env::args()` yields the command line, `args[0]` being the\n"
        "program itself. `args.get(1)` returns an `Option` — no crash\n"
        "on a missing argument. `fs::read_to_string` returns a\n"
        "`Result`; the `match` turns the error into a message on\n"
        "stderr (`eprintln!`) plus a non-zero exit code.\n"
        "`split_whitespace().count()` and `.lines().count()` are the\n"
        "iterator pipelines from exercise 06 doing real work. This is\n"
        "the shape of every small Rust CLI — including the\n"
        "`admindash4 check` subcommand in `backend/src/main.rs`.",
        "cargo run -- Cargo.toml"))

# A09 first axum server
add(9, A, "Your first Axum server",
    rust_files("ex09_axum_hello", '''\
        use axum::{Router, routing::get};

        async fn hello() -> &'static str {
            // TODO: return a greeting that mentions admindash4.
            "Hello, world!"
        }

        #[tokio::main]
        async fn main() {
            let app = Router::new().route("/", get(hello));
            let listener = tokio::net::TcpListener::bind("127.0.0.1:3001")
                .await.unwrap();
            println!("listening on http://127.0.0.1:3001");
            axum::serve(listener, app).await.unwrap();
        }
        ''', deps=AXUM_DEPS),
    rust_files("ex09_axum_hello", '''\
        use axum::{Router, routing::get};

        // A handler: an async fn whose return type Axum can turn into
        // an HTTP response. &'static str becomes a 200 text/plain body.
        async fn hello() -> &'static str {
            "Hello from admindash4's little cousin!"
        }

        // #[tokio::main] starts the Tokio async runtime, then runs main.
        #[tokio::main]
        async fn main() {
            // Router::new() + .route(path, handler) is the whole routing
            // table. get(hello) means "GET requests run hello()".
            let app = Router::new().route("/", get(hello));
            let listener = tokio::net::TcpListener::bind("127.0.0.1:3001")
                .await.unwrap();
            println!("listening on http://127.0.0.1:3001 — try curl http://127.0.0.1:3001/");
            axum::serve(listener, app).await.unwrap();
        }
        ''', deps=AXUM_DEPS),
    q_readme(A, 9, "Your first Axum server",
        """Run a real web server in 20 lines. This is the shape of every
admindash4 page handler.""",
        ["Run the server, then in another terminal run `curl http://127.0.0.1:3001/` and check you see the greeting."],
        "cargo run",
        "In a second terminal: `curl http://127.0.0.1:3001/` prints the greeting."),
    s_readme(A, 9, "Your first Axum server",
        "`#[tokio::main]` boots the async runtime. `Router::new()`\n"
        "builds a routing table; `.route(\"/\", get(hello))` says GET /\n"
        "runs `hello`. A handler returns anything that implements\n"
        "`IntoResponse` — `&'static str` is the simplest: it becomes a\n"
        "200 response with a text body. `axum::serve` binds the listener\n"
        "and serves forever. admindash4's `backend/src/main.rs` is this\n"
        "same shape, with ~100 routes instead of one.",
        "cargo run"))

# A10 routing
add(10, A, "Routing: many pages, one server",
    rust_files("ex10_routing", '''\
        use axum::{Router, routing::get};

        // TODO: add handlers + routes for:
        //   GET /board     -> "Message Board"
        //   GET /widgets   -> "Widgets"
        //   GET /links     -> "Links"
        // Keep the existing / route too.

        async fn home() -> &'static str { "home" }

        #[tokio::main]
        async fn main() {
            let app = Router::new().route("/", get(home));
            let listener = tokio::net::TcpListener::bind("127.0.0.1:3002")
                .await.unwrap();
            println!("listening on http://127.0.0.1:3002");
            axum::serve(listener, app).await.unwrap();
        }
        ''', deps=AXUM_DEPS),
    rust_files("ex10_routing", '''\
        use axum::{Router, routing::get};

        async fn home() -> &'static str { "admindash4 home" }
        async fn board() -> &'static str { "Message Board" }
        async fn widgets() -> &'static str { "Widgets" }
        async fn links() -> &'static str { "Links" }

        #[tokio::main]
        async fn main() {
            // One .route() per page. The router matches the path exactly;
            // an unknown path gets Axum's default 404.
            let app = Router::new()
                .route("/", get(home))
                .route("/board", get(board))
                .route("/widgets", get(widgets))
                .route("/links", get(links));
            let listener = tokio::net::TcpListener::bind("127.0.0.1:3002")
                .await.unwrap();
            println!("listening on http://127.0.0.1:3002");
            axum::serve(listener, app).await.unwrap();
        }
        ''', deps=AXUM_DEPS),
    q_readme(A, 10, "Routing: many pages, one server",
        """One server, four pages — the same shape as admindash4's
`router()` in `backend/src/main.rs`.""",
        ["Add handlers and routes for `/board`, `/widgets`, `/links`.",
         "Curl each path and check the right text comes back; curl `/nope` and check it 404s."],
        "cargo run",
        "`curl http://127.0.0.1:3002/board` → `Message Board`; `curl http://127.0.0.1:3002/nope` → 404."),
    s_readme(A, 10, "Routing: many pages, one server",
        "Routes are just a list: path + method + handler. Axum matches\n"
        "the request path against the list in order and runs the first\n"
        "match; nothing matches and Axum answers 404 itself. admindash4\n"
        "keeps the same pattern at scale: `main.rs` holds the page\n"
        "routes, and each app module (`admin.rs`, `copypasta.rs`, …)\n"
        "exports its own `router()` that `main.rs` merges in — so no\n"
        "single file ever holds all ~100 routes.",
        "cargo run"))

# A11 Path + Query extractors
add(11, A, "Extractors: Path and Query",
    rust_files("ex11_extractors", '''\
        use axum::{Router, extract::{Path, Query}, routing::get};
        use serde::Deserialize;

        // TODO: GET /hello/{name} should greet that name:
        //   curl http://127.0.0.1:3003/hello/Lock  ->  "Hello, Lock!"
        // TODO: GET /search?q=proxmox should answer:
        //   "searching for: proxmox"
        // HINT: #[derive(Deserialize)] struct Search { q: String }

        async fn home() -> &'static str { "use /hello/{name} and /search?q=..." }

        #[tokio::main]
        async fn main() {
            let app = Router::new().route("/", get(home));
            let listener = tokio::net::TcpListener::bind("127.0.0.1:3003")
                .await.unwrap();
            println!("listening on http://127.0.0.1:3003");
            axum::serve(listener, app).await.unwrap();
        }
        ''', deps=AXUM_DEPS),
    rust_files("ex11_extractors", '''\
        use axum::{Router, extract::{Path, Query}, routing::get};
        use serde::Deserialize;

        // Path<String> pulls the {name} segment out of the URL. If the
        // segment is missing the route does not match at all.
        async fn hello(Path(name): Path<String>) -> String {
            format!("Hello, {}!", name)
        }

        // Query<T> parses ?key=value pairs into a struct. A missing or
        // mistyped field is a 400/422 from Axum — the handler never runs.
        #[derive(Deserialize)]
        struct Search {
            q: String,
        }

        async fn search(Query(params): Query<Search>) -> String {
            format!("searching for: {}", params.q)
        }

        async fn home() -> &'static str { "use /hello/{name} and /search?q=..." }

        #[tokio::main]
        async fn main() {
            let app = Router::new()
                .route("/", get(home))
                .route("/hello/{name}", get(hello))
                .route("/search", get(search));
            let listener = tokio::net::TcpListener::bind("127.0.0.1:3003")
                .await.unwrap();
            println!("listening on http://127.0.0.1:3003");
            axum::serve(listener, app).await.unwrap();
        }
        ''', deps=AXUM_DEPS),
    q_readme(A, 11, "Extractors: Path and Query",
        """Read values out of the URL: a path segment (`/hello/Lock`)
and a query string (`/search?q=proxmox`).""",
        ["Add `GET /hello/{name}` greeting the name.",
         "Add `GET /search?q=...` echoing the query."],
        "cargo run",
        "`curl http://127.0.0.1:3003/hello/Lock` → `Hello, Lock!`; `curl \"http://127.0.0.1:3003/search?q=proxmox\"` → `searching for: proxmox`."),
    s_readme(A, 11, "Extractors: Path and Query",
        "An *extractor* is a handler argument that Axum fills in from\n"
        "the request. `Path<T>` takes URL segments (`{name}`), `Query<T>`\n"
        "takes `?key=value` pairs and deserialises them into a struct\n"
        "with serde. If the data does not fit the type, Axum rejects the\n"
        "request before your handler runs — invalid input never reaches\n"
        "your code. That is why admindash4 handlers are short: the\n"
        "signature does the validation. (`format!` builds a `String`;\n"
        "`String` also implements `IntoResponse`.)",
        "cargo run"))

# A12 JSON in/out
add(12, A, "JSON in and out",
    rust_files("ex12_json", '''\
        use axum::{Router, Json, routing::{get, post}};
        use serde::{Deserialize, Serialize};

        // TODO: define a Note struct { title: String, body: String }
        // with Serialize + Deserialize.
        // TODO: GET /notes returns a JSON list with one note in it.
        // TODO: POST /notes accepts a JSON note and echoes it back
        // with status 201. HINT: Json(note): Json<Note>, and
        // (StatusCode::CREATED, Json(note)) as the return type.

        #[tokio::main]
        async fn main() {
            let app = Router::new().route("/", get(|| async { "use /notes" }));
            let listener = tokio::net::TcpListener::bind("127.0.0.1:3004")
                .await.unwrap();
            println!("listening on http://127.0.0.1:3004");
            axum::serve(listener, app).await.unwrap();
        }
        ''', deps=AXUM_DEPS),
    rust_files("ex12_json", '''\
        use axum::{Router, Json, http::StatusCode, routing::get};
        use serde::{Deserialize, Serialize};

        // Serialize = struct -> JSON. Deserialize = JSON -> struct.
        // serde_derive writes both implementations for you.
        #[derive(Serialize, Deserialize, Clone)]
        struct Note {
            title: String,
            body: String,
        }

        async fn list_notes() -> Json<Vec<Note>> {
            Json(vec![Note {
                title: "Welcome!".to_string(),
                body: "This is the message board.".to_string(),
            }])
        }

        // Json<Note> as an argument parses the request body; a bad body
        // is rejected before the handler runs.
        async fn create_note(Json(note): Json<Note>) -> (StatusCode, Json<Note>) {
            (StatusCode::CREATED, Json(note))
        }

        #[tokio::main]
        async fn main() {
            let app = Router::new()
                .route("/", get(|| async { "use /notes" }))
                .route("/notes", get(list_notes).post(create_note));
            let listener = tokio::net::TcpListener::bind("127.0.0.1:3004")
                .await.unwrap();
            println!("listening on http://127.0.0.1:3004");
            axum::serve(listener, app).await.unwrap();
        }
        ''', deps=AXUM_DEPS),
    q_readme(A, 12, "JSON in and out",
        """The API shape: structs become JSON, JSON becomes structs.
This is how CopyPasta, RemoteShell and Kanban talk to the browser.""",
        ["Define `Note { title, body }` with Serialize + Deserialize.",
         "GET `/notes` returns one note as JSON; POST `/notes` echoes a note back with status 201."],
        "cargo run",
        "`curl http://127.0.0.1:3004/notes` → JSON list; `curl -X POST -H 'Content-Type: application/json' -d '{\"title\":\"hi\",\"body\":\"there\"}' http://127.0.0.1:3004/notes` → 201 + the same JSON."),
    s_readme(A, 12, "JSON in and out",
        "`#[derive(Serialize, Deserialize)]` generates the JSON\n"
        "conversion code for a struct — field names become JSON keys.\n"
        "`Json<T>` as a return type serialises the value (with\n"
        "`Content-Type: application/json`); as an argument it parses\n"
        "the request body, rejecting malformed JSON automatically.\n"
        "A tuple `(StatusCode, Json<T>)` sets the status code.\n"
        "admindash4's API handlers (`/api/copypasta/*`,\n"
        "`/api/remoteshell/*`, `/api/search-index`) are all this\n"
        "pattern: small structs in, small structs out.",
        "cargo run"))

# A13 shared state
add(13, A, "Shared state: a counter",
    rust_files("ex13_state", '''\
        use axum::{Router, extract::State, routing::get};
        use std::sync::{Arc, Mutex};

        // TODO: keep a visit counter in shared state.
        // GET / visits the counter (starting at 0), adds 1, and returns
        // "visits: N". The count must survive across requests — so the
        // state has to live OUTSIDE the handler, shared with Arc<Mutex<>>.
        // HINT: State(counter): State<Arc<Mutex<u64>>>; lock it, add 1.

        #[tokio::main]
        async fn main() {
            let app = Router::new().route("/", get(|| async { "todo" }));
            let listener = tokio::net::TcpListener::bind("127.0.0.1:3005")
                .await.unwrap();
            println!("listening on http://127.0.0.1:3005");
            axum::serve(listener, app).await.unwrap();
        }
        ''', deps=AXUM_DEPS),
    rust_files("ex13_state", '''\
        use axum::{Router, extract::State, routing::get};
        use std::sync::{Arc, Mutex};

        // Arc = shared ownership across threads (atomic reference count).
        // Mutex = only one thread touches the value at a time.
        // Together: many handlers, one counter, no data race.
        async fn visit(State(counter): State<Arc<Mutex<u64>>>) -> String {
            let mut n = counter.lock().unwrap();
            *n += 1;
            format!("visits: {}", *n)
        }

        #[tokio::main]
        async fn main() {
            let counter = Arc::new(Mutex::new(0u64));
            // .with_state hands the SAME Arc to every handler call.
            let app = Router::new()
                .route("/", get(visit))
                .with_state(counter);
            let listener = tokio::net::TcpListener::bind("127.0.0.1:3005")
                .await.unwrap();
            println!("listening on http://127.0.0.1:3005 — curl it twice, watch the number grow");
            axum::serve(listener, app).await.unwrap();
        }
        ''', deps=AXUM_DEPS),
    q_readme(A, 13, "Shared state: a counter",
        """Handlers are stateless — so where does the count live?
In shared state, handed to every handler by the router.""",
        ["Keep a counter in `Arc<Mutex<u64>>` shared state; `GET /` adds 1 and returns `visits: N`.",
         "Curl it three times and check the number grows 1, 2, 3."],
        "cargo run",
        "Three curls to `http://127.0.0.1:3005/` print `visits: 1`, `visits: 2`, `visits: 3`."),
    s_readme(A, 13, "Shared state: a counter",
        "`Arc<Mutex<T>>` is the standard answer to 'shared mutable\n"
        "state across async handlers': `Arc` lets many owners share\n"
        "one value, `Mutex` lets only one of them touch it at a time\n"
        "(`.lock()` blocks until it is free). `.with_state(...)`\n"
        "attaches the value to the router; `State<T>` in a handler\n"
        "pulls it back out. admindash4's real `AppState` is the same\n"
        "idea at full size: the store, config and broadcast hub,\n"
        "shared by every handler. (Its write path uses a dedicated\n"
        "`write_lock` mutex so two writes can never interleave.)",
        "cargo run"))

# A14 forms
add(14, A, "Forms: reading what the browser posts",
    rust_files("ex14_forms", '''\
        use axum::{Router, Form, routing::{get, post}};
        use serde::Deserialize;

        // TODO: GET / shows a <form> with one text input named "name"
        // and a submit button, posting to /greet.
        // TODO: POST /greet reads the form and answers "Hello, <name>!".
        // HINT: Form(data): Form<Greet> where
        // #[derive(Deserialize)] struct Greet { name: String }
        // HINT: a handler can return a String of HTML; the browser
        // renders it. Set no content type — the browser sniffs it.

        #[tokio::main]
        async fn main() {
            let app = Router::new().route("/", get(|| async { "todo" }));
            let listener = tokio::net::TcpListener::bind("127.0.0.1:3006")
                .await.unwrap();
            println!("listening on http://127.0.0.1:3006");
            axum::serve(listener, app).await.unwrap();
        }
        ''', deps=AXUM_DEPS),
    rust_files("ex14_forms", '''\
        use axum::{Router, Form, response::Html, routing::{get, post}};
        use serde::Deserialize;

        // The form page: plain HTML in a string. Html(...) sets the
        // content type to text/html so the browser renders it.
        async fn form_page() -> Html<&'static str> {
            Html(r#"<h1>Say hello</h1>
        <form method="post" action="/greet">
          <input name="name" placeholder="your name">
          <button>Submit</button>
        </form>"#)
        }

        #[derive(Deserialize)]
        struct Greet {
            name: String,
        }

        // Form<T> parses application/x-www-form-urlencoded bodies —
        // exactly what a plain <form> sends. A missing field is a 400.
        async fn greet(Form(data): Form<Greet>) -> String {
            format!("Hello, {}!", data.name)
        }

        #[tokio::main]
        async fn main() {
            let app = Router::new()
                .route("/", get(form_page))
                .route("/greet", post(greet));
            let listener = tokio::net::TcpListener::bind("127.0.0.1:3006")
                .await.unwrap();
            println!("listening on http://127.0.0.1:3006 — open it in a browser");
            axum::serve(listener, app).await.unwrap();
        }
        ''', deps=AXUM_DEPS),
    q_readme(A, 14, "Forms: reading what the browser posts",
        """The oldest web interaction: a form posts, the server answers.
This is how Manage saves settings.""",
        ["`GET /` shows a form (one input named `name`) posting to `/greet`.",
         "`POST /greet` answers `Hello, <name>!`. Test in a browser AND with curl."],
        "cargo run",
        "Open `http://127.0.0.1:3006/`, type a name, submit — the page says `Hello, <name>!`. Or: `curl -d 'name=Lock' http://127.0.0.1:3006/greet`."),
    s_readme(A, 14, "Forms: reading what the browser posts",
        "A `<form method=\"post\">` sends its fields as\n"
        "`application/x-www-form-urlencoded` (`name=Lock`). Axum's\n"
        "`Form<T>` extractor parses that body into a struct — same\n"
        "idea as `Json<T>`, different content type. `Html(...)`\n"
        "marks a string as HTML so the browser renders it instead of\n"
        "showing the tags. (admindash4's Manage forms post exactly\n"
        "this way — and the v0.0.9 bug was a form whose POST went to\n"
        "the wrong URL because a `<select name=\"action\">` shadowed\n"
        "`form.action`. Forms deserve the same care as any API.)",
        "cargo run"))

# A15 errors
add(15, A, "Errors: saying no nicely",
    rust_files("ex15_errors", '''\
        use axum::{Router, extract::Path, http::StatusCode, response::IntoResponse, routing::get};

        // TODO: GET /notes/{id} looks up a note by id in a tiny list.
        // If it exists, return it (200). If not, return 404 with the
        // body "no note with that id". HINT: return a
        // Result<String, (StatusCode, String)> — Axum turns Err into
        // the error response. (StatusCode, String) implements IntoResponse.

        #[tokio::main]
        async fn main() {
            let app = Router::new().route("/", get(|| async { "use /notes/{id}" }));
            let listener = tokio::net::TcpListener::bind("127.0.0.1:3007")
                .await.unwrap();
            println!("listening on http://127.0.0.1:3007");
            axum::serve(listener, app).await.unwrap();
        }
        ''', deps=AXUM_DEPS),
    rust_files("ex15_errors", '''\
        use axum::{Router, extract::Path, http::StatusCode, routing::get};

        // A handler may return Result<Ok, Err> where BOTH sides are
        // responses. Err becomes the error response — no panics, no 500
        // by accident.
        async fn get_note(Path(id): Path<String>)
            -> Result<String, (StatusCode, String)>
        {
            let notes = ["welcome", "todo", "shopping"];
            if notes.contains(&id.as_str()) {
                Ok(format!("note: {}", id))
            } else {
                Err((StatusCode::NOT_FOUND,
                     format!("no note with id '{}'", id)))
            }
        }

        #[tokio::main]
        async fn main() {
            let app = Router::new()
                .route("/", get(|| async { "use /notes/{id}" }))
                .route("/notes/{id}", get(get_note));
            let listener = tokio::net::TcpListener::bind("127.0.0.1:3007")
                .await.unwrap();
            println!("listening on http://127.0.0.1:3007");
            axum::serve(listener, app).await.unwrap();
        }
        ''', deps=AXUM_DEPS),
    q_readme(A, 15, "Errors: saying no nicely",
        """Not-found is not a crash. Return a proper 404 with a message
a human can act on.""",
        ["`GET /notes/{id}` returns the note for a known id, and 404 + `no note with id ...` for an unknown one."],
        "cargo run",
        "`curl http://127.0.0.1:3007/notes/welcome` → 200; `curl -i http://127.0.0.1:3007/notes/nope` → 404 with the message."),
    s_readme(A, 15, "Errors: saying no nicely",
        "Handlers return `Result<Success, Error>` and Axum renders\n"
        "whichever side comes back — `(StatusCode, String)` is a valid\n"
        "error response. This is the same shape as admindash4's\n"
        "`Result<Markup, AppError>`: `AppError` (in `error.rs`) maps\n"
        "each failure to a status code and a page that names the problem\n"
        "and points at Manage, instead of a bare 500. Rule: a handler\n"
        "should never panic on bad input — bad input is an `Err`.",
        "cargo run"))

# A16 mini JSON API
add(16, A, "Mini project: a notes JSON API",
    rust_files("ex16_notes_api", '''\
        use axum::{Router, Json, extract::{Path, State}, http::StatusCode, routing::{get, post}};
        use serde::{Deserialize, Serialize};
        use std::sync::{Arc, Mutex};

        // TODO: finish this tiny notes API (state: Arc<Mutex<Vec<Note>>>):
        //   GET  /notes       -> all notes as JSON
        //   POST /notes       -> add a note (JSON body), return 201 + the note
        //   GET  /notes/{id}   -> one note, or 404
        //   POST /notes/{id}/delete -> remove it, return 200 "deleted" or 404
        // Notes need an id: use the Vec index as the id (0, 1, 2...).
        // HINT: reuse the patterns from exercises 12, 13 and 15.

        #[derive(Serialize, Deserialize, Clone)]
        struct Note { title: String, body: String }

        type Notes = Arc<Mutex<Vec<Note>>>;

        #[tokio::main]
        async fn main() {
            let notes: Notes = Arc::new(Mutex::new(vec![]));
            let app = Router::new()
                .route("/", get(|| async { "notes API — see README" }))
                .with_state(notes);
            let listener = tokio::net::TcpListener::bind("127.0.0.1:3008")
                .await.unwrap();
            println!("listening on http://127.0.0.1:3008");
            axum::serve(listener, app).await.unwrap();
        }
        ''', deps=AXUM_DEPS),
    rust_files("ex16_notes_api", '''\
        use axum::{Router, Json, extract::{Path, State}, http::StatusCode, routing::{get, post}};
        use serde::{Deserialize, Serialize};
        use std::sync::{Arc, Mutex};

        #[derive(Serialize, Deserialize, Clone)]
        struct Note { title: String, body: String }

        type Notes = Arc<Mutex<Vec<Note>>>;

        async fn list(State(notes): State<Notes>) -> Json<Vec<Note>> {
            Json(notes.lock().unwrap().clone())
        }

        async fn create(State(notes): State<Notes>, Json(note): Json<Note>)
            -> (StatusCode, Json<Note>)
        {
            notes.lock().unwrap().push(note.clone());
            (StatusCode::CREATED, Json(note))
        }

        async fn get_one(State(notes): State<Notes>, Path(id): Path<usize>)
            -> Result<Json<Note>, (StatusCode, String)>
        {
            notes.lock().unwrap().get(id).cloned()
                .map(Json)
                .ok_or((StatusCode::NOT_FOUND, format!("no note {}", id)))
        }

        async fn delete(State(notes): State<Notes>, Path(id): Path<usize>)
            -> Result<String, (StatusCode, String)>
        {
            let mut guard = notes.lock().unwrap();
            if id < guard.len() {
                guard.remove(id);
                Ok("deleted".to_string())
            } else {
                Err((StatusCode::NOT_FOUND, format!("no note {}", id)))
            }
        }

        #[tokio::main]
        async fn main() {
            let notes: Notes = Arc::new(Mutex::new(vec![
                Note { title: "Welcome!".to_string(),
                       body: "This is the message board.".to_string() },
            ]));
            let app = Router::new()
                .route("/", get(|| async { "notes API — see README" }))
                .route("/notes", get(list).post(create))
                .route("/notes/{id}", get(get_one))
                .route("/notes/{id}/delete", post(delete))
                .with_state(notes);
            let listener = tokio::net::TcpListener::bind("127.0.0.1:3008")
                .await.unwrap();
            println!("listening on http://127.0.0.1:3008");
            axum::serve(listener, app).await.unwrap();
        }
        ''', deps=AXUM_DEPS),
    q_readme(A, 16, "Mini project: a notes JSON API",
        """Everything from exercises 09–15 in one small API: routing,
JSON, shared state, errors. This is a CopyPasta in miniature.""",
        ["Implement list / create / get-one / delete for notes (id = the Vec index).",
         "Test every route with curl, including a 404 for a missing id."],
        "cargo run",
        "`curl http://127.0.0.1:3008/notes` lists; POST a note and GET it back by id; delete it and check it 404s afterwards."),
    s_readme(A, 16, "Mini project: a notes JSON API",
        "The four handlers are the four patterns from this section:\n"
        "`State<Arc<Mutex<Vec<Note>>>>` for shared data, `Json<T>`\n"
        "for bodies, `Path<usize>` for ids, `Result<_, (StatusCode,\n"
        "String)>` for not-found. Two details worth noticing: the\n"
        "lock is held only while the Vec is touched (clone out, drop\n"
        "the guard — never hold a Mutex across an `.await`), and the\n"
        "id is the Vec index, so deleting shifts later ids — a real\n"
        "app would use a stable id (admindash4 uses string ids like\n"
        "`welcome1`). The next section swaps JSON for HTML: same\n"
        "handlers, Maud templates instead of `Json`.",
        "cargo run"))

# A17 first Maud template
add(17, A, "Your first Maud template",
    rust_files("ex17_maud", '''\
        use axum::{Router, response::Html, routing::get};
        use maud::{Markup, html};

        // TODO: make home() return a real page with Maud:
        //   <h1>admindash4</h1> and a <p> with a welcome message.
        // HINT: html! { h1 { "admindash4" } p { "welcome" } }

        async fn home() -> Markup {
            html! { "todo" }
        }

        #[tokio::main]
        async fn main() {
            let app = Router::new().route("/", get(home));
            let listener = tokio::net::TcpListener::bind("127.0.0.1:3009")
                .await.unwrap();
            println!("listening on http://127.0.0.1:3009");
            axum::serve(listener, app).await.unwrap();
        }
        ''', deps=MAUD_DEPS),
    rust_files("ex17_maud", '''\
        use axum::{Router, routing::get};
        use maud::{Markup, html};

        // Maud: HTML as Rust code. html! { ... } builds a Markup value.
        // Text in quotes is ESCAPED automatically — user input can never
        // break out of the page with a <script> tag.
        async fn home() -> Markup {
            let title = "admindash4";
            html! {
                h1 { (title) }
                p { "Welcome to the dashboard. This page is Rust code, not a template file." }
                ul {
                    li { "Board" }
                    li { "Widgets" }
                    li { "Links" }
                }
            }
        }

        #[tokio::main]
        async fn main() {
            // Markup implements IntoResponse (maud's "axum" feature),
            // so a handler can return it directly.
            let app = Router::new().route("/", get(home));
            let listener = tokio::net::TcpListener::bind("127.0.0.1:3009")
                .await.unwrap();
            println!("listening on http://127.0.0.1:3009 — curl it and view the HTML");
            axum::serve(listener, app).await.unwrap();
        }
        ''', deps=MAUD_DEPS),
    q_readme(A, 17, "Your first Maud template",
        """Return HTML from a handler — not a string of tags, but a Maud
template that the compiler checks.""",
        ["Make `home()` return a page with an `<h1>admindash4</h1>` and a welcome `<p>`.",
         "Curl it and check the HTML comes back."],
        "cargo run",
        "`curl http://127.0.0.1:3009/` returns HTML with `<h1>admindash4</h1>`."),
    s_readme(A, 17, "Your first Maud template",
        """`html! { ... }` is Maud's macro: tags become function-like
blocks, `(value)` inserts a Rust value (escaped), and plain text in
quotes is literal. The result is a `Markup` value, which Axum sends
as `text/html` (that needs Maud's `axum` feature — see Cargo.toml).
Two things to love: the compiler checks your tag structure, and
every inserted value is HTML-escaped by default, so a post titled
`<script>alert(1)</script>` renders as harmless text. That is the
same escaping admindash4 relies on for board posts and tree titles.""",
        "cargo run"))

# A18 Maud layout
add(18, A, "Maud layout: one shell, many pages",
    rust_files("ex18_layout", '''\
        use axum::{Router, routing::get};
        use maud::{DOCTYPE, Markup, html};

        // TODO: write a shell(title, content) function that returns a
        // full HTML page: DOCTYPE, <html>, <head><title>, <body> with a
        // <nav> (links to /, /board, /widgets) and the content inside <main>.
        // TODO: make home() and board() both use shell().

        async fn home() -> Markup {
            html! { "todo" }
        }

        #[tokio::main]
        async fn main() {
            let app = Router::new().route("/", get(home));
            let listener = tokio::net::TcpListener::bind("127.0.0.1:3010")
                .await.unwrap();
            println!("listening on http://127.0.0.1:3010");
            axum::serve(listener, app).await.unwrap();
        }
        ''', deps=MAUD_DEPS),
    rust_files("ex18_layout", '''\
        use axum::{Router, routing::get};
        use maud::{DOCTYPE, Markup, html};

        // The shell: every page shares this. `content` is itself Markup,
        // so pages compose instead of duplicating the wrapper.
        fn shell(title: &str, content: Markup) -> Markup {
            html! {
                (DOCTYPE)
                html {
                    head { title { (title) } }
                    body {
                        nav {
                            a href="/" { "Home" } " | "
                            a href="/board" { "Board" } " | "
                            a href="/widgets" { "Widgets" }
                        }
                        main { (content) }
                        footer { "admindash4 exercise — the shell never changes" }
                    }
                }
            }
        }

        async fn home() -> Markup {
            shell("Home", html! { h1 { "Home" } p { "The board and widgets live here." } })
        }

        async fn board() -> Markup {
            shell("Board", html! { h1 { "Message Board" } p { "Posts go here." } })
        }

        async fn widgets() -> Markup {
            shell("Widgets", html! { h1 { "Widgets" } p { "Widgets go here." } })
        }

        #[tokio::main]
        async fn main() {
            let app = Router::new()
                .route("/", get(home))
                .route("/board", get(board))
                .route("/widgets", get(widgets));
            let listener = tokio::net::TcpListener::bind("127.0.0.1:3010")
                .await.unwrap();
            println!("listening on http://127.0.0.1:3010");
            axum::serve(listener, app).await.unwrap();
        }
        ''', deps=MAUD_DEPS),
    q_readme(A, 18, "Maud layout: one shell, many pages",
        """Every admindash4 page shares one shell (`layout::shell`). Build
the same idea in miniature: a nav + footer that never changes.""",
        ["Write `shell(title, content)` returning a full page with nav and `<main>`.",
         "Make `/`, `/board` and `/widgets` all use it."],
        "cargo run",
        "All three pages return HTML containing the same `<nav>` with Home / Board / Widgets links."),
    s_readme(A, 18, "Maud layout: one shell, many pages",
        """The shell takes the page's *content* as a `Markup` argument
and wraps it — pages never repeat the doctype, nav or footer. That
is exactly `layout::shell` in admindash4: it adds the top bar or
sidebar, the theme, the search box and the footer, and the page
function only builds its own content. When the nav changes, one
function changes, not fifty pages. `(content)` inserts already-built
markup *without* escaping it again — Maud knows it is markup, not
user text.""",
        "cargo run"))

# A19 Maud loops & conditionals
add(19, A, "Maud loops and conditionals",
    rust_files("ex19_lists", '''\
        use axum::{Router, routing::get};
        use maud::{Markup, html};

        struct App { name: &'static str, route: &'static str, enabled: bool }

        // TODO: render the apps as a <ul>. Each <li> shows the name and
        // route. Disabled apps (enabled == false) should show "(disabled)".
        // HINT: @for app in apps { ... } and @if app.enabled { ... }

        async fn home() -> Markup {
            let apps = vec![
                App { name: "CopyPasta", route: "/copypasta", enabled: true },
                App { name: "RemoteShell", route: "/remoteshell", enabled: false },
                App { name: "Board", route: "/board", enabled: true },
            ];
            html! { "todo" }
        }

        #[tokio::main]
        async fn main() {
            let app = Router::new().route("/", get(home));
            let listener = tokio::net::TcpListener::bind("127.0.0.1:3011")
                .await.unwrap();
            println!("listening on http://127.0.0.1:3011");
            axum::serve(listener, app).await.unwrap();
        }
        ''', deps=MAUD_DEPS),
    rust_files("ex19_lists", '''\
        use axum::{Router, routing::get};
        use maud::{Markup, html};

        struct App { name: &'static str, route: &'static str, enabled: bool }

        async fn home() -> Markup {
            let apps = vec![
                App { name: "CopyPasta", route: "/copypasta", enabled: true },
                App { name: "RemoteShell", route: "/remoteshell", enabled: false },
                App { name: "Board", route: "/board", enabled: true },
            ];
            html! {
                h1 { "Apps" }
                ul {
                    // @for is Maud's loop: it runs the block once per item.
                    @for app in &apps {
                        li {
                            a href=(app.route) { (app.name) }
                            // @if is Maud's conditional.
                            @if !app.enabled {
                                " (disabled)"
                            }
                        }
                    }
                }
                p { "Total apps: " (apps.len()) }
            }
        }

        #[tokio::main]
        async fn main() {
            let app = Router::new().route("/", get(home));
            let listener = tokio::net::TcpListener::bind("127.0.0.1:3011")
                .await.unwrap();
            println!("listening on http://127.0.0.1:3011");
            axum::serve(listener, app).await.unwrap();
        }
        ''', deps=MAUD_DEPS),
    q_readme(A, 19, "Maud loops and conditionals",
        """Render a list from data: the nav, the board, the tree views —
they are all `@for` loops over a Vec.""",
        ["Render the three apps as a `<ul>`; disabled apps show `(disabled)`.",
         "Add a fourth app of your own and check it appears."],
        "cargo run",
        "`curl http://127.0.0.1:3011/` shows all three apps, with `(disabled)` only on RemoteShell."),
    s_readme(A, 19, "Maud loops and conditionals",
        """`@for item in &items { ... }` repeats markup per item;
`@if condition { ... }` includes markup conditionally. Attributes
take Rust values in parentheses: `href=(app.route)`. The `&apps`
borrows the Vec so the loop can still use it afterwards (for
`apps.len()`). This is the rendering core of admindash4: nav items,
board posts, tree nodes and widget cards are all Vecs rendered by
`@for` loops with `@if` guards for visibility and roles.""",
        "cargo run"))

# A20 Maud escaping / XSS
add(20, A, "Escaping: the post that tried to hack you",
    rust_files("ex20_escaping", '''\
        use axum::{Router, extract::Query, routing::get};
        use maud::{Markup, html};
        use serde::Deserialize;

        #[derive(Deserialize)]
        struct Q { name: String }

        // TODO: render "Hello, <name>!" for ?name=... — and prove that
        // ?name=<script>alert(1)</script> does NOT run a script.
        // It should already be safe with (name). Your job: verify it,
        // then find the ONE way to make it unsafe (PreEscaped) and
        // explain in a comment why you must never do that with user input.

        async fn home(Query(q): Query<Q>) -> Markup {
            html! { "todo" }
        }

        #[tokio::main]
        async fn main() {
            let app = Router::new().route("/", get(home));
            let listener = tokio::net::TcpListener::bind("127.0.0.1:3012")
                .await.unwrap();
            println!("listening on http://127.0.0.1:3012");
            axum::serve(listener, app).await.unwrap();
        }
        ''', deps=MAUD_DEPS),
    rust_files("ex20_escaping", '''\
        use axum::{Router, extract::Query, routing::get};
        use maud::{Markup, html};
        use serde::Deserialize;

        #[derive(Deserialize)]
        struct Q { name: String }

        async fn home(Query(q): Query<Q>) -> Markup {
            html! {
                h1 { "Hello, " (q.name) "!" }
                p { "Try ?name=<script>alert(1)</script> — view the page source: the tags are escaped to &lt;script&gt; and cannot run." }
                // NEVER do this with user input:
                // (maud::PreEscaped(q.name)) — PreEscaped inserts raw HTML
                // with no escaping. It exists for YOUR OWN trusted markup
                // (e.g. a widget's stored HTML), never for a stranger's text.
            }
        }

        #[tokio::main]
        async fn main() {
            let app = Router::new().route("/", get(home));
            let listener = tokio::net::TcpListener::bind("127.0.0.1:3012")
                .await.unwrap();
            println!("listening on http://127.0.0.1:3012 — try ?name=<script>alert(1)</script>");
            axum::serve(listener, app).await.unwrap();
        }
        ''', deps=MAUD_DEPS),
    q_readme(A, 20, "Escaping: the post that tried to hack you",
        """Cross-site scripting, in one exercise: Maud escapes user text
by default. Prove it, and learn the one escape hatch.""",
        ["Render `Hello, <name>!` from `?name=...`.",
         "Request `?name=<script>alert(1)</script>` and view source: the script must be escaped, not executed.",
         "Write a comment explaining when `PreEscaped` is (and is not) OK."],
        "cargo run",
        "`curl 'http://127.0.0.1:3012/?name=<script>alert(1)</script>'` returns `&lt;script&gt;` in the HTML, never a live `<script>` tag."),
    s_readme(A, 20, "Escaping: the post that tried to hack you",
        """`(value)` in Maud HTML-escapes the value: `<` becomes
`&lt;`, so a `<script>` in a post title renders as visible text,
never as code. That default is what keeps the Message Board safe
when anyone can post. `PreEscaped(...)` is the deliberate opt-out:
it inserts raw HTML. It exists for trusted markup the *server*
built (admindash4 uses it for a widget's own stored HTML and for
rendered Markdown) — never for text a user typed. If you ever
reach for `PreEscaped`, ask: 'did a user write this string?' If
yes, stop.""",
        "cargo run"))

# A21 htmx hx-get fragment
HTMX_SNIPPET = '<script src="/static/htmx.min.js"></script>'
add(21, A, "htmx: load a fragment without reloading",
    {"Cargo.toml": rust_cargo_toml("ex21_htmx", HTMX_DEPS),
     "src/main.rs": dedent('''\
        use axum::{Router, routing::get};
        use maud::{DOCTYPE, Markup, html};

        // TODO: the home page has a button:
        //   <button hx-get="/time" hx-target="#clock">What time is it?</button>
        //   <div id="clock">press the button</div>
        // TODO: GET /time returns a fragment: the current time as a <span>.
        // HINT: std::time::SystemTime + format!("{:?}", ...). Keep it simple:
        // return the number of seconds since the Unix epoch.
        // HINT: serve htmx.min.js from ./static with ServeDir, or copy the
        // script tag below. The static/ folder already contains htmx.min.js.

        async fn home() -> Markup {
            html! { "todo" }
        }

        #[tokio::main]
        async fn main() {
            let app = Router::new().route("/", get(home));
            let listener = tokio::net::TcpListener::bind("127.0.0.1:3013")
                .await.unwrap();
            println!("listening on http://127.0.0.1:3013");
            axum::serve(listener, app).await.unwrap();
        }
        '''),
     "static/htmx.min.js": open(HTMX).read()},
    {"Cargo.toml": rust_cargo_toml("ex21_htmx", HTMX_DEPS),
     "src/main.rs": dedent('''\
        use axum::{Router, routing::get};
        use maud::{DOCTYPE, Markup, html};
        use std::time::{SystemTime, UNIX_EPOCH};
        use tower_http::services::ServeDir;

        // htmx: hx-get fetches /time, hx-target says where the answer goes.
        // The server returns a FRAGMENT (just a <span>), not a whole page.
        async fn home() -> Markup {
            html! {
                (DOCTYPE)
                html {
                    head { script src="/static/htmx.min.js" {} }
                    body {
                        h1 { "htmx clock" }
                        button hx-get="/time" hx-target="#clock" { "What time is it?" }
                        div id="clock" { "press the button" }
                    }
                }
            }
        }

        async fn time() -> Markup {
            let secs = SystemTime::now().duration_since(UNIX_EPOCH)
                .map(|d| d.as_secs()).unwrap_or(0);
            html! { span { "Seconds since 1970: " (secs) } }
        }

        #[tokio::main]
        async fn main() {
            let app = Router::new()
                .route("/", get(home))
                .route("/time", get(time))
                .nest_service("/static", ServeDir::new("static"));
            let listener = tokio::net::TcpListener::bind("127.0.0.1:3013")
                .await.unwrap();
            println!("listening on http://127.0.0.1:3013 — open it in a browser and click the button");
            axum::serve(listener, app).await.unwrap();
        }
        '''),
     "static/htmx.min.js": open(HTMX).read()},
    q_readme(A, 21, "htmx: load a fragment without reloading",
        """The htmx idea in one button: the browser fetches a fragment
and swaps it in — no page reload, no JavaScript of your own.""",
        ["Add the button (`hx-get=\"/time\"`, `hx-target=\"#clock\"`) and the `#clock` div.",
         "Add `GET /time` returning the current time as a fragment, and serve `static/` so htmx loads."],
        "cargo run",
        "Open `http://127.0.0.1:3013/` in a browser, click the button — the time appears without a reload. (`curl http://127.0.0.1:3013/time` shows the fragment.)"),
    s_readme(A, 21, "htmx: load a fragment without reloading",
        """`hx-get=\"/time\"` turns a click into a GET request;
`hx-target=\"#clock\"` says 'put the response inside #clock'.
The server returns a *fragment* — a `<span>`, not a page — and
htmx swaps it in. That is the whole htmx pattern, and it is how
most of admindash4 updates: the server stays in charge of the
markup, the browser only swaps it. `ServeDir` serves files from
a folder (here the vendored htmx.min.js). Note the Maud detail:
`script src=\"...\" {}` needs an explicit empty body, or Maud
renders a self-closing `<script/>` that browsers ignore.""",
        "cargo run"))

# A22 htmx hx-post form
add(22, A, "htmx: post a form and swap the list",
    {"Cargo.toml": rust_cargo_toml("ex22_htmx_post", HTMX_DEPS),
     "src/main.rs": dedent('''\
        use axum::{Router, Form, extract::State, routing::{get, post}};
        use maud::{DOCTYPE, Markup, html};
        use serde::Deserialize;
        use std::sync::{Arc, Mutex};
        use tower_http::services::ServeDir;

        type Items = Arc<Mutex<Vec<String>>>;

        // TODO: home shows the list + a form that posts to /add with
        //   hx-post="/add" hx-target="#list" — the server returns the
        //   WHOLE list fragment, so the list updates without a reload.
        // TODO: POST /add reads Form<NewItem { name: String }>, pushes it,
        // and returns the list fragment. Factor the fragment into a
        // fn list_fragment(items: &[String]) -> Markup used by both handlers.

        #[derive(Deserialize)]
        struct NewItem { name: String }

        #[tokio::main]
        async fn main() {
            let items: Items = Arc::new(Mutex::new(vec!["proxmox".to_string()]));
            let app = Router::new()
                .route("/", get(|| async { "todo" }))
                .nest_service("/static", ServeDir::new("static"))
                .with_state(items);
            let listener = tokio::net::TcpListener::bind("127.0.0.1:3014")
                .await.unwrap();
            println!("listening on http://127.0.0.1:3014");
            axum::serve(listener, app).await.unwrap();
        }
        '''),
     "static/htmx.min.js": open(HTMX).read()},
    {"Cargo.toml": rust_cargo_toml("ex22_htmx_post", HTMX_DEPS),
     "src/main.rs": dedent('''\
        use axum::{Router, Form, extract::State, routing::{get, post}};
        use maud::{DOCTYPE, Markup, html};
        use serde::Deserialize;
        use std::sync::{Arc, Mutex};
        use tower_http::services::ServeDir;

        type Items = Arc<Mutex<Vec<String>>>;

        // One function renders the list, used by the page AND by the
        // fragment endpoint — the two can never drift apart.
        fn list_fragment(items: &[String]) -> Markup {
            html! {
                ul {
                    @for item in items {
                        li { (item) }
                    }
                }
            }
        }

        async fn home(State(items): State<Items>) -> Markup {
            let items = items.lock().unwrap();
            html! {
                (DOCTYPE)
                html {
                    head { script src="/static/htmx.min.js" {} }
                    body {
                        h1 { "Shopping list" }
                        div id="list" { (list_fragment(&items)) }
                        form hx-post="/add" hx-target="#list" {
                            input name="name" placeholder="new item";
                            button { "Add" }
                        }
                    }
                }
            }
        }

        #[derive(Deserialize)]
        struct NewItem { name: String }

        async fn add(State(items): State<Items>, Form(data): Form<NewItem>) -> Markup {
            let mut guard = items.lock().unwrap();
            guard.push(data.name);
            list_fragment(&guard)
        }

        #[tokio::main]
        async fn main() {
            let items: Items = Arc::new(Mutex::new(vec!["proxmox".to_string()]));
            let app = Router::new()
                .route("/", get(home))
                .route("/add", post(add))
                .nest_service("/static", ServeDir::new("static"))
                .with_state(items);
            let listener = tokio::net::TcpListener::bind("127.0.0.1:3014")
                .await.unwrap();
            println!("listening on http://127.0.0.1:3014 — open it and add an item");
            axum::serve(listener, app).await.unwrap();
        }
        '''),
     "static/htmx.min.js": open(HTMX).read()},
    q_readme(A, 22, "htmx: post a form and swap the list",
        """A form that adds to a list without reloading the page — the
pattern behind board posts, tree edits and Kanban cards.""",
        ["Render the list + a form posting to `/add` with `hx-target=\"#list\"`.",
         "Implement `POST /add` returning the re-rendered list fragment; share the rendering function between both handlers."],
        "cargo run",
        "Open `http://127.0.0.1:3014/`, add an item — it appears without a reload. Or: `curl -d 'name=test' http://127.0.0.1:3014/add` returns the `<ul>`."),
    s_readme(A, 22, "htmx: post a form and swap the list",
        """`hx-post` sends the form as a normal POST; `hx-target`
says where the response goes. The handler returns the *list
fragment*, not a redirect — htmx swaps it into `#list` and the
page never reloads. The key discipline: one `list_fragment`
function renders the list for the full page AND for the fragment
endpoint, so the two can never disagree. admindash4 does exactly
this for board fragments, Kanban columns and tree rows. (The
form still works with JavaScript off: without htmx it would be a
plain POST returning the fragment as a page — ugly but not broken.)""",
        "cargo run"))

# A23 htmx search filter
add(23, A, "htmx: live search filter",
    {"Cargo.toml": rust_cargo_toml("ex23_htmx_search", HTMX_DEPS),
     "src/main.rs": dedent('''\
        use axum::{Router, extract::Query, routing::get};
        use maud::{DOCTYPE, Markup, html};
        use serde::Deserialize;
        use tower_http::services::ServeDir;

        const APPS: &[&str] = &["copypasta", "remoteshell", "board", "widgets", "kanban", "links", "buttonboard"];

        // TODO: home has a search input:
        //   <input name="q" hx-get="/search" hx-target="#results" hx-trigger="keyup changed delay:200ms">
        // TODO: GET /search?q=... returns the matching app names as a <ul>
        // fragment (case-insensitive substring match; empty q shows all).

        #[derive(Deserialize)]
        struct Q { #[serde(default)] q: String }

        #[tokio::main]
        async fn main() {
            let app = Router::new()
                .route("/", get(|| async { "todo" }))
                .nest_service("/static", ServeDir::new("static"));
            let listener = tokio::net::TcpListener::bind("127.0.0.1:3015")
                .await.unwrap();
            println!("listening on http://127.0.0.1:3015");
            axum::serve(listener, app).await.unwrap();
        }
        '''),
     "static/htmx.min.js": open(HTMX).read()},
    {"Cargo.toml": rust_cargo_toml("ex23_htmx_search", HTMX_DEPS),
     "src/main.rs": dedent('''\
        use axum::{Router, extract::Query, routing::get};
        use maud::{DOCTYPE, Markup, html};
        use serde::Deserialize;
        use tower_http::services::ServeDir;

        const APPS: &[&str] = &["copypasta", "remoteshell", "board", "widgets", "kanban", "links", "buttonboard"];

        fn results_fragment(q: &str) -> Markup {
            let needle = q.to_lowercase();
            let hits: Vec<&&str> = APPS.iter()
                .filter(|name| name.to_lowercase().contains(&needle))
                .collect();
            html! {
                ul {
                    @for name in &hits {
                        li { (name) }
                    }
                    @if hits.is_empty() {
                        li { "no matches" }
                    }
                }
            }
        }

        async fn home() -> Markup {
            html! {
                (DOCTYPE)
                html {
                    head { script src="/static/htmx.min.js" {} }
                    body {
                        h1 { "Search the apps" }
                        input name="q" placeholder="type to filter…"
                            hx-get="/search" hx-target="#results"
                            hx-trigger="keyup changed delay:200ms";
                        div id="results" { (results_fragment("")) }
                    }
                }
            }
        }

        #[derive(Deserialize)]
        struct Q { #[serde(default)] q: String }

        async fn search(Query(params): Query<Q>) -> Markup {
            results_fragment(&params.q)
        }

        #[tokio::main]
        async fn main() {
            let app = Router::new()
                .route("/", get(home))
                .route("/search", get(search))
                .nest_service("/static", ServeDir::new("static"));
            let listener = tokio::net::TcpListener::bind("127.0.0.1:3015")
                .await.unwrap();
            println!("listening on http://127.0.0.1:3015 — open it and type");
            axum::serve(listener, app).await.unwrap();
        }
        '''),
     "static/htmx.min.js": open(HTMX).read()},
    q_readme(A, 23, "htmx: live search filter",
        """Type and the list filters itself — the server does the
matching, htmx does the swapping. admindash4's Manage search works
this way; the home search is a faster client-side cousin.""",
        ["Add the search input with `hx-trigger=\"keyup changed delay:200ms\"`.",
         "Implement `GET /search?q=...` returning matching app names as a fragment (empty query shows all)."],
        "cargo run",
        "Open `http://127.0.0.1:3015/`, type `o` — only names containing `o` remain. Or: `curl 'http://127.0.0.1:3015/search?q=bo'` shows board + buttonboard."),
    s_readme(A, 23, "htmx: live search filter",
        """`hx-trigger=\"keyup changed delay:200ms\"` waits until the
user pauses typing for 200 ms before asking the server — without
the delay, every keystroke would be a request. The server filters
with the iterator pipeline from exercise 06 and returns a fragment.
`#[serde(default)]` makes a missing `q` an empty string instead of
a 400, so the first load (no query yet) still works. admindash4's
home search is different in one way: it searches a pre-fetched
index locally in `search.ts` for speed, and only re-fetches the
index after edits — the server-side filter here is the pattern
Manage search uses.""",
        "cargo run"))

# A24 htmx delete
add(24, A, "htmx: delete with a confirm",
    {"Cargo.toml": rust_cargo_toml("ex24_htmx_delete", HTMX_DEPS),
     "src/main.rs": dedent('''\
        use axum::{Router, Form, extract::{Path, State}, routing::post};
        use maud::{DOCTYPE, Markup, html};
        use serde::Deserialize;
        use std::sync::{Arc, Mutex};
        use tower_http::services::ServeDir;
        use axum::routing::get;

        type Items = Arc<Mutex<Vec<String>>>;

        // TODO: each list row gets a delete button:
        //   <button hx-post="/delete/0" hx-target="#list"
        //           hx-confirm="Delete this item?">✕</button>
        // TODO: POST /delete/{id} removes that index and returns the
        // list fragment (reuse the pattern from exercise 22).

        #[tokio::main]
        async fn main() {
            let items: Items = Arc::new(Mutex::new(vec!["one".to_string(), "two".to_string(), "three".to_string()]));
            let app = Router::new()
                .route("/", get(|| async { "todo" }))
                .nest_service("/static", ServeDir::new("static"))
                .with_state(items);
            let listener = tokio::net::TcpListener::bind("127.0.0.1:3016")
                .await.unwrap();
            println!("listening on http://127.0.0.1:3016");
            axum::serve(listener, app).await.unwrap();
        }
        '''),
     "static/htmx.min.js": open(HTMX).read()},
    {"Cargo.toml": rust_cargo_toml("ex24_htmx_delete", HTMX_DEPS),
     "src/main.rs": dedent('''\
        use axum::{Router, extract::{Path, State}, routing::{get, post}};
        use maud::{DOCTYPE, Markup, html};
        use std::sync::{Arc, Mutex};
        use tower_http::services::ServeDir;

        type Items = Arc<Mutex<Vec<String>>>;

        fn list_fragment(items: &[String]) -> Markup {
            html! {
                ul {
                    @for (i, item) in items.iter().enumerate() {
                        li {
                            (item) " "
                            button hx-post=(format!("/delete/{}", i))
                                hx-target="#list"
                                hx-confirm="Delete this item?" { "✕" }
                        }
                    }
                }
            }
        }

        async fn home(State(items): State<Items>) -> Markup {
            let items = items.lock().unwrap();
            html! {
                (DOCTYPE)
                html {
                    head { script src="/static/htmx.min.js" {} }
                    body {
                        h1 { "Deletable list" }
                        div id="list" { (list_fragment(&items)) }
                    }
                }
            }
        }

        async fn delete(State(items): State<Items>, Path(id): Path<usize>) -> Markup {
            let mut guard = items.lock().unwrap();
            if id < guard.len() {
                guard.remove(id);
            }
            list_fragment(&guard)
        }

        #[tokio::main]
        async fn main() {
            let items: Items = Arc::new(Mutex::new(vec![
                "one".to_string(), "two".to_string(), "three".to_string(),
            ]));
            let app = Router::new()
                .route("/", get(home))
                .route("/delete/{id}", post(delete))
                .nest_service("/static", ServeDir::new("static"))
                .with_state(items);
            let listener = tokio::net::TcpListener::bind("127.0.0.1:3016")
                .await.unwrap();
            println!("listening on http://127.0.0.1:3016 — open it and delete a row");
            axum::serve(listener, app).await.unwrap();
        }
        '''),
     "static/htmx.min.js": open(HTMX).read()},
    q_readme(A, 24, "htmx: delete with a confirm",
        """A delete button that asks first and updates the list without
a reload — the pattern behind every delete in Manage.""",
        ["Add a delete button per row (`hx-post=\"/delete/<id>\"`, `hx-confirm`).",
         "Implement `POST /delete/{id}` returning the updated list fragment."],
        "cargo run",
        "Open `http://127.0.0.1:3016/`, delete a row — the confirm appears, then the row is gone without a reload."),
    s_readme(A, 24, "htmx: delete with a confirm",
        """`hx-confirm` shows the browser's confirm dialog and only
sends the request when the user accepts — the cheapest 'are you
sure?' there is. `hx-post=(format!(...))` builds the URL per row
inside Maud. The handler removes the index (guarding `id <
len()` so a stale button cannot panic) and returns the same
`list_fragment` as the add flow — one renderer, every mutation.
admindash4's deletes add one more layer: the server snapshots
the data file before a destructive write, so a delete can be
undone from History.""",
        "cargo run"))

# A25-28 mini dashboard
def mini_files(port, stage):
    return {"Cargo.toml": rust_cargo_toml("ex_mini_dash", HTMX_DEPS),
            "src/main.rs": stage,
            "static/htmx.min.js": open(HTMX).read()}

MINI_SHELL = '''\
    use axum::{Router, routing::get};
    use maud::{DOCTYPE, Markup, html};
    use tower_http::services::ServeDir;
    '''

add(25, A, "Mini dashboard 1: nav and shell",
    {"Cargo.toml": rust_cargo_toml("ex25_mini_shell", HTMX_DEPS),
     "src/main.rs": dedent('''\
        use axum::{Router, routing::get};
        use maud::{DOCTYPE, Markup, html};
        use tower_http::services::ServeDir;

        // TODO: build the mini-dashboard shell (see exercise 18):
        // nav with Home / Board / Widgets, <main> for the content,
        // footer with the version. Three pages (/, /board, /widgets),
        // all using shell(). The board + widgets pages can say
        // "coming in the next exercises" for now.

        #[tokio::main]
        async fn main() {
            let app = Router::new()
                .route("/", get(|| async { "todo" }))
                .nest_service("/static", ServeDir::new("static"));
            let listener = tokio::net::TcpListener::bind("127.0.0.1:3017")
                .await.unwrap();
            println!("listening on http://127.0.0.1:3017");
            axum::serve(listener, app).await.unwrap();
        }
        '''),
     "static/htmx.min.js": open(HTMX).read()},
    {"Cargo.toml": rust_cargo_toml("ex25_mini_shell", HTMX_DEPS),
     "src/main.rs": dedent('''\
        use axum::{Router, routing::get};
        use maud::{DOCTYPE, Markup, html};
        use tower_http::services::ServeDir;

        // The shell from exercise 18, grown up: it takes the current
        // path so the nav can highlight the active page.
        fn shell(current: &str, title: &str, content: Markup) -> Markup {
            let link = |path: &str, label: &str| {
                let active = current == path;
                html! {
                    a href=(path) class=(if active { "active" } else { "" }) { (label) }
                }
            };
            html! {
                (DOCTYPE)
                html {
                    head {
                        title { (title) }
                        style { "nav a.active { font-weight: bold; } body { font-family: sans-serif; max-width: 700px; margin: 2rem auto; }" }
                    }
                    body {
                        nav { (link("/", "Home")) " | " (link("/board", "Board")) " | " (link("/widgets", "Widgets")) }
                        main { (content) }
                        footer { "mini admindash4 — v0.1" }
                    }
                }
            }
        }

        async fn home() -> Markup {
            shell("/", "Home", html! { h1 { "Home" } p { "The board and widgets live below — in the next exercises." } })
        }
        async fn board() -> Markup {
            shell("/board", "Board", html! { h1 { "Message Board" } p { "coming in exercise 26" } })
        }
        async fn widgets() -> Markup {
            shell("/widgets", "Widgets", html! { h1 { "Widgets" } p { "coming in exercise 28" } })
        }

        #[tokio::main]
        async fn main() {
            let app = Router::new()
                .route("/", get(home))
                .route("/board", get(board))
                .route("/widgets", get(widgets))
                .nest_service("/static", ServeDir::new("static"));
            let listener = tokio::net::TcpListener::bind("127.0.0.1:3017")
                .await.unwrap();
            println!("listening on http://127.0.0.1:3017");
            axum::serve(listener, app).await.unwrap();
        }
        '''),
     "static/htmx.min.js": open(HTMX).read()},
    q_readme(A, 25, "Mini dashboard 1: nav and shell",
        """Start the final project: a mini admindash4. This exercise is
the shell — the part every later exercise builds on.""",
        ["Build `shell(current, title, content)` with nav, `<main>` and footer.",
         "Add routes `/`, `/board`, `/widgets` using it; the active nav link is bold."],
        "cargo run",
        "All three pages render with the same nav; the current page's link is bold."),
    s_readme(A, 25, "Mini dashboard 1: nav and shell",
        """The shell takes the current path so it can mark the active
nav link — admindash4 does this with `aria-current=\"page\"` and
an accent style instead of bold. A closure (`let link = |...|`)
builds each link the same way, so the nav cannot drift between
pages. Keep this file: exercises 26–28 extend it, they do not
rewrite it. (The inline `<style>` is a shortcut for an exercise;
the real project keeps CSS in `frontend/src/styles/`.)""",
        "cargo run"))

add(26, A, "Mini dashboard 2: the board",
    {"Cargo.toml": rust_cargo_toml("ex26_mini_board", HTMX_DEPS),
     "src/main.rs": dedent('''\
        // TODO: extend exercise 25: the board page shows posts from shared
        // state (Vec<Post { author, title, body }>, one seed post), and a
        // form (author + title + body) that hx-posts to /board/add and
        // swaps #posts. Reuse the patterns from exercises 22 and 25:
        // copy your exercise-25 solution here as the starting point,
        // then add the board. (That copy step is deliberate: real
        // features land on top of the shell, they do not replace it.)

        fn main() { println!("start from your exercise 25 solution"); }
        '''),
     "static/htmx.min.js": open(HTMX).read()},
    {"Cargo.toml": rust_cargo_toml("ex26_mini_board", HTMX_DEPS),
     "src/main.rs": dedent('''\
        use axum::{Router, Form, extract::State, routing::{get, post}};
        use maud::{DOCTYPE, Markup, html};
        use serde::Deserialize;
        use std::sync::{Arc, Mutex};
        use tower_http::services::ServeDir;

        #[derive(Clone)]
        struct Post { author: String, title: String, body: String }

        type Board = Arc<Mutex<Vec<Post>>>;

        fn shell(current: &str, title: &str, content: Markup) -> Markup {
            html! {
                (DOCTYPE)
                html {
                    head {
                        title { (title) }
                        script src="/static/htmx.min.js" {}
                        style { "body { font-family: sans-serif; max-width: 700px; margin: 2rem auto; } nav a.active { font-weight: bold; }" }
                    }
                    body {
                        nav {
                            a href="/" class=(if current == "/" { "active" } else { "" }) { "Home" } " | "
                            a href="/board" class=(if current == "/board" { "active" } else { "" }) { "Board" } " | "
                            a href="/widgets" class=(if current == "/widgets" { "active" } else { "" }) { "Widgets" }
                        }
                        main { (content) }
                        footer { "mini admindash4 — v0.1" }
                    }
                }
            }
        }

        fn posts_fragment(posts: &[Post]) -> Markup {
            html! {
                @for post in posts {
                    article {
                        h3 { (post.title) }
                        p { "by " (post.author) }
                        p { (post.body) }
                    }
                }
            }
        }

        async fn home() -> Markup {
            shell("/", "Home", html! { h1 { "Home" } p { "The board lives at /board." } })
        }

        async fn board(State(board): State<Board>) -> Markup {
            let posts = board.lock().unwrap();
            shell("/board", "Board", html! {
                h1 { "Message Board" }
                div id="posts" { (posts_fragment(&posts)) }
                form hx-post="/board/add" hx-target="#posts" {
                    input name="author" placeholder="author";
                    input name="title" placeholder="title";
                    input name="body" placeholder="message";
                    button { "Post" }
                }
            })
        }

        #[derive(Deserialize)]
        struct NewPost { author: String, title: String, body: String }

        async fn add_post(State(board): State<Board>, Form(data): Form<NewPost>) -> Markup {
            let mut guard = board.lock().unwrap();
            guard.push(Post { author: data.author, title: data.title, body: data.body });
            posts_fragment(&guard)
        }

        async fn widgets() -> Markup {
            shell("/widgets", "Widgets", html! { h1 { "Widgets" } p { "coming in exercise 28" } })
        }

        #[tokio::main]
        async fn main() {
            let board_state: Board = Arc::new(Mutex::new(vec![Post {
                author: "admin".to_string(), title: "Welcome!".to_string(),
                body: "This is the message board.".to_string(),
            }]));
            let app = Router::new()
                .route("/", get(home))
                .route("/board", get(board))
                .route("/board/add", post(add_post))
                .route("/widgets", get(widgets))
                .nest_service("/static", ServeDir::new("static"))
                .with_state(board_state);
            let listener = tokio::net::TcpListener::bind("127.0.0.1:3018")
                .await.unwrap();
            println!("listening on http://127.0.0.1:3018");
            axum::serve(listener, app).await.unwrap();
        }
        '''),
     "static/htmx.min.js": open(HTMX).read()},
    q_readme(A, 26, "Mini dashboard 2: the board",
        """The board: posts in shared state, a form that adds one
without reloading. Copy your exercise-25 solution in as the start —
real features land on the shell, they do not replace it.""",
        ["Copy your exercise 25 solution into `question/` as the starting point.",
         "Add the board: seed post, list fragment, `POST /board/add` with `hx-target=\"#posts\"`."],
        "cargo run",
        "Open `http://127.0.0.1:3018/board`, post a message — it appears without a reload."),
    s_readme(A, 26, "Mini dashboard 2: the board",
        """The board is exercises 13 (shared state) + 19 (list
rendering) + 22 (htmx form) stacked: `Arc<Mutex<Vec<Post>>>`
holds the posts, `posts_fragment` renders them, the form posts
to `/board/add` and the handler returns the re-rendered fragment.
What the real board adds on top: persistence to the JSON file
(instead of memory — restart this exercise and the posts are
gone), the login gate (`require_login`), pinning, paging and drag
reordering. The shape is the same; the extras are features, not
a different architecture.""",
        "cargo run"))

add(27, A, "Mini dashboard 3: search",
    {"Cargo.toml": rust_cargo_toml("ex27_mini_search", HTMX_DEPS),
     "src/main.rs": dedent('''\
        // TODO: extend exercise 26 with a search box on the home page:
        // an input (name="q") that hx-gets /search with
        // hx-trigger="keyup changed delay:200ms" and hx-target="#results".
        // GET /search?q=... filters BOTH the posts (title/body) and a
        // small list of nav links, and returns the matches as a fragment.
        // Start from your exercise-26 solution.

        fn main() { println!("start from your exercise 26 solution"); }
        '''),
     "static/htmx.min.js": open(HTMX).read()},
    {"Cargo.toml": rust_cargo_toml("ex27_mini_search", HTMX_DEPS),
     "src/main.rs": dedent('''\
        use axum::{Router, Form, extract::{Query, State}, routing::{get, post}};
        use maud::{DOCTYPE, Markup, html};
        use serde::Deserialize;
        use std::sync::{Arc, Mutex};
        use tower_http::services::ServeDir;

        #[derive(Clone)]
        struct Post { author: String, title: String, body: String }

        type Board = Arc<Mutex<Vec<Post>>>;

        const LINKS: &[(&str, &str)] = &[
            ("Board", "/board"), ("Widgets", "/widgets"), ("Home", "/"),
        ];

        fn shell(current: &str, title: &str, content: Markup) -> Markup {
            html! {
                (DOCTYPE)
                html {
                    head {
                        title { (title) }
                        script src="/static/htmx.min.js" {}
                        style { "body { font-family: sans-serif; max-width: 700px; margin: 2rem auto; } nav a.active { font-weight: bold; }" }
                    }
                    body {
                        nav {
                            a href="/" class=(if current == "/" { "active" } else { "" }) { "Home" } " | "
                            a href="/board" class=(if current == "/board" { "active" } else { "" }) { "Board" } " | "
                            a href="/widgets" class=(if current == "/widgets" { "active" } else { "" }) { "Widgets" }
                        }
                        main { (content) }
                        footer { "mini admindash4 — v0.1" }
                    }
                }
            }
        }

        fn posts_fragment(posts: &[Post]) -> Markup {
            html! {
                @for post in posts {
                    article { h3 { (post.title) } p { "by " (post.author) } p { (post.body) } }
                }
            }
        }

        fn search_fragment(board: &[Post], q: &str) -> Markup {
            let needle = q.to_lowercase();
            let post_hits: Vec<&Post> = board.iter()
                .filter(|p| p.title.to_lowercase().contains(&needle)
                    || p.body.to_lowercase().contains(&needle))
                .collect();
            let link_hits: Vec<&(&str, &str)> = LINKS.iter()
                .filter(|(name, _)| name.to_lowercase().contains(&needle))
                .collect();
            let has_links = !link_hits.is_empty();
            let has_posts = !post_hits.is_empty();
            html! {
                @if has_links {
                    h3 { "Pages" }
                    ul { @for (name, route) in link_hits { li { a href=(route) { (name) } } } }
                }
                @if has_posts {
                    h3 { "Posts" }
                    (posts_fragment(&post_hits.iter().map(|p| (*p).clone()).collect::<Vec<_>>()))
                }
                @if !has_links && !has_posts {
                    p { "no matches for '" (q) "'" }
                }
            }
        }

        async fn home(State(board): State<Board>) -> Markup {
            let _ = board;
            shell("/", "Home", html! {
                h1 { "Home" }
                input name="q" placeholder="Search…"
                    hx-get="/search" hx-target="#results"
                    hx-trigger="keyup changed delay:200ms" autofocus;
                div id="results" {}
                p { "The board lives at /board." }
            })
        }

        #[derive(Deserialize)]
        struct Q { #[serde(default)] q: String }

        async fn search(State(board): State<Board>, Query(params): Query<Q>) -> Markup {
            let posts = board.lock().unwrap();
            search_fragment(&posts, &params.q)
        }

        async fn board(State(board): State<Board>) -> Markup {
            let posts = board.lock().unwrap();
            shell("/board", "Board", html! {
                h1 { "Message Board" }
                div id="posts" { (posts_fragment(&posts)) }
                form hx-post="/board/add" hx-target="#posts" {
                    input name="author" placeholder="author";
                    input name="title" placeholder="title";
                    input name="body" placeholder="message";
                    button { "Post" }
                }
            })
        }

        #[derive(Deserialize)]
        struct NewPost { author: String, title: String, body: String }

        async fn add_post(State(board): State<Board>, Form(data): Form<NewPost>) -> Markup {
            let mut guard = board.lock().unwrap();
            guard.push(Post { author: data.author, title: data.title, body: data.body });
            posts_fragment(&guard)
        }

        async fn widgets() -> Markup {
            shell("/widgets", "Widgets", html! { h1 { "Widgets" } p { "coming in exercise 28" } })
        }

        #[tokio::main]
        async fn main() {
            let board_state: Board = Arc::new(Mutex::new(vec![Post {
                author: "admin".to_string(), title: "Welcome!".to_string(),
                body: "This is the message board.".to_string(),
            }]));
            let app = Router::new()
                .route("/", get(home))
                .route("/search", get(search))
                .route("/board", get(board))
                .route("/board/add", post(add_post))
                .route("/widgets", get(widgets))
                .nest_service("/static", ServeDir::new("static"))
                .with_state(board_state);
            let listener = tokio::net::TcpListener::bind("127.0.0.1:3019")
                .await.unwrap();
            println!("listening on http://127.0.0.1:3019");
            axum::serve(listener, app).await.unwrap();
        }
        '''),
     "static/htmx.min.js": open(HTMX).read()},
    q_readme(A, 27, "Mini dashboard 3: search",
        """Add the search box: one input, one fragment endpoint, matches
across pages and posts. Start from your exercise-26 solution.""",
        ["Copy your exercise 26 solution in as the starting point.",
         "Add the home search input + `GET /search?q=...` filtering posts and nav links."],
        "cargo run",
        "Open `http://127.0.0.1:3019/`, type `wel` — the Welcome post appears; type `wid` — the Widgets page appears."),
    s_readme(A, 27, "Mini dashboard 3: search",
        """Search is a filter over more than one list: the same
iterator pipeline runs over posts (title/body) and over links
(name), and one fragment renders both sections. `autofocus` on
the input matches the real dashboard (the home search is
autofocused). The real search differs in two ways: it searches a
pre-built index in the browser for speed, and it searches two
*trees* with a scope setting — but the shape (input → fragment
endpoint → filtered fragment) is identical. The `map(|p|
(*p).clone()).collect()` line is worth a look: the fragment
function takes a slice, so the filtered references are cloned
into a Vec first.""",
        "cargo run"))

add(28, A, "Mini dashboard 4: widgets and the finish",
    {"Cargo.toml": rust_cargo_toml("ex28_mini_final", HTMX_DEPS),
     "src/main.rs": dedent('''\
        // TODO: finish the mini dashboard (start from exercise 27):
        //  1. Widgets page: render 2 widget cards from a Vec (id, title,
        //     body). Each card has a "Run" button that hx-gets
        //     /widgets/{id}/run and swaps the result into the card.
        //  2. GET /widgets/{id}/run returns a fragment: the widget's body.
        //  3. A footer on every page with a link back to / and the text
        //     "mini admindash4 — built in exercises 25-28".
        // Then write down, in a comment at the top of main.rs, which
        // admindash4 feature each part of your mini dashboard maps to.

        fn main() { println!("start from your exercise 27 solution"); }
        '''),
     "static/htmx.min.js": open(HTMX).read()},
    {"Cargo.toml": rust_cargo_toml("ex28_mini_final", HTMX_DEPS),
     "src/main.rs": dedent('''\
        // MAP TO ADMINDASH4:
        //   shell()            -> backend/src/layout.rs (shell/topbar/topnav)
        //   Board state        -> data/admindash4.json "posts" (here: memory only)
        //   /board/add         -> panels/board.rs create_post (+ require_login there)
        //   /search            -> pages.rs search_index + search.ts (here: server filter)
        //   widgets + /run     -> panels/widgets.rs (launch/run, login_only there)
        //   htmx fragments     -> the fragment endpoints all over admin.rs/copypasta.rs
        use axum::{Router, Form, extract::{Path, Query, State}, routing::{get, post}};
        use maud::{DOCTYPE, Markup, html};
        use serde::Deserialize;
        use std::sync::{Arc, Mutex};
        use tower_http::services::ServeDir;

        #[derive(Clone)]
        struct Post { author: String, title: String, body: String }
        #[derive(Clone)]
        struct Widget { id: &'static str, title: &'static str, body: &'static str }

        type Board = Arc<Mutex<Vec<Post>>>;

        const WIDGETS: &[Widget] = &[
            Widget { id: "clock", title: "Server time", body: "The server says: it is later than it was." },
            Widget { id: "hello", title: "Hello widget", body: "Hello from a widget!" },
        ];
        const LINKS: &[(&str, &str)] = &[
            ("Board", "/board"), ("Widgets", "/widgets"), ("Home", "/"),
        ];

        fn shell(current: &str, title: &str, content: Markup) -> Markup {
            html! {
                (DOCTYPE)
                html {
                    head {
                        title { (title) }
                        script src="/static/htmx.min.js" {}
                        style { "body { font-family: sans-serif; max-width: 700px; margin: 2rem auto; } nav a.active { font-weight: bold; } .card { border: 1px solid #888; border-radius: 8px; padding: 1rem; margin: 1rem 0; }" }
                    }
                    body {
                        nav {
                            a href="/" class=(if current == "/" { "active" } else { "" }) { "Home" } " | "
                            a href="/board" class=(if current == "/board" { "active" } else { "" }) { "Board" } " | "
                            a href="/widgets" class=(if current == "/widgets" { "active" } else { "" }) { "Widgets" }
                        }
                        main { (content) }
                        footer { a href="/" { "mini admindash4" } " — built in exercises 25–28" }
                    }
                }
            }
        }

        fn posts_fragment(posts: &[Post]) -> Markup {
            html! {
                @for post in posts {
                    article { h3 { (post.title) } p { "by " (post.author) } p { (post.body) } }
                }
            }
        }

        fn search_fragment(board: &[Post], q: &str) -> Markup {
            let needle = q.to_lowercase();
            let post_hits: Vec<&Post> = board.iter()
                .filter(|p| p.title.to_lowercase().contains(&needle)
                    || p.body.to_lowercase().contains(&needle))
                .collect();
            let link_hits: Vec<&(&str, &str)> = LINKS.iter()
                .filter(|(name, _)| name.to_lowercase().contains(&needle))
                .collect();
            let has_links = !link_hits.is_empty();
            let has_posts = !post_hits.is_empty();
            html! {
                @if has_links {
                    h3 { "Pages" }
                    ul { @for (name, route) in link_hits { li { a href=(route) { (name) } } } }
                }
                @if has_posts { h3 { "Posts" } (posts_fragment(&post_hits.iter().map(|p| (*p).clone()).collect::<Vec<_>>())) }
                @if !has_links && !has_posts { p { "no matches for '" (q) "'" } }
            }
        }

        async fn home(State(board): State<Board>) -> Markup {
            let _ = board;
            shell("/", "Home", html! {
                h1 { "Home" }
                input name="q" placeholder="Search…" hx-get="/search" hx-target="#results" hx-trigger="keyup changed delay:200ms" autofocus;
                div id="results" {}
                p { "The board lives at /board; the widgets at /widgets." }
            })
        }

        #[derive(Deserialize)]
        struct Q { #[serde(default)] q: String }

        async fn search(State(board): State<Board>, Query(params): Query<Q>) -> Markup {
            let posts = board.lock().unwrap();
            search_fragment(&posts, &params.q)
        }

        async fn board(State(board): State<Board>) -> Markup {
            let posts = board.lock().unwrap();
            shell("/board", "Board", html! {
                h1 { "Message Board" }
                div id="posts" { (posts_fragment(&posts)) }
                form hx-post="/board/add" hx-target="#posts" {
                    input name="author" placeholder="author";
                    input name="title" placeholder="title";
                    input name="body" placeholder="message";
                    button { "Post" }
                }
            })
        }

        #[derive(Deserialize)]
        struct NewPost { author: String, title: String, body: String }

        async fn add_post(State(board): State<Board>, Form(data): Form<NewPost>) -> Markup {
            let mut guard = board.lock().unwrap();
            guard.push(Post { author: data.author, title: data.title, body: data.body });
            posts_fragment(&guard)
        }

        async fn widgets_page() -> Markup {
            shell("/widgets", "Widgets", html! {
                h1 { "Widgets" }
                @for w in WIDGETS {
                    div class="card" {
                        h3 { (w.title) }
                        div id=(format!("widget-{}", w.id)) { "press Run" }
                        button hx-get=(format!("/widgets/{}/run", w.id)) hx-target=(format!("#widget-{}", w.id)) { "▶ Run" }
                    }
                }
            })
        }

        async fn widget_run(Path(id): Path<String>) -> Markup {
            match WIDGETS.iter().find(|w| w.id == id) {
                Some(w) => html! { p { (w.body) } },
                None => html! { p { "no such widget" } },
            }
        }

        #[tokio::main]
        async fn main() {
            let board_state: Board = Arc::new(Mutex::new(vec![Post {
                author: "admin".to_string(), title: "Welcome!".to_string(),
                body: "This is the message board.".to_string(),
            }]));
            let app = Router::new()
                .route("/", get(home))
                .route("/search", get(search))
                .route("/board", get(board))
                .route("/board/add", post(add_post))
                .route("/widgets", get(widgets_page))
                .route("/widgets/{id}/run", get(widget_run))
                .nest_service("/static", ServeDir::new("static"))
                .with_state(board_state);
            let listener = tokio::net::TcpListener::bind("127.0.0.1:3020")
                .await.unwrap();
            println!("listening on http://127.0.0.1:3020 — the whole mini dashboard is live");
            axum::serve(listener, app).await.unwrap();
        }
        '''),
     "static/htmx.min.js": open(HTMX).read()},
    q_readme(A, 28, "Mini dashboard 4: widgets and the finish",
        """Finish the mini dashboard: widget cards with a Run button, a
footer, and a map from your code to the real admindash4.""",
        ["Start from your exercise 27 solution.",
         "Add the widgets page (2 cards, Run button per card, `GET /widgets/{id}/run` fragment).",
         "Write the admindash4 map as a comment at the top of `main.rs`."],
        "cargo run",
        "Open `http://127.0.0.1:3020/` — home search works, the board posts, and each widget's Run button fills its card."),
    s_readme(A, 28, "Mini dashboard 4: widgets and the finish",
        """That is the whole architecture in one file: a shell, a board
in shared state, a search fragment, widget cards with a run
fragment. Everything admindash4 adds is a feature on top of this
shape, not a different shape: persistence (JSON file + migrations),
login gates, drag reordering, live updates (SSE), backups, themes.
Where to go next: read `backend/src/main.rs` `router()` and
`backend/src/pages.rs` `home` with this exercise open beside them
— you will recognise every piece. Then do Track B, so you can read
the frontend too.""",
        "cargo run"))

# ---------------------------------------------------------------- Track B
B = "Track B"
TS_LIB_NOTE = "To recompile after editing main.ts: npx tsc (if TypeScript is installed) — or use the project's: ../../../../frontend/node_modules/.bin/tsc -p ."

def web_ts(title, ts, body_html, extra=None):
    html = ('<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n'
            f'<title>{title}</title>\n'
            '<style>body{font-family:sans-serif;max-width:640px;margin:2rem auto} '
            'button{padding:.4rem .8rem;margin:.2rem} input{padding:.4rem} '
            '.card{border:1px solid #888;border-radius:8px;padding:1rem;margin:1rem 0}</style>\n'
            '</head>\n<body>\n' + body_html + '\n<script src="main.js"></script>\n</body>\n</html>\n')
    return ts_files(ts, html, extra)

def api_server_py(seed_notes):
    return dedent(f'''\
        #!/usr/bin/env python3
        """Tiny JSON API + static file server for this exercise.
        Run:  python3 server.py      then open http://localhost:8000/
        API:  GET /api/notes, POST /api/notes {{"title": ..., "body": ...}},
              POST /api/notes/<id>/delete
        No dependencies — only the Python standard library.
        """
        import json
        from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

        notes = {seed_notes!r}

        class Handler(SimpleHTTPRequestHandler):
            def _json(self, data, status=200):
                body = json.dumps(data).encode()
                self.send_response(status)
                self.send_header("Content-Type", "application/json")
                self.send_header("Content-Length", str(len(body)))
                self.end_headers()
                self.wfile.write(body)

            def do_GET(self):
                if self.path == "/api/notes":
                    return self._json(notes)
                return super().do_GET()

            def do_POST(self):
                if self.path == "/api/notes":
                    length = int(self.headers.get("Content-Length", 0))
                    data = json.loads(self.rfile.read(length) or b"{{}}")
                    note = {{"id": len(notes), "title": data.get("title", ""),
                            "body": data.get("body", "")}}
                    notes.append(note)
                    return self._json(note, status=201)
                if self.path.startswith("/api/notes/") and self.path.endswith("/delete"):
                    try:
                        idx = int(self.path.split("/")[3])
                        notes.pop(idx)
                        # ids are list positions: renumber so they stay stable
                        for i, n in enumerate(notes):
                            n["id"] = i
                        return self._json({{"deleted": idx}})
                    except (ValueError, IndexError):
                        return self._json({{"error": "no such note"}}, status=404)
                return self._json({{"error": "not found"}}, status=404)

            def log_message(self, *args):
                pass

        if __name__ == "__main__":
            print("listening on http://localhost:8000/ — open it in a browser")
            ThreadingHTTPServer(("127.0.0.1", 8000), Handler).serve_forever()
        ''')

# B01 variables & types
add(29, B, "Variables and types",
    ts_files('''\
        // TODO: declare three typed variables and print them:
        //   title: string = "admindash4"
        //   port: number = 9999
        //   fast: boolean = true
        // Then change port to 8080 (it is a `let`, not a `const`)
        // and print it again.
        console.log("hello");
        '''),
    ts_files('''\
        // `let` = can change later. `const` = cannot be reassigned.
        // The `: string` part is the TYPE — TypeScript checks it.
        let title: string = "admindash4";
        let port: number = 9999;
        const fast: boolean = true;
        console.log(`${title} runs on port ${port}, fast: ${fast}`);
        port = 8080; // OK: port is a let
        console.log(`docker port: ${port}`);
        // fast = false; // ERROR: const cannot be reassigned — try it!
        // port = "banana"; // ERROR: port is a number, not a string
        const timeoutSecs: number = 15;
        console.log(`timeout ${timeoutSecs}s`);
        '''),
    q_readme(B, 29, "Variables and types",
        """TypeScript is JavaScript with types. Start with the smallest
possible program and the two words that matter: `let` and `const`.""",
        ["Declare `title: string`, `port: number`, `fast: boolean` and print them.",
         "Change `port` to 8080 and print it again. Try assigning a string to `port` — read the error."],
        "node main.js",
        "`node main.js` prints the title, both ports, and the timeout. (The shipped `main.js` is compiled from `main.ts` — see the note at the bottom of this README about recompiling.)"),
    s_readme(B, 29, "Variables and types",
        """`let` declares a variable you can reassign; `const` declares
one you cannot. The `: type` annotation tells the compiler what
kind of value belongs there — assigning a string to a `number`
is a compile error, not a runtime surprise. Backticks make a
template literal: `${value}` drops a value into a string. That is
the whole foundation: everything else in this track is variables
with more interesting types.
""" + TS_LIB_NOTE,
        "node main.js"))

# B02 functions
add(30, B, "Functions",
    ts_files('''\
        // TODO: write a function greet(name: string): string that returns
        // "Hello, <name>!" — then call it for "Lock" and print the result.
        // TODO: write a function add(a: number, b: number): number and
        // print add(2, 3). What happens if you call add("2", 3)? Try it
        // and read the compiler error (then undo it).

        console.log("write your functions here");
        '''),
    ts_files('''\
        // name: string = the parameter type. : string after the parens
        // = the return type. Both are checked by the compiler.
        function greet(name: string): string {
            return `Hello, ${name}!`;
        }

        function add(a: number, b: number): number {
            return a + b;
        }

        // An arrow function: the same idea, shorter. Common in frontend code.
        const double = (n: number): number => n * 2;

        console.log(greet("Lock"));
        console.log(add(2, 3));
        console.log(double(21));
        // add("2", 3); // ERROR at compile time: "2" is not a number.
        // In plain JavaScript that line would run and print "23".
        '''),
    q_readme(B, 30, "Functions",
        """Functions with typed parameters and return types — the
compiler becomes your spell-checker.""",
        ["Write `greet(name: string): string` and call it for `Lock`.",
         "Write `add(a, b)` and print `add(2, 3)`. Try `add(\"2\", 3)` and read the error."],
        "node main.js"),
    s_readme(B, 30, "Functions",
        """A function signature is a contract: `greet(name: string):
string` promises to take a string and return a string. Calling
it with anything else is a compile error — caught before the
program ever runs. Arrow functions (`(n) => n * 2`) are the same
thing in shorter clothes; you will see them everywhere as
callbacks (`list.forEach(item => ...)`). admindash4's frontend
is built from small typed functions like these, not from big
untyped ones.""",
        "node main.js"))

# B03 arrays
add(31, B, "Arrays",
    ts_files('''\
        const apps: string[] = ["copypasta", "remoteshell", "board", "widgets", "kanban", "links", "buttonboard"];

        // TODO: print how many apps there are (apps.length).
        // TODO: print the apps that contain the letter "o" (use .filter).
        // TODO: print every app in UPPERCASE (use .map).
        // TODO: build a new array of the names longer than 6 chars
        // (filter + map) and print it.

        console.log(apps);
        '''),
    ts_files('''\
        const apps: string[] = ["copypasta", "remoteshell", "board",
            "widgets", "kanban", "links", "buttonboard"];

        console.log(`apps: ${apps.length}`);
        // .filter keeps the items where the callback returns true.
        const withO = apps.filter((name) => name.includes("o"));
        console.log("with 'o':", withO);
        // .map transforms every item.
        console.log(apps.map((name) => name.toUpperCase()));
        // Chain them: filter first, then map, into a new array.
        const long = apps.filter((name) => name.length > 6)
                         .map((name) => name.toUpperCase());
        console.log("long, uppercase:", long);
        // .forEach runs a side effect per item (printing, DOM work).
        apps.forEach((name) => console.log(" -", name));
        '''),
    q_readme(B, 31, "Arrays",
        """Lists are everywhere in a dashboard: apps, posts, tree nodes.
Learn the three array methods that do 90% of the work.""",
        ["Print the count, the names containing `o`, and every name uppercased.",
         "Build a new array of the long names and print it."],
        "node main.js"),
    s_readme(B, 31, "Arrays",
        """`string[]` is an array of strings. `.filter` keeps items
that pass a test, `.map` transforms each item, `.forEach` does
something per item. The argument is an arrow function; the
original array is never changed — each method returns a *new*
array. Chaining them (`filter(...).map(...)`) reads like a
sentence. This is the same pipeline as Rust's iterators
(exercise A06) — the ideas transfer, only the spelling changes.
admindash4's `search.ts` filters the search index this way.""",
        "node main.js"))

# B04 objects
add(32, B, "Objects",
    ts_files('''\
        // TODO: define an App type { id: string; name: string; route: string; enabled: boolean }
        // (use `interface` or `type` — either works).
        // TODO: make two apps (board: enabled, remoteshell: disabled),
        // put them in an array, and print the ENABLED ones only.

        console.log("define your App type here");
        '''),
    ts_files('''\
        // An interface describes the SHAPE of an object. Any object with
        // these fields, of these types, is an App.
        interface App {
            id: string;
            name: string;
            route: string;
            enabled: boolean;
        }

        const apps: App[] = [
            { id: "board", name: "Message Board", route: "/board", enabled: true },
            { id: "remoteshell", name: "RemoteShell", route: "/remoteshell", enabled: false },
        ];

        // Destructuring: pull fields out by name.
        const enabled = apps.filter((app) => app.enabled);
        for (const app of enabled) {
            const { name, route } = app;
            console.log(`${name} -> ${route}`);
        }
        // app.enabled = "yes"; // ERROR: enabled is a boolean
        '''),
    q_readme(B, 32, "Objects",
        """Objects are records: named fields with types. The dashboard's
apps, posts and tree nodes are all objects of a known shape.""",
        ["Define an `App` type (id, name, route, enabled).",
         "Make two apps, print only the enabled ones."],
        "node main.js"),
    s_readme(B, 32, "Objects",
        """`interface App { ... }` says 'an App has exactly these
fields with these types'. The compiler then checks every object
literal against it — a missing field or a wrong type is an error
where you wrote it, not a crash in the browser. `App[]` is an
array of Apps. Destructuring (`const { name, route } = app`)
pulls fields into variables. This is the TypeScript twin of
Rust's structs (exercise A04) and the shape of admindash4's
`AppEntry`, `Post` and tree `Node` — on both sides of the wire,
because the JSON API sends the same shapes.""",
        "node main.js"))

# B05 control flow
add(33, B, "Control flow: if, for, and match-like switches",
    ts_files('''\
        // TODO: given a role ("admin" | "editor" | "user"), write a
        // function canEdit(role: string): boolean — true for admin and
        // editor, false for user. Use if/else.
        // TODO: loop over ["admin", "editor", "user", "guest"] and print
        // each role with whether it can edit. What should "guest" do?
        // (Decide, and say so in a comment.)

        console.log("roles go here");
        '''),
    ts_files('''\
        function canEdit(role: string): boolean {
            if (role === "admin" || role === "editor") {
                return true;
            }
            // Unknown roles ("guest", typos) fall through to false:
            // deny by default. Never grant access on an unknown value.
            return false;
        }

        // A switch does the same job when there are several named cases.
        function label(role: string): string {
            switch (role) {
                case "admin": return "can do everything";
                case "editor": return "can edit";
                case "user": return "can read";
                default: return "unknown role — no access";
            }
        }

        for (const role of ["admin", "editor", "user", "guest"]) {
            console.log(`${role}: canEdit=${canEdit(role)} (${label(role)})`);
        }
        '''),
    q_readme(B, 33, "Control flow: if, for, and match-like switches",
        """Decisions: who may edit, what a role may see. Get the
default wrong and the dashboard is either locked or wide open.""",
        ["Write `canEdit(role)` (admin + editor only).",
         "Loop over admin/editor/user/guest and print each result; decide what `guest` does and comment why."],
        "node main.js"),
    s_readme(B, 33, "Control flow: if, for, and match-like switches",
        """`if`/`else` and `switch` choose between paths; `for...of`
walks an array. The lesson here is the *default*: unknown roles
get `false` — deny by default. admindash4's `Viewer.is_admin()`
works the same way: a role you do not recognise grants nothing.
`===` is strict equality (no type coercion — `"1" === 1` is
false); always use it instead of `==`.""",
        "node main.js"))

# B06 DOM query — first webpage
add(34, B, "Your first webpage: finding elements",
    web_ts("Exercise 34 — find me",
        '''\
        // TODO: find the <h1> by its id and change its text to
        // "Hello from TypeScript!". Find the <p class="note"> and
        // change its text too. Log both elements to the console.
        // HINT: document.getElementById("title"), document.querySelector(".note")

        console.log("find the elements and change them");
        ''',
        '''<h1 id="title">Hello, world!</h1>
        <p class="note">Change me with TypeScript.</p>
        <p>Open the browser console (F12) to see the logs.</p>'''),
    web_ts("Exercise 34 — find me",
        '''\
        // The DOM is the page as objects. getElementById / querySelector
        // find nodes; .textContent changes their text.
        const title = document.getElementById("title");
        if (title !== null) {
            title.textContent = "Hello from TypeScript!";
        }
        const note = document.querySelector(".note");
        if (note !== null) {
            note.textContent = "Changed by main.ts — the page is data you can edit.";
        }
        console.log("title element:", title);
        console.log("note element:", note);
        // TypeScript insists on the null check: getElementById returns
        // HTMLElement | null, because the element might not exist.
        ''',
        '''<h1 id="title">Hello, world!</h1>
        <p class="note">Change me with TypeScript.</p>
        <p>Open the browser console (F12) to see the logs.</p>'''),
    q_readme(B, 34, "Your first webpage: finding elements",
        """The page is a tree of objects (the DOM). Find nodes, change
them, and watch the page change without reloading.""",
        ["Change the `<h1 id=\"title\">` text to `Hello from TypeScript!`.",
         "Change the `.note` paragraph too, and log both elements."],
        "python3 -m http.server 8000",
        "Open `http://localhost:8000/` — the heading and the note have your new text."),
    s_readme(B, 34, "Your first webpage: finding elements",
        """`document.getElementById` and `document.querySelector`
return the element — or `null` when it is missing. TypeScript
makes you handle the `null` (`if (title !== null)`), because
crashing on a missing element is the classic frontend bug.
`.textContent` sets the text safely (unlike `.innerHTML`, it
cannot inject markup — the same escaping idea as Maud in
exercise A20). `querySelector(\".note\")` takes a CSS selector:
`#id`, `.class`, `div > p`. Every later exercise stands on
these two lines: find it, change it.""",
        "python3 -m http.server 8000"))

# B07 DOM manipulation
add(35, B, "DOM manipulation: build a list",
    web_ts("Exercise 35 — build a list",
        '''\
        // TODO: given the apps array below, build an <li> per app and
        // append it to the <ul id="apps">. (Do NOT write the <li>s in
        // the HTML — build them in TypeScript.)
        // HINT: document.createElement("li"), li.textContent = ...,
        // list.appendChild(li).
        const apps: string[] = ["copypasta", "remoteshell", "board", "widgets"];

        console.log("build the list");
        ''',
        '''<h1>Apps</h1>
        <ul id="apps"></ul>'''),
    web_ts("Exercise 35 — build a list",
        '''\
        const apps: string[] = ["copypasta", "remoteshell", "board", "widgets"];

        const list = document.getElementById("apps");
        if (list !== null) {
            for (const name of apps) {
                const li = document.createElement("li");
                li.textContent = name;
                // textContent, never innerHTML, for data values.
                list.appendChild(li);
            }
        }
        // Building nodes is safer than string HTML: no escaping bugs,
        // and the browser parses nothing.
        ''',
        '''<h1>Apps</h1>
        <ul id="apps"></ul>'''),
    q_readme(B, 35, "DOM manipulation: build a list",
        """Data in, HTML out — but built as objects, not as a string of
tags. This is how search results and board posts get onto the page.""",
        ["Build one `<li>` per app in TypeScript and append it to `#apps`.",
         "Add a fifth app to the array and check it appears."],
        "python3 -m http.server 8000",
        "Open `http://localhost:8000/` — all four (or five) apps are listed, built by the script."),
    s_readme(B, 35, "DOM manipulation: build a list",
        """`document.createElement(\"li\")` makes a node,
`.textContent` fills it, `.appendChild` attaches it. Building
nodes beats concatenating HTML strings: there is nothing to
escape, and a name like `<script>` stays harmless text. This is
the pattern behind every list in admindash4's frontend — search
results, board posts, tree rows. (The server-rendered pages do
the same thing in Maud; the browser does it in TypeScript when
the data arrives after load.)""",
        "python3 -m http.server 8000"))

# B08 events
add(36, B, "Events: clicks and keys",
    web_ts("Exercise 36 — events",
        '''\
        // TODO: wire up the page:
        //  1. Clicking #count-btn adds 1 to a counter and shows it in #count.
        //  2. Typing in #name and pressing Enter (or clicking #greet-btn)
        //     sets #greeting to "Hello, <name>!".
        // HINT: el.addEventListener("click", () => { ... })

        console.log("wire up the buttons");
        ''',
        '''<h1>Counter and greeter</h1>
        <p>Count: <span id="count">0</span></p>
        <button id="count-btn">+1</button>
        <p><input id="name" placeholder="your name"> <button id="greet-btn">Greet</button></p>
        <p id="greeting"></p>'''),
    web_ts("Exercise 36 — events",
        '''\
        let count = 0;
        const countEl = document.getElementById("count");
        const countBtn = document.getElementById("count-btn");
        if (countBtn !== null) {
            countBtn.addEventListener("click", () => {
                count += 1;
                if (countEl !== null) {
                    countEl.textContent = String(count);
                }
            });
        }

        const greet = (): void => {
            const input = document.getElementById("name") as HTMLInputElement | null;
            const out = document.getElementById("greeting");
            if (input !== null && out !== null) {
                out.textContent = `Hello, ${input.value}!`;
            }
        };
        document.getElementById("greet-btn")?.addEventListener("click", greet);
        // ?. is optional chaining: "only call this if it is not null".
        document.getElementById("name")?.addEventListener("keydown", (event) => {
            if (event.key === "Enter") {
                greet();
            }
        });
        ''',
        '''<h1>Counter and greeter</h1>
        <p>Count: <span id="count">0</span></p>
        <button id="count-btn">+1</button>
        <p><input id="name" placeholder="your name"> <button id="greet-btn">Greet</button></p>
        <p id="greeting"></p>'''),
    q_readme(B, 36, "Events: clicks and keys",
        """Nothing happens until the user does something. Events are how
the page hears about it.""",
        ["The `+1` button increments the counter shown on the page.",
         "The Greet button (or Enter in the input) shows `Hello, <name>!`."],
        "python3 -m http.server 8000",
        "Click `+1` three times — the count reads 3. Type a name, press Enter — the greeting appears."),
    s_readme(B, 36, "Events: clicks and keys",
        """`addEventListener(\"click\", handler)` runs the handler when
the event fires. The handler is an arrow function that closes
over the page's variables (`count`). Two TypeScript details:
`as HTMLInputElement` narrows a generic element to an input so
`.value` type-checks, and `?.` (optional chaining) skips the
call when the element is missing. `event.key === \"Enter\"`
catches the Enter key. admindash4's `app.ts` is largely this:
hundreds of listeners — clicks, keys, input — each doing one
small thing.""",
        "python3 -m http.server 8000"))

# B09 forms & input
add(37, B, "Forms: reading input without a reload",
    web_ts("Exercise 37 — a form that stays on the page",
        '''\
        // TODO: on submit of #add-form, read the #item input, add it to
        // the <ul id="items"> as an <li>, clear the input, and PREVENT
        // the form's normal submit (which would reload the page).
        // HINT: form.addEventListener("submit", (event) => {
        //   event.preventDefault(); ... })

        console.log("wire up the form");
        ''',
        '''<h1>Shopping list</h1>
        <form id="add-form"><input id="item" placeholder="new item"> <button>Add</button></form>
        <ul id="items"></ul>'''),
    web_ts("Exercise 37 — a form that stays on the page",
        '''\
        const form = document.getElementById("add-form") as HTMLFormElement | null;
        const input = document.getElementById("item") as HTMLInputElement | null;
        const list = document.getElementById("items");
        if (form !== null && input !== null && list !== null) {
            form.addEventListener("submit", (event) => {
                // Stop the browser's default: a full page reload.
                event.preventDefault();
                const value = input.value.trim();
                if (value === "") {
                    return; // empty input: do nothing
                }
                const li = document.createElement("li");
                li.textContent = value;
                list.appendChild(li);
                input.value = "";
                input.focus(); // ready for the next item
            });
        }
        ''',
        '''<h1>Shopping list</h1>
        <form id="add-form"><input id="item" placeholder="new item"> <button>Add</button></form>
        <ul id="items"></ul>'''),
    q_readme(B, 37, "Forms: reading input without a reload",
        """A form that adds to the page instead of reloading it — the
client-side twin of the htmx form in exercise A22.""",
        ["On submit, add the input's value as an `<li>`, clear the input, and stop the reload.",
         "Empty input must do nothing."],
        "python3 -m http.server 8000",
        "Add three items — they appear, the page never reloads, and the cursor stays in the input."),
    s_readme(B, 37, "Forms: reading input without a reload",
        """A form's default behaviour is to submit and reload the page.
`event.preventDefault()` stops that, so your handler owns the
submit. `.trim()` drops whitespace; an empty value returns early.
`input.focus()` puts the cursor back, ready for the next item —
a small kindness the real dashboard does everywhere (the board
composer, the search box). Compare with exercise A22: htmx does
this same job by posting to the server instead; here the list
lives in the browser only, so a reload loses it (exercise B15
fixes that).""",
        "python3 -m http.server 8000"))

# B10 render a list of objects
add(38, B, "Render a list of objects",
    web_ts("Exercise 38 — render apps",
        '''\
        // TODO: render the apps below as cards in #apps: each card shows
        // the name, the route, and "disabled" when enabled is false.
        // Reuse the DOM building from exercise 35 and the App type from
        // exercise 32.
        interface App { id: string; name: string; route: string; enabled: boolean }
        const apps: App[] = [
            { id: "board", name: "Message Board", route: "/board", enabled: true },
            { id: "remoteshell", name: "RemoteShell", route: "/remoteshell", enabled: false },
            { id: "copypasta", name: "CopyPasta", route: "/copypasta", enabled: true },
        ];

        console.log("render the apps");
        ''',
        '''<h1>Apps</h1>
        <div id="apps"></div>'''),
    web_ts("Exercise 38 — render apps",
        '''\
        interface App { id: string; name: string; route: string; enabled: boolean }
        const apps: App[] = [
            { id: "board", name: "Message Board", route: "/board", enabled: true },
            { id: "remoteshell", name: "RemoteShell", route: "/remoteshell", enabled: false },
            { id: "copypasta", name: "CopyPasta", route: "/copypasta", enabled: true },
        ];

        const host = document.getElementById("apps");
        if (host !== null) {
            for (const app of apps) {
                const card = document.createElement("div");
                card.className = "card";
                const title = document.createElement("h3");
                title.textContent = app.name;
                const route = document.createElement("p");
                route.textContent = app.route;
                card.appendChild(title);
                card.appendChild(route);
                if (!app.enabled) {
                    const badge = document.createElement("p");
                    badge.textContent = "disabled";
                    card.appendChild(badge);
                }
                host.appendChild(card);
            }
        }
        ''',
        '''<h1>Apps</h1>
        <div id="apps"></div>'''),
    q_readme(B, 38, "Render a list of objects",
        """Data → cards. The same render loop as the search results, the
board, and the widget list.""",
        ["Render each app as a card (name, route, `disabled` badge when off).",
         "Add a fourth app and check it renders."],
        "python3 -m http.server 8000",
        "Three cards appear; RemoteShell carries the `disabled` badge."),
    s_readme(B, 38, "Render a list of objects",
        """A render function is a loop that turns data into nodes:
create the card, fill it, attach it. The `if (!app.enabled)`
branch is the conditional rendering from Maud exercise A19, in
TypeScript clothes. Keep the rendering in one place — when the
card design changes, one loop changes, not every card. In
admindash4 the server renders these cards in Maud and the browser
renders the live-updating ones (CopyPasta cards, search results)
in TypeScript; both follow this shape.""",
        "python3 -m http.server 8000"))

# B11 search filter
add(39, B, "Search filter on a page",
    web_ts("Exercise 39 — filter as you type",
        '''\
        // TODO: as the user types in #q, re-render the list in #results
        // to show only the apps whose name contains the query
        // (case-insensitive). Empty query shows all.
        // HINT: input.addEventListener("input", ...) + the render loop
        // from exercise 38. Clear the list (host.innerHTML = "") and
        // re-render on every keystroke.
        const apps: string[] = ["copypasta", "remoteshell", "board", "widgets", "kanban", "links", "buttonboard"];

        console.log("wire up the filter");
        ''',
        '''<h1>Search the apps</h1>
        <input id="q" placeholder="type to filter…">
        <ul id="results"></ul>'''),
    web_ts("Exercise 39 — filter as you type",
        '''\
        const apps: string[] = ["copypasta", "remoteshell", "board",
            "widgets", "kanban", "links", "buttonboard"];

        const input = document.getElementById("q") as HTMLInputElement | null;
        const host = document.getElementById("results");
        const render = (query: string): void => {
            if (host === null) return;
            host.innerHTML = ""; // clear previous results
            const needle = query.toLowerCase();
            const hits = apps.filter((name) => name.toLowerCase().includes(needle));
            for (const name of hits) {
                const li = document.createElement("li");
                li.textContent = name;
                host.appendChild(li);
            }
            if (hits.length === 0) {
                const li = document.createElement("li");
                li.textContent = "no matches";
                host.appendChild(li);
            }
        };
        render("");
        input?.addEventListener("input", () => render(input?.value ?? ""));
        // Note: host.innerHTML = "" is safe here (empty string). Never
        // put user text into innerHTML — use textContent for values.
        ''',
        '''<h1>Search the apps</h1>
        <input id="q" placeholder="type to filter…">
        <ul id="results"></ul>'''),
    q_readme(B, 39, "Search filter on a page",
        """The client-side version of admindash4's home search: filter a
list as you type, with no server at all.""",
        ["On every keystroke, show only the apps matching the query (case-insensitive).",
         "Empty query shows all; no match shows `no matches`."],
        "python3 -m http.server 8000",
        "Type `o` — only names with `o` remain; clear the box — all seven return."),
    s_readme(B, 39, "Search filter on a page",
        """The `input` event fires on every keystroke. The handler
re-renders: clear the list, filter the data, build the rows.
`render(\"\")` on load shows everything. The real home search
does this same thing over a bigger index fetched from
`/api/search-index` — same loop, same filter, same re-render.
One warning kept in the code: `innerHTML = \"\"` is only safe
because the string is empty; user text goes through
`textContent`, never `innerHTML`.""",
        "python3 -m http.server 8000"))

# B12 fetch GET
add(40, B, "fetch: load JSON from an API",
    {"main.ts": dedent('''\
        // TODO: on load, fetch("/api/notes"), parse the JSON, and render
        // each note (title + body) into #notes as cards.
        // HINT: const res = await fetch("/api/notes");
        //       const notes = await res.json();
        // This file must run as a module: main() is async. The server
        // (server.py) serves this page AND the API on port 8000.

        async function main(): Promise<void> {
            console.log("fetch the notes");
        }
        main();
        '''),
     "tsconfig.json": ts_files("")["tsconfig.json"],
     "index.html": dedent('''\
        <!doctype html>
        <html lang="en"><head><meta charset="utf-8"><title>Exercise 40 — fetch notes</title>
        <style>body{font-family:sans-serif;max-width:640px;margin:2rem auto}.card{border:1px solid #888;border-radius:8px;padding:1rem;margin:1rem 0}</style>
        </head><body>
        <h1>Notes from the API</h1>
        <div id="notes">loading…</div>
        <script src="main.js"></script>
        </body></html>
        '''),
     "server.py": api_server_py([{"id": 0, "title": "Welcome!", "body": "This is the message board."}])},
    {"main.ts": dedent('''\
        interface Note { id: number; title: string; body: string }

        async function main(): Promise<void> {
            const host = document.getElementById("notes");
            if (host === null) return;
            try {
                const res = await fetch("/api/notes");
                if (!res.ok) {
                    host.textContent = `server error: ${res.status}`;
                    return;
                }
                // res.json() parses the body AND gives it the Note[] type
                // (the cast is a promise: the server must keep its shape).
                const notes: Note[] = await res.json() as Note[];
                host.textContent = "";
                for (const note of notes) {
                    const card = document.createElement("div");
                    card.className = "card";
                    const title = document.createElement("h3");
                    title.textContent = note.title;
                    const body = document.createElement("p");
                    body.textContent = note.body;
                    card.appendChild(title);
                    card.appendChild(body);
                    host.appendChild(card);
                }
            } catch (error) {
                host.textContent = `could not load notes: ${error}`;
            }
        }
        main();
        '''),
     "tsconfig.json": ts_files("")["tsconfig.json"],
     "index.html": dedent('''\
        <!doctype html>
        <html lang="en"><head><meta charset="utf-8"><title>Exercise 40 — fetch notes</title>
        <style>body{font-family:sans-serif;max-width:640px;margin:2rem auto}.card{border:1px solid #888;border-radius:8px;padding:1rem;margin:1rem 0}</style>
        </head><body>
        <h1>Notes from the API</h1>
        <div id="notes">loading…</div>
        <script src="main.js"></script>
        </body></html>
        '''),
     "server.py": api_server_py([{"id": 0, "title": "Welcome!", "body": "This is the message board."}])},
    q_readme(B, 40, "fetch: load JSON from an API",
        """Your page talks to a server for the first time: `fetch` the
notes, render them. The server is a 60-line Python file.""",
        ["`fetch(\"/api/notes\")`, parse the JSON, render each note as a card.",
         "Show a readable error if the request fails."],
        "python3 server.py",
        "Open `http://localhost:8000/` — the Welcome note appears, loaded from the API (check the Network tab: one GET to `/api/notes`)."),
    s_readme(B, 40, "fetch: load JSON from an API",
        """`fetch(url)` returns a promise of a response; `await`
waits for it. `res.ok` is false for 404/500 — check it, or a
server error looks like an empty page. `res.json()` parses the
body; the `as Note[]` cast tells TypeScript the shape (it cannot
verify it — the server's contract is a promise, not a proof).
`try/catch` handles a dead server. This is the exact shape of
every API call in admindash4's frontend — and the reason the
page needs `http://`, not `file://`: `fetch` to a relative URL
needs a server, which is why `server.py` serves the page AND
the API on one port.""",
        "python3 server.py"))

# B13 fetch POST
def b13_html():
    return dedent('''\
        <!doctype html>
        <html lang="en"><head><meta charset="utf-8"><title>Exercise 41 — add a note</title>
        <style>body{font-family:sans-serif;max-width:640px;margin:2rem auto}.card{border:1px solid #888;border-radius:8px;padding:1rem;margin:1rem 0}input{display:block;margin:.3rem 0;padding:.4rem;width:100%}</style>
        </head><body>
        <h1>Notes</h1>
        <div id="notes">loading…</div>
        <form id="add-form"><input id="title" placeholder="title"><input id="body" placeholder="body"><button>Add note</button></form>
        <script src="main.js"></script>
        </body></html>
        ''')

add(41, B, "fetch: post JSON to an API",
    {"main.ts": dedent('''\
        // TODO: load the notes like exercise 40. Then wire the form:
        // on submit, POST the new note as JSON to /api/notes and
        // re-render the list. HINT:
        //   await fetch("/api/notes", { method: "POST",
        //     headers: { "Content-Type": "application/json" },
        //     body: JSON.stringify({ title, body }) });
        // Remember event.preventDefault() on the submit.

        interface Note { id: number; title: string; body: string }

        async function main(): Promise<void> {
            console.log("load the notes, wire the form");
        }
        main();
        '''),
     "tsconfig.json": ts_files("")["tsconfig.json"],
     "index.html": b13_html(),
     "server.py": api_server_py([{"id": 0, "title": "Welcome!", "body": "This is the message board."}])},
    {"main.ts": dedent('''\
        interface Note { id: number; title: string; body: string }

        async function loadNotes(): Promise<Note[]> {
            const res = await fetch("/api/notes");
            if (!res.ok) {
                throw new Error(`server error: ${res.status}`);
            }
            return await res.json() as Note[];
        }

        function render(notes: Note[]): void {
            const host = document.getElementById("notes");
            if (host === null) return;
            host.textContent = "";
            for (const note of notes) {
                const card = document.createElement("div");
                card.className = "card";
                const title = document.createElement("h3");
                title.textContent = note.title;
                const body = document.createElement("p");
                body.textContent = note.body;
                card.appendChild(title);
                card.appendChild(body);
                host.appendChild(card);
            }
        }

        async function main(): Promise<void> {
            render(await loadNotes());
            const form = document.getElementById("add-form") as HTMLFormElement | null;
            form?.addEventListener("submit", async (event) => {
                event.preventDefault();
                const titleEl = document.getElementById("title") as HTMLInputElement | null;
                const bodyEl = document.getElementById("body") as HTMLInputElement | null;
                if (titleEl === null || bodyEl === null) return;
                const title = titleEl.value.trim();
                const body = bodyEl.value.trim();
                if (title === "") return;
                // POST the note as JSON. The Content-Type header is what
                // tells the server the body is JSON, not form data.
                await fetch("/api/notes", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ title, body }),
                });
                titleEl.value = "";
                bodyEl.value = "";
                render(await loadNotes()); // re-fetch: the server is the truth
            });
        }
        main();
        '''),
     "tsconfig.json": ts_files("")["tsconfig.json"],
     "index.html": b13_html(),
     "server.py": api_server_py([{"id": 0, "title": "Welcome!", "body": "This is the message board."}])},
    q_readme(B, 41, "fetch: post JSON to an API",
        """Send data back: the form posts JSON, the list re-loads. This
is the create half of every API in the dashboard.""",
        ["Load the notes on start (exercise 40).",
         "On submit, POST the new note as JSON to `/api/notes`, then re-render."],
        "python3 server.py",
        "Open `http://localhost:8000/`, add a note — it appears; reload the page — it is still there (the server kept it)."),
    s_readme(B, 41, "fetch: post JSON to an API",
        """POST with `fetch` needs three things: `method: \"POST\"`,
a `Content-Type: application/json` header, and a `body` made by
`JSON.stringify(...)`. The handler re-fetches the whole list
after the POST instead of guessing: the server is the source of
truth, so the page can never disagree with it. Splitting the
code into `loadNotes()` and `render()` keeps each half testable
and re-usable — the same split admindash4's page scripts use.""",
        "python3 server.py"))

# B14 async/await + loading/error states
add(42, B, "Loading and error states",
    {"main.ts": dedent('''\
        // TODO: improve exercise 41's loading: while the notes load,
        // show "loading…" (it is already in the HTML). If the fetch
        // fails, show "could not load notes — is server.py running?"
        // Add a #status line that says "saved ✓" for 2 seconds after
        // a successful POST, and "save failed" if the POST fails.
        // HINT: try/catch around the await; setTimeout to clear the status.

        interface Note { id: number; title: string; body: string }

        async function main(): Promise<void> {
            console.log("loading and error states go here");
        }
        main();
        '''),
     "tsconfig.json": ts_files("")["tsconfig.json"],
     "index.html": dedent('''\
        <!doctype html>
        <html lang="en"><head><meta charset="utf-8"><title>Exercise 42 — loading states</title>
        <style>body{font-family:sans-serif;max-width:640px;margin:2rem auto}.card{border:1px solid #888;border-radius:8px;padding:1rem;margin:1rem 0}input{display:block;margin:.3rem 0;padding:.4rem;width:100%}#status{color:#2e7d32}</style>
        </head><body>
        <h1>Notes</h1>
        <p id="status"></p>
        <div id="notes">loading…</div>
        <form id="add-form"><input id="title" placeholder="title"><input id="body" placeholder="body"><button>Add note</button></form>
        <script src="main.js"></script>
        </body></html>
        '''),
     "server.py": api_server_py([{"id": 0, "title": "Welcome!", "body": "This is the message board."}])},
    {"main.ts": dedent('''\
        interface Note { id: number; title: string; body: string }

        function setStatus(text: string): void {
            const el = document.getElementById("status");
            if (el !== null) el.textContent = text;
        }

        async function loadNotes(): Promise<Note[]> {
            const res = await fetch("/api/notes");
            if (!res.ok) throw new Error(`server error: ${res.status}`);
            return await res.json() as Note[];
        }

        function render(notes: Note[]): void {
            const host = document.getElementById("notes");
            if (host === null) return;
            host.textContent = "";
            for (const note of notes) {
                const card = document.createElement("div");
                card.className = "card";
                const title = document.createElement("h3");
                title.textContent = note.title;
                const body = document.createElement("p");
                body.textContent = note.body;
                card.appendChild(title);
                card.appendChild(body);
                host.appendChild(card);
            }
        }

        async function main(): Promise<void> {
            const host = document.getElementById("notes");
            try {
                render(await loadNotes());
            } catch (error) {
                // The loading… text is replaced by a useful error, and the
                // user knows what to do about it.
                if (host !== null) {
                    host.textContent = "could not load notes — is server.py running?";
                }
                console.error(error);
                return;
            }
            const form = document.getElementById("add-form") as HTMLFormElement | null;
            form?.addEventListener("submit", async (event) => {
                event.preventDefault();
                const titleEl = document.getElementById("title") as HTMLInputElement | null;
                const bodyEl = document.getElementById("body") as HTMLInputElement | null;
                if (titleEl === null || bodyEl === null) return;
                const title = titleEl.value.trim();
                const body = bodyEl.value.trim();
                if (title === "") return;
                try {
                    const res = await fetch("/api/notes", {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({ title, body }),
                    });
                    if (!res.ok) throw new Error(`server error: ${res.status}`);
                    titleEl.value = "";
                    bodyEl.value = "";
                    render(await loadNotes());
                    setStatus("saved ✓");
                    setTimeout(() => setStatus(""), 2000);
                } catch (error) {
                    setStatus("save failed — is server.py running?");
                    console.error(error);
                }
            });
        }
        main();
        '''),
     "tsconfig.json": ts_files("")["tsconfig.json"],
     "index.html": dedent('''\
        <!doctype html>
        <html lang="en"><head><meta charset="utf-8"><title>Exercise 42 — loading states</title>
        <style>body{font-family:sans-serif;max-width:640px;margin:2rem auto}.card{border:1px solid #888;border-radius:8px;padding:1rem;margin:1rem 0}input{display:block;margin:.3rem 0;padding:.4rem;width:100%}#status{color:#2e7d32}</style>
        </head><body>
        <h1>Notes</h1>
        <p id="status"></p>
        <div id="notes">loading…</div>
        <form id="add-form"><input id="title" placeholder="title"><input id="body" placeholder="body"><button>Add note</button></form>
        <script src="main.js"></script>
        </body></html>
        '''),
     "server.py": api_server_py([{"id": 0, "title": "Welcome!", "body": "This is the message board."}])},
    q_readme(B, 42, "Loading and error states",
        """A page that never tells you what it is doing feels broken.
Add the three states every real page needs: loading, done, failed.""",
        ["Show `loading…` while fetching; a useful error if the fetch fails.",
         "Show `saved ✓` for 2 seconds after a good POST, `save failed` after a bad one."],
        "python3 server.py",
        "Load the page — notes appear. Stop server.py, reload — the error message names the problem. Restart it, add a note — `saved ✓` flashes."),
    s_readme(B, 42, "Loading and error states",
        """Every async action has three states: loading, success,
error. The HTML starts in 'loading…' (written in the file, so it
shows even before the script runs); the `try/catch` moves it to
an error message that says what to do ('is server.py running?').
After a POST, `setStatus(\"saved ✓\")` confirms, and
`setTimeout` clears it after 2 seconds. admindash4 does this
with toasts; the idea is identical — never leave the user
guessing whether the click worked.""",
        "python3 server.py"))

# B15 localStorage
add(43, B, "localStorage: remember things",
    web_ts("Exercise 43 — remember my list",
        '''\
        // TODO: keep the shopping list in localStorage under the key
        // "ex43-items": on load, read it (JSON.parse) and render it;
        // on every add, save it (JSON.stringify). Reload the page and
        // the items must still be there.
        // HINT: localStorage.getItem(key) returns string | null.

        console.log("remember the list");
        ''',
        '''<h1>Shopping list (it remembers)</h1>
        <form id="add-form"><input id="item" placeholder="new item"> <button>Add</button></form>
        <ul id="items"></ul>'''),
    web_ts("Exercise 43 — remember my list",
        '''\
        const KEY = "ex43-items";
        const list = document.getElementById("items");
        const form = document.getElementById("add-form") as HTMLFormElement | null;
        const input = document.getElementById("item") as HTMLInputElement | null;

        // Load: parse the stored JSON, or start empty. A corrupt value
        // must not break the page — fall back to [].
        function load(): string[] {
            try {
                const raw = localStorage.getItem(KEY);
                if (raw === null) return [];
                const parsed: unknown = JSON.parse(raw);
                return Array.isArray(parsed) ? parsed.filter((x: unknown): x is string => typeof x === "string") : [];
            } catch {
                return [];
            }
        }

        function save(items: string[]): void {
            localStorage.setItem(KEY, JSON.stringify(items));
        }

        const items = load();
        const render = (): void => {
            if (list === null) return;
            list.textContent = "";
            for (const name of items) {
                const li = document.createElement("li");
                li.textContent = name;
                list.appendChild(li);
            }
        };
        render();

        form?.addEventListener("submit", (event) => {
            event.preventDefault();
            if (input === null) return;
            const value = input.value.trim();
            if (value === "") return;
            items.push(value);
            save(items);
            render();
            input.value = "";
            input.focus();
        });
        ''',
        '''<h1>Shopping list (it remembers)</h1>
        <form id="add-form"><input id="item" placeholder="new item"> <button>Add</button></form>
        <ul id="items"></ul>'''),
    q_readme(B, 43, "localStorage: remember things",
        """The browser has a little key/value store. Use it to make the
list survive a reload — the same store admindash4's search
history lives in.""",
        ["Save the list to localStorage on every add; load it on page load.",
         "Reload the page — the items must still be there."],
        "python3 -m http.server 8000",
        "Add two items, reload — both are still listed. (Open DevTools → Application → Local Storage to see the stored JSON.)"),
    s_readme(B, 43, "localStorage: remember things",
        """`localStorage` stores strings per origin (per site):
`setItem(key, string)`, `getItem(key)` (which returns `null`
when the key is missing). Arrays and objects go through
`JSON.stringify` / `JSON.parse`. Two disciplines: guard the
parse with `try/catch` (a user can corrupt the stored value by
hand, and the page must not die), and validate the shape
(`Array.isArray` + a type filter). admindash4 stores search
history exactly this way (`eu_freq`, `eu_recent`,
`eu_last_query`) — and never renames those keys, so history
survives upgrades.""",
        "python3 -m http.server 8000"))

# B16 modal dialog
add(44, B, "Modal dialog",
    web_ts("Exercise 44 — a modal",
        '''\
        // TODO: wire the modal: clicking #open-btn shows #modal (remove
        // the "hidden" class); clicking #close-btn, pressing Escape, or
        // clicking the dark backdrop hides it again.
        // HINT: el.classList.add("hidden") / .remove("hidden");
        // document.addEventListener("keydown", ...) for Escape.

        console.log("wire up the modal");
        ''',
        '''<h1>Modal demo</h1>
        <button id="open-btn">Open the modal</button>
        <div id="modal" class="hidden">
          <div class="backdrop"></div>
          <div class="box"><h2>A modal</h2><p>This is a dialog.</p><button id="close-btn">Close</button></div>
        </div>
        <style>.hidden{display:none}.backdrop{position:fixed;inset:0;background:rgba(0,0,0,.5)}.box{position:fixed;top:20%;left:50%;transform:translateX(-50%);background:#fff;padding:1rem;border-radius:8px;min-width:280px}</style>'''),
    web_ts("Exercise 44 — a modal",
        '''\
        const modal = document.getElementById("modal");
        const openBtn = document.getElementById("open-btn");
        const closeBtn = document.getElementById("close-btn");
        const show = (): void => modal?.classList.remove("hidden");
        const hide = (): void => modal?.classList.add("hidden");
        openBtn?.addEventListener("click", show);
        closeBtn?.addEventListener("click", hide);
        // Clicking the backdrop (the dark area) closes; clicking inside
        // the box must NOT close — so check the click target.
        modal?.addEventListener("click", (event) => {
            if ((event.target as HTMLElement).classList.contains("backdrop")) {
                hide();
            }
        });
        document.addEventListener("keydown", (event) => {
            if (event.key === "Escape") {
                hide();
            }
        });
        ''',
        '''<h1>Modal demo</h1>
        <button id="open-btn">Open the modal</button>
        <div id="modal" class="hidden">
          <div class="backdrop"></div>
          <div class="box"><h2>A modal</h2><p>This is a dialog.</p><button id="close-btn">Close</button></div>
        </div>
        <style>.hidden{display:none}.backdrop{position:fixed;inset:0;background:rgba(0,0,0,.5)}.box{position:fixed;top:20%;left:50%;transform:translateX(-50%);background:#fff;padding:1rem;border-radius:8px;min-width:280px}</style>'''),
    q_readme(B, 44, "Modal dialog",
        """Every edit form in the dashboard is a modal. Build one: open,
close, Escape, click-outside.""",
        ["`#open-btn` shows the modal; `#close-btn`, Escape, and clicking the backdrop hide it.",
         "Clicking INSIDE the white box must not close it."],
        "python3 -m http.server 8000",
        "Open the modal three ways out: the Close button, Escape, and a backdrop click. Clicking inside the box leaves it open."),
    s_readme(B, 44, "Modal dialog",
        """A modal is a hidden `<div>` shown by removing a class.
Three close paths: the button, Escape (`keydown` on
`document`), and the backdrop. The backdrop check matters:
the click listener is on the whole modal, so it must verify
`event.target` is the backdrop, not the box — otherwise every
click inside the dialog would close it. admindash4's modals add
drag-by-title, resize and a dirty-check ('Close without
saving?') on top of this exact skeleton.""",
        "python3 -m http.server 8000"))

# B17 tabs
add(45, B, "Tabs: show one section at a time",
    web_ts("Exercise 45 — tabs",
        '''\
        // TODO: three buttons (#tab-board, #tab-widgets, #tab-links) and
        // three sections (#sec-board, #sec-widgets, #sec-links). Clicking
        // a button shows its section and hides the other two, and marks
        // the button active (add the "active" class, remove it from the
        // others). Board is shown by default.
        // HINT: put the section ids in an array and loop.

        console.log("wire up the tabs");
        ''',
        '''<h1>Tabs</h1>
        <div>
          <button id="tab-board">Board</button>
          <button id="tab-widgets">Widgets</button>
          <button id="tab-links">Links</button>
        </div>
        <section id="sec-board"><h2>Board</h2><p>Posts go here.</p></section>
        <section id="sec-widgets" class="hidden"><h2>Widgets</h2><p>Widgets go here.</p></section>
        <section id="sec-links" class="hidden"><h2>Links</h2><p>Links go here.</p></section>
        <style>.hidden{display:none}button.active{font-weight:bold}</style>'''),
    web_ts("Exercise 45 — tabs",
        '''\
        const tabs = ["board", "widgets", "links"];
        const show = (name: string): void => {
            for (const tab of tabs) {
                const section = document.getElementById(`sec-${tab}`);
                const button = document.getElementById(`tab-${tab}`);
                const active = tab === name;
                section?.classList.toggle("hidden", !active);
                button?.classList.toggle("active", active);
            }
        };
        for (const tab of tabs) {
            document.getElementById(`tab-${tab}`)?.addEventListener("click", () => show(tab));
        }
        show("board");
        ''',
        '''<h1>Tabs</h1>
        <div>
          <button id="tab-board">Board</button>
          <button id="tab-widgets">Widgets</button>
          <button id="tab-links">Links</button>
        </div>
        <section id="sec-board"><h2>Board</h2><p>Posts go here.</p></section>
        <section id="sec-widgets" class="hidden"><h2>Widgets</h2><p>Widgets go here.</p></section>
        <section id="sec-links" class="hidden"><h2>Links</h2><p>Links go here.</p></section>
        <style>.hidden{display:none}button.active{font-weight:bold}</style>'''),
    q_readme(B, 45, "Tabs: show one section at a time",
        """One function, one source of truth: show a tab, hide the rest.
This is the sandbox modal's tab bar in miniature.""",
        ["Clicking a tab button shows its section, hides the others, and marks the button active.",
         "Board is shown by default."],
        "python3 -m http.server 8000",
        "Click each tab — only its section shows, and its button is bold."),
    s_readme(B, 45, "Tabs: show one section at a time",
        """`classList.toggle(\"hidden\", !active)` sets the class from a
boolean — no if/else needed. One `show(name)` function owns the
state: every button calls it, so the tabs can never disagree
with each other. The tab names live in one array, so adding a
fourth tab is one line plus HTML. admindash4's widget sandbox
modal and the RemoteShell wizard use this exact pattern.""",
        "python3 -m http.server 8000"))

# B18 theme toggle
add(46, B, "Theme toggle: light and dark",
    web_ts("Exercise 46 — theme toggle",
        '''\
        // TODO: a #theme-btn toggles a "dark" class on <body> (CSS below
        // handles the colours). Remember the choice in localStorage
        // under "ex46-theme" and restore it on load.
        // HINT: document.body.classList.toggle("dark");
        // localStorage.setItem / getItem (see exercise 43).

        console.log("wire up the theme");
        ''',
        '''<h1>Theme toggle</h1>
        <button id="theme-btn">Toggle theme</button>
        <p>This page is light by default. Your choice should survive a reload.</p>
        <style>body{background:#fff;color:#111}body.dark{background:#171240;color:#eee}button{padding:.4rem .8rem}</style>'''),
    web_ts("Exercise 46 — theme toggle",
        '''\
        const KEY = "ex46-theme";
        const apply = (dark: boolean): void => {
            document.body.classList.toggle("dark", dark);
            localStorage.setItem(KEY, dark ? "dark" : "light");
        };
        // Restore on load: the stored value wins; nothing stored = light.
        apply(localStorage.getItem(KEY) === "dark");
        document.getElementById("theme-btn")?.addEventListener("click", () => {
            apply(!document.body.classList.contains("dark"));
        });
        ''',
        '''<h1>Theme toggle</h1>
        <button id="theme-btn">Toggle theme</button>
        <p>This page is light by default. Your choice should survive a reload.</p>
        <style>body{background:#fff;color:#111}body.dark{background:#171240;color:#eee}button{padding:.4rem .8rem}</style>'''),
    q_readme(B, 46, "Theme toggle: light and dark",
        """A class on `<body>`, colours in CSS, the choice remembered.
That is the whole theme system.""",
        ["The button toggles dark mode; the choice survives a reload via localStorage."],
        "python3 -m http.server 8000",
        "Toggle to dark, reload — still dark. Toggle back, reload — still light."),
    s_readme(B, 46, "Theme toggle: light and dark",
        """The CSS does the work (`body.dark` rules); the script only
flips a class and remembers the choice. Separating the two is
the point: colours live in one place, logic in another.
`classList.toggle(\"dark\", dark)` sets the class from a boolean.
admindash4's theme is the same idea at full size — one control
applies the theme live in the browser AND saves the site
default, with `system` (follow the OS) as the third option.""",
        "python3 -m http.server 8000"))

# B19 keyboard shortcuts
add(47, B, "Keyboard shortcuts on a page",
    web_ts("Exercise 47 — keyboard shortcuts",
        '''\
        // TODO: global shortcuts (listen on document):
        //   "/" focuses the search input #q (and prevents the "/" from
        //        being typed into it).
        //   "n" opens the #modal (see exercise 44's pattern — here the
        //        modal is a simple hidden div with a Close button).
        //   Escape closes the modal.
        // Do NOT fire "n" while the user is typing in an input.

        console.log("wire up the shortcuts");
        ''',
        '''<h1>Shortcuts</h1>
        <p>Press <kbd>/</kbd> to focus search, <kbd>n</kbd> for a new note, <kbd>Esc</kbd> to close.</p>
        <input id="q" placeholder="search…">
        <div id="modal" class="hidden"><div class="box"><h2>New note</h2><p>(a real form would go here)</p><button id="close-btn">Close</button></div></div>
        <style>.hidden{display:none}.box{border:1px solid #888;border-radius:8px;padding:1rem;margin-top:1rem}</style>'''),
    web_ts("Exercise 47 — keyboard shortcuts",
        '''\
        const modal = document.getElementById("modal");
        const input = document.getElementById("q") as HTMLInputElement | null;
        const show = (): void => modal?.classList.remove("hidden");
        const hide = (): void => modal?.classList.add("hidden");
        document.getElementById("close-btn")?.addEventListener("click", hide);

        document.addEventListener("keydown", (event) => {
            // Never hijack keys while the user is typing in a field.
            const target = event.target as HTMLElement | null;
            const typing = target !== null &&
                (target.tagName === "INPUT" || target.tagName === "TEXTAREA");
            if (event.key === "Escape") {
                hide();
                return;
            }
            if (typing) return;
            if (event.key === "/") {
                event.preventDefault(); // keep the "/" out of the input
                input?.focus();
            } else if (event.key === "n") {
                show();
            }
        });
        ''',
        '''<h1>Shortcuts</h1>
        <p>Press <kbd>/</kbd> to focus search, <kbd>n</kbd> for a new note, <kbd>Esc</kbd> to close.</p>
        <input id="q" placeholder="search…">
        <div id="modal" class="hidden"><div class="box"><h2>New note</h2><p>(a real form would go here)</p><button id="close-btn">Close</button></div></div>
        <style>.hidden{display:none}.box{border:1px solid #888;border-radius:8px;padding:1rem;margin-top:1rem}</style>'''),
    q_readme(B, 47, "Keyboard shortcuts on a page",
        """The dashboard lives on its shortcuts (`/`, `n`, `d`). Learn
the two rules that keep them from fighting the user.""",
        ["`/` focuses search (without typing `/` into it); `n` opens the modal; `Esc` closes it.",
         "Shortcuts must NOT fire while typing in the search box."],
        "python3 -m http.server 8000",
        "Press `/` — the search is focused, empty. Press `n` — the modal opens. Type `n` inside the search box — no modal."),
    s_readme(B, 47, "Keyboard shortcuts on a page",
        """Two rules. First, check what the user is doing: if the
event target is an input or textarea, let the keystroke through
— hijacking `n` while someone types a note is the classic bug.
Second, `preventDefault()` on `/` stops the character landing
in the freshly-focused input. admindash4's `app.ts` adds two
more rules on top: keys are case-sensitive (`G` is Shift+G),
and page-local keys win on their own page (CopyPasta's `c`/`n`/`d`).""",
        "python3 -m http.server 8000"))

# B20 python JSON API server
add(48, B, "The other side: a tiny JSON API in Python",
    {"main.ts": dedent('''\
        // This exercise has no TypeScript to write — the lesson is the
        // SERVER. Read server.py, run it, and poke it with curl.
        // TODO: run the server, then:
        //   curl http://127.0.0.1:8000/api/notes
        //   curl -X POST -H "Content-Type: application/json" \\
        //     -d '{"title":"from curl","body":"hello"}' http://127.0.0.1:8000/api/notes
        //   curl -X POST http://127.0.0.1:8000/api/notes/0/delete
        // Then read server.py and find where each of those three routes
        // is handled, and where the notes list lives (memory only — restart
        // the server and the notes are gone; compare with exercise A13's
        // Arc<Mutex<Vec<Note>>> — same idea, different language).

        console.log("read server.py");
        '''),
     "tsconfig.json": ts_files("")["tsconfig.json"],
     "server.py": api_server_py([{"id": 0, "title": "Welcome!", "body": "This is the message board."}]),
     "index.html": dedent('''\
        <!doctype html>
        <html lang="en"><head><meta charset="utf-8"><title>Exercise 48 — the API itself</title>
        <style>body{font-family:sans-serif;max-width:640px;margin:2rem auto}</style>
        </head><body>
        <h1>The API itself</h1>
        <p>This exercise is about <code>server.py</code>, not this page. Run the server and poke it with curl — see the README.</p>
        <script src="main.js"></script>
        </body></html>
        ''')},
    {"main.ts": dedent('''\
        // The lesson is server.py. Key lines to find in it:
        //   notes = [...]            — the data lives in a plain list (memory only)
        //   do_GET /api/notes       — returns the list as JSON
        //   do_POST /api/notes      — reads Content-Length, parses the JSON body,
        //                             appends a note with the next id, returns 201
        //   do_POST .../delete      — removes by index, renumbers the ids
        //   ThreadingHTTPServer     — one thread per request, so two curls at
        //                             once do not block each other
        // Compare with the Rust twin (exercise A16): same routes, same
        // shapes, same in-memory list. The browser cannot tell which
        // language the server is written in — that is the point of an API.
        console.log("read server.py — the notes API is in there");
        '''),
     "tsconfig.json": ts_files("")["tsconfig.json"],
     "server.py": api_server_py([{"id": 0, "title": "Welcome!", "body": "This is the message board."}]),
     "index.html": dedent('''\
        <!doctype html>
        <html lang="en"><head><meta charset="utf-8"><title>Exercise 48 — the API itself</title>
        <style>body{font-family:sans-serif;max-width:640px;margin:2rem auto}</style>
        </head><body>
        <h1>The API itself</h1>
        <p>This exercise is about <code>server.py</code>, not this page. Run the server and poke it with curl — see the README.</p>
        <script src="main.js"></script>
        </body></html>
        ''')},
    q_readme(B, 48, "The other side: a tiny JSON API in Python",
        """You have been calling APIs for eight exercises. Now read one:
a 60-line Python server with the same notes API as the Rust one
in exercise A16.""",
        ["Run `server.py`; list the notes, add one, delete one — all with curl.",
         "Find each route in `server.py` and note where the data lives."],
        "python3 server.py",
        "`curl http://127.0.0.1:8000/api/notes` lists the seed note; POST adds one; POST `.../0/delete` removes it. Restart the server — the notes reset (memory only)."),
    s_readme(B, 48, "The other side: a tiny JSON API in Python",
        """`server.py` is `http.server` from the standard library:
`do_GET`/`do_POST` handle requests, `json.dumps`/`json.loads`
convert, and the notes live in a module-level list — the Python
twin of Rust's `Arc<Mutex<Vec<Note>>>` (exercise A16). The
browser cannot tell which language serves the API: the contract
is the URL + the JSON shape, nothing else. That is why the same
page works against the Python server here and the Axum server
in Track A. (The `ThreadingHTTPServer` matters: the plain
`HTTPServer` handles one request at a time, so a slow request
would freeze the page load.)""",
        "python3 server.py"))

# B21-24 final project: page + API
def final_html():
    return dedent('''\
        <!doctype html>
        <html lang="en"><head><meta charset="utf-8"><title>Exercise — mini dashboard</title>
        <style>body{font-family:sans-serif;max-width:700px;margin:2rem auto}nav a{margin-right:1rem}nav a.active{font-weight:bold}.card{border:1px solid #888;border-radius:8px;padding:1rem;margin:1rem 0}input{display:block;margin:.3rem 0;padding:.4rem;width:100%}#status{color:#2e7d32}</style>
        </head><body>
        <nav><a href="/" class="active">Home</a></nav>
        <h1>Mini dashboard</h1>
        <p id="status"></p>
        <input id="q" placeholder="Search notes…">
        <div id="notes">loading…</div>
        <form id="add-form"><input id="title" placeholder="title"><input id="body" placeholder="body"><button>Add note</button></form>
        <script src="main.js"></script>
        </body></html>
        ''')

FINAL_TS_Q = '''\
    // TODO (exercises 49-52 build this file up — this is the starting point):
    //   49: load the notes from /api/notes and render them.
    //   50: wire the form to POST a note, then re-render.
    //   51: filter by the search box, and add a delete button per note.
    //   52: polish — status messages, Enter to search, remember the
    //       last query in localStorage and restore it on load.
    // See each exercise's README for its step. The server is server.py.

    interface Note { id: number; title: string; body: string }

    async function main(): Promise<void> {
        console.log("the mini dashboard starts here");
    }
    main();
    '''

FINAL_TS_S = '''\
    // Mini dashboard: notes from a JSON API, with search, add, delete.
    // Maps to admindash4: /api/notes ~ /api/copypasta/*, the search box
    // ~ search.ts, the cards ~ the CopyPasta cards, the status line ~ toasts.
    interface Note { id: number; title: string; body: string }

    const QUERY_KEY = "mini-dash-query";
    let notes: Note[] = [];

    function setStatus(text: string): void {
        const el = document.getElementById("status");
        if (el !== null) el.textContent = text;
    }

    async function loadNotes(): Promise<void> {
        const res = await fetch("/api/notes");
        if (!res.ok) throw new Error(`server error: ${res.status}`);
        notes = await res.json() as Note[];
    }

    function render(): void {
        const host = document.getElementById("notes");
        const input = document.getElementById("q") as HTMLInputElement | null;
        if (host === null) return;
        const needle = (input?.value ?? "").toLowerCase();
        const hits = notes.filter((n) =>
            n.title.toLowerCase().includes(needle) ||
            n.body.toLowerCase().includes(needle));
        host.textContent = "";
        if (hits.length === 0) {
            host.textContent = notes.length === 0 ? "no notes yet" : "no matches";
            return;
        }
        for (const note of hits) {
            const card = document.createElement("div");
            card.className = "card";
            const title = document.createElement("h3");
            title.textContent = note.title;
            const body = document.createElement("p");
            body.textContent = note.body;
            const del = document.createElement("button");
            del.textContent = "Delete";
            del.addEventListener("click", async () => {
                if (!window.confirm(`Delete "${note.title}"?`)) return;
                await fetch(`/api/notes/${note.id}/delete`, { method: "POST" });
                await refresh();
                setStatus("deleted ✓");
                setTimeout(() => setStatus(""), 2000);
            });
            card.appendChild(title);
            card.appendChild(body);
            card.appendChild(del);
            host.appendChild(card);
        }
    }

    async function refresh(): Promise<void> {
        await loadNotes();
        render();
    }

    async function main(): Promise<void> {
        const host = document.getElementById("notes");
        const input = document.getElementById("q") as HTMLInputElement | null;
        const form = document.getElementById("add-form") as HTMLFormElement | null;
        // Restore the last query (exercise 52) — the search box remembers.
        if (input !== null) {
            input.value = localStorage.getItem(QUERY_KEY) ?? "";
        }
        try {
            await refresh();
        } catch (error) {
            if (host !== null) host.textContent = "could not load notes — is server.py running?";
            console.error(error);
            return;
        }
        input?.addEventListener("input", () => {
            localStorage.setItem(QUERY_KEY, input?.value ?? "");
            render();
        });
        form?.addEventListener("submit", async (event) => {
            event.preventDefault();
            const titleEl = document.getElementById("title") as HTMLInputElement | null;
            const bodyEl = document.getElementById("body") as HTMLInputElement | null;
            if (titleEl === null || bodyEl === null) return;
            const title = titleEl.value.trim();
            const body = bodyEl.value.trim();
            if (title === "") return;
            try {
                const res = await fetch("/api/notes", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ title, body }),
                });
                if (!res.ok) throw new Error(`server error: ${res.status}`);
                titleEl.value = "";
                bodyEl.value = "";
                await refresh();
                setStatus("saved ✓");
                setTimeout(() => setStatus(""), 2000);
            } catch (error) {
                setStatus("save failed — is server.py running?");
                console.error(error);
            }
        });
    }
    main();
    '''

for _num, _title, _task in [
    (49, "Final project 1: load the notes",
     ["Starting from the `question/` files, load the notes from `/api/notes` and render them as cards (exercise 40's pattern).",
      "Show `loading…` first, and a useful error if the server is down."]),
    (50, "Final project 2: add a note",
     ["Wire the form: POST the new note as JSON, then re-render (exercise 41's pattern).",
      "Show `saved ✓` for 2 seconds after a good save."]),
    (51, "Final project 3: search and delete",
     ["Filter the rendered notes by the search box as you type (exercise 39's pattern, over title + body).",
      "Add a Delete button per card with a confirm, posting to `/api/notes/<id>/delete`, then re-render."]),
    (52, "Final project 4: polish and the map",
     ["Remember the last query in localStorage (`mini-dash-query`) and restore it on load.",
      "Write a comment at the top of `main.ts` mapping each part of your page to the admindash4 feature it mirrors."]),
]:
    add(_num, B, _title,
        {"main.ts": dedent(FINAL_TS_Q),
         "tsconfig.json": ts_files("")["tsconfig.json"],
         "index.html": final_html(),
         "server.py": api_server_py([{"id": 0, "title": "Welcome!", "body": "This is the message board."},
                                     {"id": 1, "title": "Shopping", "body": "oats, milk, coffee"}])},
        {"main.ts": dedent(FINAL_TS_S),
         "tsconfig.json": ts_files("")["tsconfig.json"],
         "index.html": final_html(),
         "server.py": api_server_py([{"id": 0, "title": "Welcome!", "body": "This is the message board."},
                                     {"id": 1, "title": "Shopping", "body": "oats, milk, coffee"}])},
        q_readme(B, _num, _title,
            """The final project: a mini dashboard page that talks to a
JSON API — nav, search, board, add, delete. Each of exercises
49–52 adds one piece; this README is for this exercise's piece
only, but the files are the same across all four.""",
            _task,
            "python3 server.py",
            "Open `http://localhost:8000/` and check this exercise's piece works (see the task list)."),
        s_readme(B, _num, _title,
            """The solution file is the finished mini dashboard (the same
file for exercises 49–52 — each README explains its own piece,
but the code is complete so you can read ahead). The pieces:
`loadNotes` + `render` (49), the POST form (50), the search
filter + delete with confirm (51), the remembered query and the
admindash4 map comment (52). What it still lacks vs the real
dashboard: login, persistence to disk, live updates, and a
server that is more than an in-memory list — all of which are
Track A features, not frontend ones.""",
            "python3 server.py"))

# ---------------------------------------------------------------- writer
EXERCISES_README = r'''# Exercises — admindash4 v0.0.27

Learn the stack by building it in miniature: **52 exercises**,
each one a folder you can `cd` into, read the README, and start.
Every exercise has a `question/` folder (starting code + task)
and a `solution/` folder (completed code + an explanation of the
mechanism). No exercise depends on another exercise's folder —
each is self-contained — but they are ordered so each one assumes
only the ones before it.

## The two tracks

| Track | Exercises | What it is |
| --- | --- | --- |
| **A — Rust → Axum → Maud/htmx** | exercise01–exercise28 | Rust from zero, then web servers with Axum, HTML with Maud, live fragments with htmx, ending in a mini admindash4-like page (nav + board + search + widgets). |
| **B — TypeScript from zero** | exercise29–exercise52 | TypeScript from zero, then webpages you run with `python3 -m http.server`, then `fetch` + JSON, ending in a page that talks to a tiny JSON API (nav + board + search + add + delete). |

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

## Reading order — Track A (Rust)

| # | Title | What it teaches |
| --- | --- | --- |
| 01 | Hello, Rust | `cargo run`, `println!` |
| 02 | Variables and types | `let`, inference, shadowing |
| 03 | Ownership and borrowing | move vs borrow, `&str` |
| 04 | Structs and enums | records, variants, `match` |
| 05 | Result and Option | no exceptions, no null |
| 06 | Iterators and closures | filter/map/collect |
| 07 | Modules and tests | `mod`, `cargo test` |
| 08 | Mini project: word counter CLI | args, files, `Result` |
| 09 | Your first Axum server | router, handler, tokio |
| 10 | Routing | many pages, one server |
| 11 | Extractors: Path and Query | reading the URL |
| 12 | JSON in and out | serde, `Json<T>` |
| 13 | Shared state: a counter | `Arc<Mutex<T>>`, `State` |
| 14 | Forms | `Form<T>`, plain HTML forms |
| 15 | Errors: saying no nicely | `Result` handlers, 404s |
| 16 | Mini project: notes JSON API | the whole API shape |
| 17 | Your first Maud template | `html!`, escaping |
| 18 | Maud layout | one shell, many pages |
| 19 | Maud loops and conditionals | `@for`, `@if` |
| 20 | Escaping: the post that tried to hack you | XSS, `PreEscaped` |
| 21 | htmx: load a fragment | `hx-get`, `hx-target` |
| 22 | htmx: post a form | `hx-post`, shared fragment fn |
| 23 | htmx: live search filter | `hx-trigger`, debounce |
| 24 | htmx: delete with a confirm | `hx-confirm`, `Path` |
| 25 | Mini dashboard 1: nav and shell | the shell + active link |
| 26 | Mini dashboard 2: the board | posts + add form |
| 27 | Mini dashboard 3: search | search across lists |
| 28 | Mini dashboard 4: widgets and the finish | run fragments + the admindash4 map |

## Reading order — Track B (TypeScript)

| # | Title | What it teaches |
| --- | --- | --- |
| 29 | Variables and types | `let`/`const`, `: type` |
| 30 | Functions | signatures, arrow functions |
| 31 | Arrays | filter/map/forEach |
| 32 | Objects | interfaces, destructuring |
| 33 | Control flow | if/switch/for, deny by default |
| 34 | Your first webpage: finding elements | DOM, `getElementById` |
| 35 | DOM manipulation: build a list | `createElement`, `appendChild` |
| 36 | Events: clicks and keys | `addEventListener` |
| 37 | Forms: reading input without a reload | `preventDefault` |
| 38 | Render a list of objects | data → cards |
| 39 | Search filter on a page | `input` event, re-render |
| 40 | fetch: load JSON from an API | `fetch`, `await`, `res.json()` |
| 41 | fetch: post JSON to an API | POST, headers, `JSON.stringify` |
| 42 | Loading and error states | try/catch, status lines |
| 43 | localStorage: remember things | `getItem`/`setItem`, JSON |
| 44 | Modal dialog | show/hide, Escape, backdrop |
| 45 | Tabs | one `show()` owns the state |
| 46 | Theme toggle | body class + remembered choice |
| 47 | Keyboard shortcuts on a page | `/`, `n`, Esc, don't hijack typing |
| 48 | The other side: a tiny JSON API in Python | read a server, curl it |
| 49 | Final project 1: load the notes | fetch + render |
| 50 | Final project 2: add a note | POST form + status |
| 51 | Final project 3: search and delete | filter + confirm delete |
| 52 | Final project 4: polish and the map | remembered query + the map |

## How to run / check each one

- **Rust exercises (01–28):** `cargo run` (or `cargo test` for
  exercise 07) inside `question/` or `solution/`. Axum/Maud
  exercises (09–28) print a `listening on http://127.0.0.1:3xxx`
  line — open that URL, or `curl` it as the README says. They
  need no network: dependencies are pinned to the versions in
  the project's `backend/Cargo.lock` (axum 0.8, maud 0.27, tokio
  1, serde 1) and build `--offline` from the local cargo cache
  when it is populated (run one online `cargo build` in
  `backend/` first, as the runbook describes). Each exercise
  listens on its own port (3001–3020), so several can run at
  once. Stop a server with Ctrl+C.
- **Pure TypeScript (29–33, 48):** `node main.js`. The shipped
  `main.js` is compiled from `main.ts` — if you edit `main.ts`,
  recompile with `npx tsc` (TypeScript installed) or the
  project's compiler:
  `~/workspace/work/admindash4/frontend/node_modules/.bin/tsc -p .`
  (run from the exercise folder; it reads the local
  `tsconfig.json`).
- **Webpages (34–39, 43–47):** `python3 -m http.server 8000`,
  then open `http://localhost:8000/` in a browser.
- **API exercises (40–42, 49–52):** `python3 server.py`, then
  open `http://localhost:8000/` — the one server serves the page
  AND the API. `server.py` needs only the Python standard
  library. Its notes live in memory: restarting it resets them.
- **Ports:** if 8000 is busy, use `python3 -m http.server 8001`
  (webpages) — but the API exercises must stay on 8000, because
  the page fetches `/api/notes` on the same origin.

## What each group teaches (the arc)

- **A01–A08:** think in Rust — ownership, `Result`/`Option`,
  iterators, tests. Without these, Axum reads like magic.
- **A09–A16:** think in HTTP — a handler is a function, the
  URL is its arguments, JSON is just structs.
- **A17–A20:** think in Maud — the server builds the page, and
  escaping is the default, not a chore.
- **A21–A24:** think in htmx — the server returns fragments,
  the browser swaps them; one renderer per list.
- **A25–A28:** put it together — the mini dashboard is the
  admindash4 architecture with the features removed. Read
  `backend/src/main.rs` next to exercise 28 and you will
  recognise every piece.
- **B29–B33:** think in TypeScript — types as contracts.
- **B34–B39:** think in the DOM — find it, build it, listen to it.
- **B40–B42:** think in `fetch` — the browser asks, the server
  answers, the page handles all three states.
- **B43–B47:** the browser's own tools — storage, modals, tabs,
  themes, shortcuts.
- **B48–B52:** the full loop — a page and an API, built by you,
  talking to each other.

## Verified (actually run, v0.0.27)

Sampled as required — first, one middle and last of each track —
plus a full compile pass over every TypeScript exercise:

- Track A first — exercise01: `cargo run` → prints
  `Hello, admindash4!` ✓
- Track A middle — exercise14: `cargo run` + browser/curl form
  POST → `Hello, <name>!` ✓ (also exercise16 API and exercise28
  mini dashboard run + curl-checked — see below)
- Track A last — exercise28: `cargo run` + curl `/`, `/board`,
  `/search?q=wel`, `/widgets` ✓
- Track B first — exercise29: `node main.js` ✓
- Track B middle — exercise40: `python3 server.py` + curl
  `/api/notes` and page fetch ✓
- Track B last — exercise52: `python3 server.py` + curl
  `/api/notes`, add + search + delete round-trip ✓
- All 24 Track B exercises: `tsc -p .` compiles clean for both
  `question/` and `solution/` (the shipped `main.js` files are
  the compiler's output, not hand-written).
- All 28 Track A exercises: `cargo check --offline` clean
  (shared target dir for the check run; see the verification
  note in the release handoff).

If a check above fails on your machine, the likeliest cause is a
missing cache: run `cargo build` once in `backend/` (online) and
`npm install` once in `frontend/`, then retry the exercise.
'''

def main():
    if os.path.exists(ROOT):
        shutil.rmtree(ROOT)
    os.makedirs(ROOT)
    for num, track, title, q_files, s_files, q_readme_text, s_readme_text in EXERCISES:
        base = os.path.join(ROOT, f"exercise{num:02d}")
        for side, files, readme in (("question", q_files, q_readme_text),
                                     ("solution", s_files, s_readme_text)):
            d = os.path.join(base, side)
            os.makedirs(d, exist_ok=True)
            with open(os.path.join(d, "README.md"), "w") as f:
                f.write(readme)
            for path, content in files.items():
                full = os.path.join(d, path)
                os.makedirs(os.path.dirname(full), exist_ok=True)
                with open(full, "w") as f:
                    f.write(content)
    with open(os.path.join(ROOT, "README.md"), "w") as f:
        f.write(EXERCISES_README)
    print(f"wrote {len(EXERCISES)} exercises to {ROOT}")

if __name__ == "__main__":
    main()
