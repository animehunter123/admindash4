
# Axum 021 - Testing with oneshot: POST JSON

> Track: Axum · Exercise 21 of 25 · Hints only - no solutions.

## Concept

POST tests build a Request with content-type application/json and a serialized body, then assert status and parse the response JSON.

## Task

Add a test for POST /api/nodes: send {"title":"Docs"}, assert 201, parse response JSON and assert the title and that an id exists. Add a second test: malformed JSON body gets a 4xx.

## Starter snippet

```rust
// TODO: tests reusing app() from the previous exercise
```

## Hints

- Set the header: .header("content-type", "application/json").
- Parse response with serde_json::from_slice::<serde_json::Value> to keep assertions loose.

## Check yourself

Both tests pass; the negative test pins the rejection behavior.

---
*Try it before peeking at any reference. If stuck, re-read the Concept and use only one hint at a time.*


