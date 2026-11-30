# Exercise 90 — Escaping II: the bio that tried again

**Track A · 90**

## Goal

Maud escapes text and attribute values by default. The only hole is `PreEscaped` — use it only for HTML you generated yourself.

## Your task

- Render a user bio containing `<script>alert(1)</script>` as text — the page must show the literal text, not run it.
- Render a trusted `<strong>admin</strong>` badge with `PreEscaped` and explain in a comment why it is safe.

## Run it

```bash
cargo run
```

## Check you got it right

`curl http://127.0.0.1:3041/` contains `&lt;script&gt;` and a real `<strong>admin</strong>` badge.

## Stuck?

Read the error message out loud, then look in `../solution/` — but
only after you have tried. The solution README explains the mechanism,
it does not just give the answer.
