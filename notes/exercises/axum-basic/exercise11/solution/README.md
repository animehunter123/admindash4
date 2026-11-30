# Exercise 11 — Extractors: Path and Query (solution)

**Track A · 11**

## How it works

An *extractor* is a handler argument that Axum fills in from
the request. `Path<T>` takes URL segments (`{name}`), `Query<T>`
takes `?key=value` pairs and deserialises them into a struct
with serde. If the data does not fit the type, Axum rejects the
request before your handler runs — invalid input never reaches
your code. That is why admindash4 handlers are short: the
signature does the validation. (`format!` builds a `String`;
`String` also implements `IntoResponse`.)

## Run it

```bash
cargo run
```

## What to notice

Compare this with your `question/` attempt: the difference is the
lesson. If yours works differently and still passes the check, yours is
also right — there is rarely one true answer in code.
