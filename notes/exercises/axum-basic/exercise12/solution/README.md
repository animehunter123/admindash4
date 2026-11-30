# Exercise 12 — JSON in and out (solution)

**Track A · 12**

## How it works

`#[derive(Serialize, Deserialize)]` generates the JSON
conversion code for a struct — field names become JSON keys.
`Json<T>` as a return type serialises the value (with
`Content-Type: application/json`); as an argument it parses
the request body, rejecting malformed JSON automatically.
A tuple `(StatusCode, Json<T>)` sets the status code.
admindash4's API handlers (`/api/copypasta/*`,
`/api/remoteshell/*`, `/api/search-index`) are all this
pattern: small structs in, small structs out.

## Run it

```bash
cargo run
```

## What to notice

Compare this with your `question/` attempt: the difference is the
lesson. If yours works differently and still passes the check, yours is
also right — there is rarely one true answer in code.
