# Exercise 35 — DOM manipulation: build a list (solution)

**Track B · 35**

## How it works

`document.createElement("li")` makes a node,
`.textContent` fills it, `.appendChild` attaches it. Building
nodes beats concatenating HTML strings: there is nothing to
escape, and a name like `<script>` stays harmless text. This is
the pattern behind every list in admindash4's frontend — search
results, board posts, tree rows. (The server-rendered pages do
the same thing in Maud; the browser does it in TypeScript when
the data arrives after load.)

## Run it

```bash
python3 -m http.server 8000
```

## What to notice

Compare this with your `question/` attempt: the difference is the
lesson. If yours works differently and still passes the check, yours is
also right — there is rarely one true answer in code.
