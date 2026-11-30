# Exercise 75 — JSON validation: reject bad input (solution)

**Track A · 75**

## How it works

Deserialisation only checks the shape — a missing field or a wrong type fails before your handler runs (Axum answers 400). Validation is the next layer: your code checks the values, because serde cannot know that an empty title is invalid. 422 Unprocessable Entity means 'the shape was fine, the content was not'. Returning a JSON error body with the same shape every time lets the frontend show the message without guessing.

## Run it

```bash
cargo run
```

## What to notice

Compare this with your `question/` attempt: the difference is the
lesson. If yours works differently and still passes the check, yours is
also right — there is rarely one true answer in code.
