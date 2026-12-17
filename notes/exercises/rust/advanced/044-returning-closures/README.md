
# 044 — Closures in Boxes

## Concept

Returning a closure needs impl Fn(...) -> ... in return position or Box<dyn Fn(...)>; each call site gets one concrete hidden type.

## Task

Write a discount factory: make_discount(percent) returns a closure that prices items, and a greeter factory returning Box<dyn Fn(&str) -> String> chosen by language code at runtime. Use the factory closures to price a small shopping basket.

## Starter

```rust
fn make_discount(percent: f64) -> impl Fn(f64) -> f64 {
    move |price| todo!() // TODO: apply the captured percent
}
fn greeter(lang: &str) -> Box<dyn Fn(&str) -> String> { todo!() }
```

## Hints

- impl Fn in return position works when only one closure type can come out.
- Different branches returning different closures need Box<dyn Fn> to unify them.
- move forces the closure to own percent instead of borrowing a dying local.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


