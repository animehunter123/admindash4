# Exercise 20 — Escaping: the post that tried to hack you

**Track A · 20**

## Goal

Cross-site scripting, in one exercise: Maud escapes user text
by default. Prove it, and learn the one escape hatch.

## Your task

- Render `Hello, <name>!` from `?name=...`.
- Request `?name=<script>alert(1)</script>` and view source: the script must be escaped, not executed.
- Write a comment explaining when `PreEscaped` is (and is not) OK.

## Run it

```bash
cargo run
```

## Check you got it right

`curl 'http://127.0.0.1:3012/?name=<script>alert(1)</script>'` returns `&lt;script&gt;` in the HTML, never a live `<script>` tag.

## Stuck?

Read the error message out loud, then look in `../solution/` — but
only after you have tried. The solution README explains the mechanism,
it does not just give the answer.
