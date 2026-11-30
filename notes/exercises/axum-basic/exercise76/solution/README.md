# Exercise 76 — Query II: pagination (solution)

**Track A · 76**

## How it works

`Query<T>` deserialises `?page=2&per_page=5` into a struct; `#[serde(default)]` on a field fills in the default when the parameter is absent. Pagination is arithmetic: `skip = (page - 1) * per_page`, then `.skip(skip).take(per_page)`. Clamping `per_page` protects the server from `?per_page=1000000` asking for a million rows at once.

## Run it

```bash
cargo run
```

## What to notice

Compare this with your `question/` attempt: the difference is the
lesson. If yours works differently and still passes the check, yours is
also right — there is rarely one true answer in code.
