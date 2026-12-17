
# 095 — Mini-Project: Bookmark Hoard (Setup)

## Concept

Capstone setup: model a bookmark as a struct with id, title, url and tags, held in id-based shared state like the CRUD exercises.

## Task

Begin the bookmark list server. Define Bookmark { id, title, url, tags: Vec<String> } with Serialize/Deserialize as appropriate, a Store with items + next_id in Arc<RwLock<..>> state, seeded in main with three bookmarks you actually like. Endpoints so far: GET /bookmarks (Json list) and POST /bookmarks (create, 201, returns the created bookmark with its new id). This is pieces you know, assembled with intent.

## Starter

```rust
#[derive(Clone, serde::Serialize, serde::Deserialize)]
struct Bookmark { id: u64, title: String, url: String, tags: Vec<String> }
struct Store { items: Vec<Bookmark>, next_id: u64 }
// TODO: state, seed, list + create handlers
```

## Hints

- Reuse your CRUD muscles from exercises 44–52 — same shapes, richer struct.
- The create handler should ignore any id the client sends; the server assigns ids.
- Seed data goes through the same Vec as created items — no special cases.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


