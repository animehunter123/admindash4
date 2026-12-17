
# 097 — Mini-Project: The Tiny Noticeboard

## Concept

Capstone: a form-driven app where POST appends to shared state and GET renders the accumulated state as HTML — the classic message board loop.

## Task

Build a mini message board in one server: GET / shows an HTML page with a post form (name + message) at the top and all previous messages below, newest first; POST /post appends to Arc<RwLock<Vec<Message>>> state and redirects back to /. Messages live only in memory. Post three messages, restart the server, and write a comment on what a real board would need next (you already know its name starts with 'data').

## Starter

```rust
#[derive(Clone)]
struct Message { name: String, text: String }
type Board = std::sync::Arc<std::sync::RwLock<Vec<Message>>>;
#[derive(serde::Deserialize)]
struct PostForm { name: String, text: String }
// TODO: GET / renders form + list; POST /post appends + redirects
```

## Hints

- Newest first: iterate the Vec in reverse (.iter().rev()) when rendering.
- The redirect-after-post pattern from exercise 35 keeps refresh safe here too.
- Render by cloning the messages under a read lock, then building the page unlocked.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


