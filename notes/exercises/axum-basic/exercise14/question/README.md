# Exercise 14 — Forms: reading what the browser posts

**Track A · 14**

## Goal

The oldest web interaction: a form posts, the server answers.
This is how Manage saves settings.

## Your task

- `GET /` shows a form (one input named `name`) posting to `/greet`.
- `POST /greet` answers `Hello, <name>!`. Test in a browser AND with curl.

## Run it

```bash
cargo run
```

## Check you got it right

Open `http://127.0.0.1:3006/`, type a name, submit — the page says `Hello, <name>!`. Or: `curl -d 'name=Lock' http://127.0.0.1:3006/greet`.

## Stuck?

Read the error message out loud, then look in `../solution/` — but
only after you have tried. The solution README explains the mechanism,
it does not just give the answer.
