
# 039 — The Checkbox That Lies by Omission

## Concept

Unchecked HTML checkboxes submit nothing at all, so Form structs model them with Option or a default-false bool strategy.

## Task

Build a settings form handler with fields title: String and pinned: bool that works whether or not the pinned checkbox was ticked, using a hidden-field or Option-based pattern, and test both submissions.

## Starter

```rust
#[derive(Deserialize)]
struct SettingsForm { title: String /* TODO: pinned representation */ }
async fn save(Form(f): Form<SettingsForm>) { todo!() }
```

## Hints

- A bare bool field rejects when the key is missing — reproduce that first.
- Option<String> with a known checkbox value ("on"/"true") is one classic shape.
- admindash4 uses a presence-marker hidden input for this; either pattern is acceptable if tested.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


