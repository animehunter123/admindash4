# Exercise 84 — Content negotiation: JSON or HTML? (solution)

**Track A · 84**

## How it works

Content negotiation is the server reading `Accept` and picking a representation. The handler returns an enum-like choice — here, `Html<String>` in one branch and `Json<Note>` in the other, both wrapped in `Response` via `into_response()`. Keeping the data in one struct and rendering it two ways guarantees the two answers can never disagree. This is how admindash4 serves a page to a browser and JSON to its own JavaScript from the same route family.

## Run it

```bash
cargo run
```

## What to notice

Compare this with your `question/` attempt: the difference is the
lesson. If yours works differently and still passes the check, yours is
also right — there is rarely one true answer in code.
