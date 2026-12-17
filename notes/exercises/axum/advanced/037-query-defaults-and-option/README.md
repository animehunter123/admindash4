
# 037 — Query Params With Safety Nets

## Concept

serde defaults (#[serde(default)] and default functions) plus Option<T> let Query<T> accept missing parameters gracefully.

## Task

Define ListParams { page: u32 defaulting to 1, q: Option<String>, page_size: u32 defaulting via a function to 20 } and a handler echoing all three, tested with an empty query string and a full one.

## Starter

```rust
#[derive(Deserialize)]
struct ListParams {
    #[serde(default = "default_page")]
    page: u32,
    // TODO: q and page_size
}
```

## Hints

- serde's default = "fn_name" calls a zero-argument function you write.
- Option<T> fields are None when absent without needing a default attribute.
- Query rejection on a bad number (page=abc) is a separate case worth one test.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


