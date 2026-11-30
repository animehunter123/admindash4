# Exercise 61 — Closures that capture (solution)

**Track A · 61**

## How it works

A closure is an anonymous function that captures its environment. By default it borrows what it uses, so it cannot outlive the borrowed values. `move` forces it to take ownership of the captured values instead — required when the closure is handed to another thread or stored somewhere. `sort_by_key` takes a closure that maps each item to a sortable key; the sort itself is stable, so equal keys keep their original order.

## Run it

```bash
cargo run
```

## What to notice

Compare this with your `question/` attempt: the difference is the
lesson. If yours works differently and still passes the check, yours is
also right — there is rarely one true answer in code.
