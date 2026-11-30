# Exercise 32 — Objects (solution)

**Track B · 32**

## How it works

`interface App { ... }` says 'an App has exactly these
fields with these types'. The compiler then checks every object
literal against it — a missing field or a wrong type is an error
where you wrote it, not a crash in the browser. `App[]` is an
array of Apps. Destructuring (`const { name, route } = app`)
pulls fields into variables. This is the TypeScript twin of
Rust's structs (exercise A04) and the shape of admindash4's
`AppEntry`, `Post` and tree `Node` — on both sides of the wire,
because the JSON API sends the same shapes.

## Run it

```bash
node main.js
```

## What to notice

Compare this with your `question/` attempt: the difference is the
lesson. If yours works differently and still passes the check, yours is
also right — there is rarely one true answer in code.
