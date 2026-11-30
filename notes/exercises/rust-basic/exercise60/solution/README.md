# Exercise 60 — A custom error type (solution)

**Track A · 60**

## How it works

An error type is just an enum whose variants name the failure modes. Implementing `Display` gives the human sentence; implementing `std::error::Error` (an empty trait here) marks it as a proper error so `?` and error-reporting crates accept it. Returning `Result<T, AppError>` makes the caller handle both cases — the compiler will not let them forget. This is the shape admindash4's handlers use when they return a 404 instead of a value.

## Run it

```bash
cargo run
```

## What to notice

Compare this with your `question/` attempt: the difference is the
lesson. If yours works differently and still passes the check, yours is
also right — there is rarely one true answer in code.
