# Exercise 22 — htmx: post a form and swap the list (solution)

**Track A · 22**

## How it works

`hx-post` sends the form as a normal POST; `hx-target`
says where the response goes. The handler returns the *list
fragment*, not a redirect — htmx swaps it into `#list` and the
page never reloads. The key discipline: one `list_fragment`
function renders the list for the full page AND for the fragment
endpoint, so the two can never disagree. admindash4 does exactly
this for board fragments, Kanban columns and tree rows. (The
form still works with JavaScript off: without htmx it would be a
plain POST returning the fragment as a page — ugly but not broken.)

## Run it

```bash
cargo run
```

## What to notice

Compare this with your `question/` attempt: the difference is the
lesson. If yours works differently and still passes the check, yours is
also right — there is rarely one true answer in code.
