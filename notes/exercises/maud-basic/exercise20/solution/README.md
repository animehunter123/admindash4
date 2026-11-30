# Exercise 20 — Escaping: the post that tried to hack you (solution)

**Track A · 20**

## How it works

`(value)` in Maud HTML-escapes the value: `<` becomes
`&lt;`, so a `<script>` in a post title renders as visible text,
never as code. That default is what keeps the Message Board safe
when anyone can post. `PreEscaped(...)` is the deliberate opt-out:
it inserts raw HTML. It exists for trusted markup the *server*
built (admindash4 uses it for a widget's own stored HTML and for
rendered Markdown) — never for text a user typed. If you ever
reach for `PreEscaped`, ask: 'did a user write this string?' If
yes, stop.

## Run it

```bash
cargo run
```

## What to notice

Compare this with your `question/` attempt: the difference is the
lesson. If yours works differently and still passes the check, yours is
also right — there is rarely one true answer in code.
