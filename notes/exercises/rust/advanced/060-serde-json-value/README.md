
# 060 — serde_json::Value: JSON Without a Map

## Concept

Value is serde_json's dynamic type (Null/Bool/Number/String/Array/Object) for JSON whose shape you don't know at compile time, accessed with indexing and as_* conversions.

## Task

Write a nosy config inspector that takes arbitrary JSON text and prints every key path with its value's type ('site.theme: string'), recursing into objects and arrays. Handle the as_object/as_array returning None cases without panicking.

## Starter

```rust
use serde_json::Value;
fn inspect(v: &Value, path: &str) {
    // TODO: match on v, print type, recurse with extended path
}
fn main() { let v: Value = serde_json::from_str("{\"a\":[1,2]}").unwrap(); inspect(&v, ""); }
```

## Hints

- Indexing a Value with ["key"] yields Value::Null on misses rather than panicking — mostly.
- Match on the Value variant to recurse; numbers distinguish i64/u64/f64 via as_i64 etc.
- Build child paths with format!("{path}.{key}") and [i] for array indices.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


