
# 092 — Mini-Project: Layered Config

## Concept

Configuration layering merges sources by priority (defaults < file < environment < flags), with Option fields distinguishing 'not set' from 'set to the default'.

## Task

Merge three config layers for a pretend server: a Defaults struct with concrete values, and File/Env layers as structs of Option fields. Write apply(base, layer) so Some overrides and None keeps, chain both layers, and test that an env port beats a file port which beats the default 8080.

## Starter

```rust
#[derive(Clone)] struct Settings { port: u16, theme: String, autosort: bool }
struct Layer { port: Option<u16>, theme: Option<String>, autosort: Option<bool> }
fn apply(base: &mut Settings, layer: Layer) { todo!() }
```

## Hints

- if let Some(v) = layer.port { base.port = v; } — repeat per field; a macro from exercise 68 could help.
- Option<bool> matters: 'autosort not mentioned' differs from 'autosort = false'.
- Serde's #[serde(default)] on a Layer-shaped struct makes file parsing nearly free.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


